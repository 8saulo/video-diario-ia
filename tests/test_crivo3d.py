"""CRIVO 3D (04/12): câmera atravessando objeto, objeto colado na lente, superfícies piscando,
fundo cortado e luz estourada não podem chegar ao YouTube.

Motivo: o #08 saiu com o teto da sala brigando com a laje do telhado (faixa vermelha piscando no
começo) e com a caneta de limpeza passando por dentro da câmera no macro do conector. O usuário
avisou que isso já tinha acontecido em outros vídeos e não aceita mais.
"""
import json
import re
from pathlib import Path

import pytest

from videobot import render, youtube

RAIZ = Path(__file__).resolve().parent.parent
VIDEOS = sorted((RAIZ / "engine" / "videos").glob("redes*.js"))
ENGINE = (RAIZ / "engine" / "engine.js").read_text(encoding="utf-8")
R08 = (RAIZ / "engine" / "videos" / "redes08.js").read_text(encoding="utf-8")


@pytest.mark.parametrize("arq", VIDEOS, ids=[p.stem for p in VIDEOS])
def test_todo_video_3d_expoe_cena_e_camera_para_o_crivo(arq):
    """Sem M3.cena() o crivo 3D não enxerga a cena e o vídeo passaria sem conferência."""
    js = arq.read_text(encoding="utf-8")
    assert "M3.cena = function () { return { S: S, C: C, R: R }; };" in js
    assert js.index("M3.cena") < js.index(f"window.VIDEO3D.{arq.stem} = M3")


def test_engine_mede_os_cinco_defeitos_de_camera_e_luz():
    """window.crivo3d cobre os casos vistos: lente dentro do objeto, objeto colado, piscar, corte e estouro."""
    corpo = ENGINE[ENGINE.index("window.crivo3d = function"):ENGINE.index("window.audit = function")]
    for frase in ("câmera dentro ou encostada", "objeto colado na câmera", "superfícies sobrepostas piscando",
                  "fundo cortado pelo alcance", "área branca estourada", "cor estourada por luz"):
        assert frase in corpo, frase
    assert "C.far" in corpo and "hs[1]" in corpo


def test_agrupar_junta_amostras_por_cena_e_problema():
    """Várias amostras seguidas do mesmo defeito viram um alerta só, com o trecho em que aparece."""
    am = [{"seg": "gancho", "lt": 6.25, "problemas": ["superfícies sobrepostas piscando (6% da tela)"]},
          {"seg": "gancho", "lt": 9.75, "problemas": ["superfícies sobrepostas piscando (25% da tela)"]},
          {"seg": "dica", "lt": 4.75, "problemas": ["câmera dentro ou encostada num objeto"]},
          {"seg": "leds", "lt": 1.0, "problemas": []}]
    al = render.agrupar_crivo3d(am)
    assert len(al) == 2
    g = next(a for a in al if a["seg"] == "gancho")
    assert g["tipo"] == "3D: superfícies sobrepostas piscando" and (g["de"], g["ate"]) == (6.25, 9.75)


def test_cena_3d_que_nao_desenha_vira_alerta():
    """Erro de JS que deixa o 3D em branco (aconteceu ao editar o #08) não pode passar como 'limpo'."""
    assert render.agrupar_crivo3d([])[0]["tipo"].startswith("3D: a cena 3D não desenhou")


def test_crivo_so_roda_em_video_com_cena_propria():
    """Vídeos sem engine/videos/<nome>.js não abrem o navegador para o crivo 3D."""
    assert render.crivo_3d({"scene3d": "planta", "w": 1080, "h": 1920}) == []


def test_youtube_nao_publica_video_com_alerta_3d(tmp_path, monkeypatch):
    """Alerta do crivo 3D em saida/ultimo.json barra o envio antes de qualquer chamada ao YouTube."""
    (tmp_path / "saida").mkdir()
    video = tmp_path / "v.mp4"; video.write_bytes(b"x")
    (tmp_path / "saida" / "ultimo.json").write_text(json.dumps({"video": str(video), "alertas3d": [
        {"seg": "dica", "tipo": "3D: câmera dentro ou encostada num objeto", "de": 4.75, "ate": 4.75}]}), encoding="utf-8")
    monkeypatch.setattr(youtube, "RAIZ", tmp_path)
    monkeypatch.setattr(youtube, "configurado", lambda: True)
    monkeypatch.setattr(youtube, "_token", lambda: pytest.fail("não deveria pedir token"))
    with pytest.raises(RuntimeError, match="CRIVO 3D barrou"):
        youtube.publicar({})


