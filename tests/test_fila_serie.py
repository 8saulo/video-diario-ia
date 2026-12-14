"""10/12: fila dos episódios aprovados no GitHub (videobot/fila.py, .github/workflows/fila-serie.yml).

Pedido do usuário: renderizar os aprovados em fila no GitHub (sem o PC), narração conforme a cota diária e agendamento
no YouTube às 18h, um por dia.
"""
import datetime as dt
import json
from pathlib import Path

import pytest
import yaml

from videobot import fila, pauta, serie

RAIZ = Path(__file__).resolve().parents[1]
CFG = yaml.safe_load((RAIZ / "config.yml").read_text(encoding="utf-8"))
BRT = dt.timezone(dt.timedelta(hours=-3))


def test_fila_agenda_um_episodio_por_dia_as_11h_com_a_tag_do_pipeline():
    """Do #15 ao #30, um por dia a partir de 11/12, às 11h (era 18h; o usuário pediu tudo às 11h em 11/12); a tag é a
    que o pipeline cria com VIDEO_DATA (não depende da hora)."""
    itens = fila.agenda(CFG)
    assert [i["ep"] for i in itens] == list(range(15, 31))
    assert itens[0]["data"] == "2026-12-11" and itens[-1]["data"] == "2026-12-26"
    assert all(i["hora"] == "11:00" for i in itens)
    assert itens[0]["tag"] == "video-2026-12-11-redes15_dhcp-curto"


def test_fila_so_traz_o_que_falta_e_nao_publica_fora_de_ordem():
    """Release com youtube.txt: pronto. Release sem youtube.txt: só agenda. Sem Release: renderiza. Horário passado:
    fica de fora com aviso."""
    itens = [{"ep": 15, "data": "2026-12-11", "hora": "18:00", "slug": "a", "tag": "t15"},
             {"ep": 16, "data": "2026-12-12", "hora": "18:00", "slug": "b", "tag": "t16"},
             {"ep": 17, "data": "2026-12-13", "hora": "18:00", "slug": "c", "tag": "t17"},
             {"ep": 14, "data": "2026-12-10", "hora": "18:00", "slug": "d", "tag": "t14"}]
    rel = {"t15": ["v.mp4", "youtube.txt"], "t16": ["v.mp4"]}
    agora = dt.datetime(2026, 12, 10, 21, 0, tzinfo=BRT)
    pend, avisos = fila.pendentes(itens, rel.get, agora)
    assert [(p["ep"], p["acao"]) for p in pend] == [(16, "youtube"), (17, "render")]
    assert len(avisos) == 1 and "#14" in avisos[0]


def test_episodio_forcado_pela_fila(monkeypatch):
    """SERIE_EPISODIO escolhe o episódio (o histórico parou no #12 porque o #13 e o #14 saíram pelo PC)."""
    monkeypatch.setenv("SERIE_EPISODIO", "22")
    assert serie.numero_episodio(CFG, [], dt.date(2026, 12, 18)) == 22
    assert pauta._arquivo_do_episodio(CFG, dt.date(2026, 12, 18), RAIZ).name == "redes_ep22.json"


def test_video_data_troca_o_dia_do_video(monkeypatch):
    """VIDEO_DATA: o vídeo (tag do Release e histórico) fica com o dia em que vai ao ar."""
    from videobot import pipeline
    monkeypatch.setenv("VIDEO_DATA", "2026-12-20")
    assert pipeline.hoje() == dt.date(2026, 12, 20) and pauta.hoje_brasilia() == dt.date(2026, 12, 20)


def test_rotina_diaria_nao_gera_episodio_que_esta_na_fila(monkeypatch, tmp_path):
    """Roteiro com "fila": true: a rotina diária não faz o curto do episódio (a fila faz)."""
    monkeypatch.delenv("SERIE_EPISODIO", raising=False)
    (tmp_path / "roteiros").mkdir(); (tmp_path / "historico").mkdir()
    (tmp_path / "historico" / "temas.json").write_text(json.dumps([{"data": "2026-12-11", "serie": "redes", "episodio": 15}]))
    (tmp_path / "roteiros" / "redes_ep16.json").write_text(json.dumps({"slug": "x", "fila": True}))
    assert pauta.episodio_na_fila(CFG, dt.date(2026, 12, 12), tmp_path)
    (tmp_path / "roteiros" / "redes_ep16.json").write_text(json.dumps({"slug": "x"}))
    assert not pauta.episodio_na_fila(CFG, dt.date(2026, 12, 12), tmp_path)


@pytest.mark.parametrize("n", range(15, 31))
def test_episodios_da_fila_aprovados_com_roteiro_e_cena(n):
    r = json.loads((RAIZ / "roteiros" / f"redes_ep{n:02d}.json").read_text(encoding="utf-8"))
    assert r["aprovado"] and r["fila"] and r["serie"]["n"] == n
    assert (RAIZ / "engine" / "videos" / f"redes{n}.js").exists()


def test_narracao_da_fila_nao_troca_de_voz_sem_cota(monkeypatch, tmp_path):
    """NARRACAO_SO_GEMINI=1: sem voz do Gemini, para (marca saida/_sem_cota_tts) em vez de narrar no edge-tts."""
    from videobot import tts
    monkeypatch.chdir(tmp_path)
    monkeypatch.setenv("NARRACAO_SO_GEMINI", "1")
    monkeypatch.setenv("GEMINI_API_KEY", "falsa")
    monkeypatch.setattr(tts, "modelos_tts", lambda k, p: ["models/m"])
    def sem_cota(*a, **k):
        raise tts.PularModelo("cota diária esgotada")
    monkeypatch.setattr(tts, "gemini_trecho", sem_cota)
    monkeypatch.setattr(tts, "voz_aprovada", lambda *a, **k: None)
    monkeypatch.setattr(tts, "edge_trecho", lambda *a, **k: pytest.fail("não pode cair no edge-tts"))
    rot = {"formato": "curto", "chapters": [{"scenes": [{"id": "a", "text": "Olá técnico", "emocao": "calmo"}]}]}
    cfg = {"narracao": {"provedor": "gemini", "gemini_voz": "Charon", "direcao": "", "gemini_modelos_preferidos": []}}
    with pytest.raises(tts.SemCotaTTS):
        tts.narrar(rot, cfg, tmp_path / "v")
    assert (tmp_path / "saida" / "_sem_cota_tts").exists()


def test_workflow_da_fila_um_de_cada_vez_sem_pc_e_agenda_no_dia():
    wf = (RAIZ / ".github" / "workflows" / "fila-serie.yml").read_text(encoding="utf-8")
    assert "max-parallel: 1" in wf and "python -m videobot.fila" in wf
    assert 'NARRACAO_SO_GEMINI: "1"' in wf and "--narracao gemini" in wf
    assert "YT_AGENDAR_DATA: ${{ matrix.item.data }}" in wf and "gh release upload \"$TAG\" youtube.txt" in wf


def test_pc_baixa_video_capa_e_legenda_do_instagram_na_pasta_do_episodio(tmp_path):
    """Pedido do usuário (10/12): vídeo, capa e legenda do Instagram na pasta do PC; sem Release ainda, nada é criado."""
    from videobot import baixar_fila

    def gh(cmd, cwd, capture_output, text):
        tag, d = cmd[3], Path(cmd[5])
        if "redes15_dhcp" not in tag:
            return type("R", (), {"returncode": 1})()
        (d / "redes15_dhcp_curto.mp4").write_bytes(b"v"); (d / "capa_1080x1920.jpg").write_bytes(b"c")
        return type("R", (), {"returncode": 0})()

    feitos = baixar_fila.baixar(tmp_path, gh)
    assert len(feitos) == 1
    pasta = tmp_path / "#15 - DHCP - como o IP chega"
    assert (pasta / "redes15_dhcp.mp4").read_bytes() == b"v" and (pasta / "capa_redes15.jpg").exists()
    leg = (pasta / "legenda_instagram.txt").read_text(encoding="utf-8")
    assert leg.startswith("Redes na Prática #15 | ") and leg.count("#") <= 1 + 4
    assert baixar_fila.baixar(tmp_path, gh) == []   # já está lá: não baixa de novo