def test_redes08_teto_fica_abaixo_da_laje_do_telhado():
    """Teto e laje no mesmo y=2,7 brigavam na profundidade: faixa vermelha piscando no começo do #08."""
    assert "0, AL - 0.02, 0.6).rotation.x = Math.PI / 2;" in R08
    laje = re.search(r"BoxGeometry\(6\.4, ([\d.]+), 4\), std\(0x8a3d2c\), 0, ([\d.]+),", R08)
    assert float(laje.group(2)) - float(laje.group(1)) / 2 >= 2.7


def test_redes08_macro_fica_longe_do_eixo_da_caneta():
    """A caneta corre no eixo z do conector; a lente tem que ficar a mais de 1 m desse eixo o tempo todo."""
    import math
    dist = float(re.search(r"MACRO_DIST = ([\d.]+)", R08).group(1))
    m = re.search(r"case 'dica': \{.*?const a = (-?[\d.]+) - ([\d.]+) \* s, r = MACRO_DIST;", R08, re.S)
    a0, da = float(m.group(1)), float(m.group(2))
    for k in range(11):
        a = a0 - da * k / 10
        assert abs(math.sin(a)) * dist > 1.0
    assert re.search(r"MAC\.nucleo\.scale\.setScalar\(\(limpo \? 0\.0\d", R08), "brilho do núcleo virava mancha branca"
    assert "0.005, 1200)" in R08, "céu cortado pelo alcance da câmera no macro"


def test_redes08_gancho_termina_na_prateleira_e_nao_numa_parede_vazia():
    """04/12: o recuo do gancho parava olhando a parede entre a prateleira e a janela. Agora mira a prateleira
    (entre a ONU em x=−1,1 e o roteador em x=−0,5, abaixo de 1 m) e ela fica acima da legenda."""
    m = re.search(r"GANCHO_FIM = \{ pos: V\(([-\d.]+), ([-\d.]+), ([-\d.]+)\), alvo: V\(([-\d.]+), ([-\d.]+), ([-\d.]+)\) \}", R08)
    px, py, pz, ax, ay, az = map(float, m.groups())
    assert -1.1 <= ax <= -0.5 and ay < 1.0 and az < -1.5
    assert "GANCHO_FIM, k); }" in R08


def test_trilha_fixada_no_roteiro_vale_mais_que_o_sorteio(tmp_path, monkeypatch):
    """Refazer no mesmo dia sorteava a mesma música (semente = data). Com "trilha" no roteiro, usa a faixa fixada."""
    from videobot import musica
    pedidas = []
    monkeypatch.setattr(musica, "baixar", lambda c, pasta: pedidas.append(c["url"]) or {"wav": pasta / "m.wav", "titulo": "trilha", "credito": "x", "pagina": ""})
    monkeypatch.setattr(musica, "escolher", lambda *a, **k: pytest.fail("não deveria sortear"))
    musica.da_trilha({"trilha": {"url": "u1", "titulo": "t", "autor": "a", "licenca": "CC BY 3.0"}}, {}, tmp_path)
    assert pedidas == ["u1"]
    r08 = json.loads((RAIZ / "roteiros" / "redes_ep08.json").read_text(encoding="utf-8"))
    assert r08["trilha"]["titulo"] == "Ambient Voyager" and r08["trilha"]["licenca"].startswith("CC BY")


@pytest.mark.lento
@pytest.mark.parametrize("n", ["08"])   # 02–07: varredura na madrugada (o #03 acusou superfícies piscando; conferir antes de incluir)
def test_episodios_aprovados_passam_no_crivo_3d(n):
    """Roda o crivo 3D de verdade (Chromium) no episódio com cena própria: nenhum alerta."""
    import datetime as dt
    from videobot import util
    from videobot.pipeline import escolher_paleta
    rot = RAIZ / "roteiros" / f"redes_ep{n}.json"
    if not rot.exists():
        pytest.skip("episódio sem roteiro aprovado")
    cfg = util.carregar_config(); cfg["formato"] = "curto"; cfg["visual"]["paleta"] = "redes"
    escolher_paleta(cfg, [], dt.date.today())
    roteiro = json.loads(rot.read_text(encoding="utf-8"))
    narr = {"cenas": {}}
    for sc in (sc for ch in roteiro["chapters"] for sc in ch["scenes"]):
        ws = sc["text"].split(); d = max(4.0, len(ws) * 0.37)
        narr["cenas"][sc["id"]] = {"dur": d, "wav": "", "words": [{"w": w, "s": i * d / len(ws), "e": (i + 0.8) * d / len(ws)} for i, w in enumerate(ws)]}
    assert render.crivo_3d(render.montar_timeline(roteiro, narr, cfg)) == []