def test_nome_da_pasta_sem_caractere_proibido_no_windows():
    from videobot.baixar_fila import nome_pasta
    assert nome_pasta(19, "Wi-Fi 2,4 GHz ou 5 GHz?") == "#19 - Wi-Fi 2,4 GHz ou 5 GHz"
    assert nome_pasta(21, "PPPoE: o login do cliente") == "#21 - PPPoE - o login do cliente"


def test_rotina_do_pc_baixa_a_fila():
    assert "videobot.baixar_fila" in (RAIZ / "rodar_diario.ps1").read_text(encoding="utf-8")


def test_fila_roda_o_crivo_3d_antes_de_narrar_e_renderizar():
    """10/12: o #15 foi renderizado e só então barrado no YouTube pelo CRIVO 3D (TV piscando). O CRIVO vem antes."""
    wf = (RAIZ / ".github" / "workflows" / "fila-serie.yml").read_text(encoding="utf-8")
    assert wf.index("python -m videobot.fila --crivo") < wf.index("python -m videobot run")


def test_tela_da_tv_do_15_longe_da_moldura():
    js = (RAIZ / "engine" / "videos" / "redes15.js").read_text(encoding="utf-8")
    assert "0, 0, 0.0215, g);" not in js and "toneMapped: false }), 0, 0, 0.025, g);" in js


@pytest.mark.parametrize("n", range(18, 31))
def test_legenda_do_episodio_e_completa_como_ate_o_13(n):
    """14/12: do #14 em diante a legenda saía com uma linha só (vinha de publicacao.tiktok). O usuário pediu de volta o
    padrão do #12: gancho, pontos técnicos, ⚠️ dica de campo, pergunta e CTA de salvar e mandar ao colega."""
    from videobot.baixar_fila import legenda
    r = json.loads((RAIZ / "roteiros" / f"redes_ep{n:02d}.json").read_text(encoding="utf-8"))
    leg = legenda(r)
    assert leg.startswith(f"Redes na Prática #{n:02d} | ")
    assert leg.count("🔹") >= 4 and "⚠️" in leg and "Conta aqui" in leg and "manda pro colega" in leg
    assert len(leg) >= 450 and len(leg) <= 2200          # 2200: limite do Instagram e do TikTok
    assert len([w for w in leg.split() if w.startswith("#") and w[1:2].isalpha()]) <= 4


def test_legenda_curta_do_tiktok_fica_de_reserva():
    from videobot.baixar_fila import legenda
    r = {"serie": {"n": 7}, "publicacao": {"tiktok": {"legenda": "Curta.", "hashtags": ["#a"]}}}
    assert legenda(r) == "Redes na Prática #07 | Curta.\n\n#a\n"
    r["publicacao"]["instagram"] = {"legenda": "Redes na Prática #07 | Completa.\n🔹 x"}
    assert legenda(r) == "Redes na Prática #07 | Completa.\n🔹 x\n\n#a\n"


def test_pc_atualiza_a_legenda_quando_o_roteiro_muda(tmp_path):
    """Pasta já baixada com a legenda antiga: reescreve só o legenda_instagram.txt, sem baixar o vídeo de novo."""
    from videobot import baixar_fila
    r = json.loads((RAIZ / "roteiros" / "redes_ep18.json").read_text(encoding="utf-8"))
    pasta = tmp_path / baixar_fila.nome_pasta(18, r["serie"]["titulo"])
    pasta.mkdir()
    (pasta / f"redes18_{r['slug'].split('_', 1)[-1]}.mp4").write_bytes(b"v")
    (pasta / "capa_redes18.jpg").write_bytes(b"c")
    (pasta / "legenda_instagram.txt").write_text("antiga", encoding="utf-8")
    baixar_fila.baixar(tmp_path, lambda *a, **k: type("R", (), {"returncode": 1})())
    assert (pasta / "legenda_instagram.txt").read_text(encoding="utf-8") == baixar_fila.legenda(r)
