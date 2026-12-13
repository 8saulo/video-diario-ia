"""11/12: postagem automática no Instagram e no TikTok às 18h (videobot/instagram.py, tiktok.py, postar_social.py).

Pedido do usuário: o episódio do dia da fila sai sozinho no Instagram (Reel) e no TikTok, com a legenda da série
("Redes na Prática #NN | " e no máximo 4 hashtags). Nada aqui chama a rede: HTTP e gh são falsos.
"""
import datetime as dt
import hashlib
import json
from pathlib import Path

import os

import pytest
import yaml

from videobot import conectar_social, instagram, postar_social, tiktok

RAIZ = Path(__file__).resolve().parents[1]
CFG = yaml.safe_load((RAIZ / "config.yml").read_text(encoding="utf-8"))
BRT = dt.timezone(dt.timedelta(hours=-3))


class Resp:
    def __init__(self, corpo, status=200, url=""):
        self.corpo, self.status_code, self.url = corpo, status, url

    def json(self):
        return self.corpo


class HttpFalso:
    """Responde por (método, trecho da URL) na ordem; guarda as chamadas."""

    def __init__(self, respostas):
        self.respostas, self.chamadas = list(respostas), []

    def _r(self, metodo, url, **kw):
        self.chamadas.append((metodo, url, kw))
        for i, (m, trecho, resp) in enumerate(self.respostas):
            if m == metodo and trecho in url:
                return self.respostas.pop(i)[2]
        raise AssertionError(f"chamada inesperada {metodo} {url}")

    def get(self, url, **kw):
        return self._r("GET", url, **kw)

    def post(self, url, **kw):
        return self._r("POST", url, **kw)

    def put(self, url, **kw):
        return self._r("PUT", url, **kw)

    def head(self, url, **kw):
        return self._r("HEAD", url, **kw)


def test_instagram_publica_reel_depois_que_o_video_termina_de_processar():
    """Contêiner REELS com legenda e capa → espera FINISHED → media_publish com o creation_id."""
    http = HttpFalso([
        ("POST", "/123/media", Resp({"id": "C1"})),
        ("GET", "/C1", Resp({"status_code": "IN_PROGRESS"})),
        ("GET", "/C1", Resp({"status_code": "FINISHED"})),
        ("POST", "/123/media_publish", Resp({"id": "M9"})),
    ])
    esperas = []
    mid = instagram.publicar_reel("tok", "123", "https://v/x.mp4", "Redes na Prática #15 | oi", "https://v/c.jpg",
                                  http=http, espera=esperas.append)
    assert mid == "M9" and len(esperas) == 1
    dados = http.chamadas[0][2]["data"]
    assert dados["media_type"] == "REELS" and dados["caption"].startswith("Redes na Prática #15 | ")
    assert dados["cover_url"] == "https://v/c.jpg" and dados["video_url"] == "https://v/x.mp4"
    assert http.chamadas[-1][2]["data"]["creation_id"] == "C1"
    assert "/v27.0/" in http.chamadas[0][1]


def test_instagram_erro_de_processamento_vira_excecao_sem_token_na_mensagem():
    http = HttpFalso([("POST", "/media", Resp({"id": "C1"})), ("GET", "/C1", Resp({"status_code": "ERROR"}))])
    with pytest.raises(instagram.ErroInstagram) as e:
        instagram.publicar_reel("TOKEN_SECRETO", "1", "u", "l", http=http, espera=lambda s: None)
    assert "TOKEN_SECRETO" not in str(e.value)
    http = HttpFalso([("POST", "/media", Resp({"error": {"code": 190, "message": "token inválido"}}, 400))])
    with pytest.raises(instagram.ErroInstagram, match="190"):
        instagram.publicar_reel("TOKEN_SECRETO", "1", "u", "l", http=http)


def test_instagram_recebe_a_url_final_do_release():
    """O download do Release redireciona para o armazenamento do GitHub; o Instagram recebe o endereço final."""
    http = HttpFalso([("HEAD", "releases/download", Resp({}, 200, url="https://release-assets.example/v.mp4?sig=1"))])
    assert instagram.url_final("https://github.com/a/b/releases/download/t/v.mp4", http) == \
        "https://release-assets.example/v.mp4?sig=1"


@pytest.mark.parametrize("tam,esperado", [(3 * 2**20, (3 * 2**20, 1)), (10 * 2**20, (10 * 2**20, 1)),
                                          (25 * 2**20, (10 * 2**20, 2)), (39 * 2**20 + 7, (10 * 2**20, 3))])
def test_tiktok_divide_o_video_em_partes_validas(tam, esperado):
    """Regra do TikTok: partes de 5 a 64 MB, quantidade = floor(tamanho/parte), a última leva o resto (< 128 MB)."""
    parte, qtd = tiktok.partes(tam)
    assert (parte, qtd) == esperado
    fx = tiktok.faixas(tam, parte, qtd)
    assert fx[0][0] == 0 and fx[-1][1] == tam - 1
    assert all(b + 1 == c for (_, b), (c, _) in zip(fx, fx[1:]))
    assert fx[-1][1] - fx[-1][0] + 1 < 128 * 2**20


def test_tiktok_inbox_envia_em_partes_e_espera_chegar_na_caixa(tmp_path):
    video = tmp_path / "v.mp4"
    video.write_bytes(b"x" * (25 * 2**20))
    http = HttpFalso([
        ("POST", "/inbox/video/init/", Resp({"data": {"publish_id": "P1", "upload_url": "https://up/1"}, "error": {"code": "ok"}})),
        ("PUT", "https://up/1", Resp({}, 206)), ("PUT", "https://up/1", Resp({}, 201)),
        ("POST", "/status/fetch/", Resp({"data": {"status": "PROCESSING_UPLOAD"}, "error": {"code": "ok"}})),
        ("POST", "/status/fetch/", Resp({"data": {"status": "SEND_TO_USER_INBOX"}, "error": {"code": "ok"}})),
    ])
    res = tiktok.enviar("tok", video, "Redes na Prática #15 | x", http=http, espera=lambda s: None)
    assert res["status"] == "SEND_TO_USER_INBOX" and res["publish_id"] == "P1"
    init = http.chamadas[0][2]["json"]["source_info"]
    assert init == {"source": "FILE_UPLOAD", "video_size": 25 * 2**20, "chunk_size": 10 * 2**20, "total_chunk_count": 2}
    assert http.chamadas[1][2]["headers"]["Content-Range"] == f"bytes 0-{10 * 2**20 - 1}/{25 * 2**20}"
    assert http.chamadas[2][2]["headers"]["Content-Range"] == f"bytes {10 * 2**20}-{25 * 2**20 - 1}/{25 * 2**20}"


def test_tiktok_direto_usa_a_legenda_e_recusa_privacidade_indisponivel(tmp_path):
    video = tmp_path / "v.mp4"
    video.write_bytes(b"x" * 100)
    info = Resp({"data": {"privacy_level_options": ["SELF_ONLY"]}, "error": {"code": "ok"}})
    with pytest.raises(tiktok.ErroTikTok, match="PUBLIC_TO_EVERYONE"):
        tiktok.enviar("t", video, "leg", modo="direto", privacidade="PUBLIC_TO_EVERYONE",
                      http=HttpFalso([("POST", "creator_info", info)]))
    http = HttpFalso([
        ("POST", "creator_info", info),
        ("POST", "/video/init/", Resp({"data": {"publish_id": "P", "upload_url": "https://up"}, "error": {"code": "ok"}})),
        ("PUT", "https://up", Resp({}, 201)),
        ("POST", "status", Resp({"data": {"status": "PUBLISH_COMPLETE", "publicaly_available_post_id": [77]},
                                 "error": {"code": "ok"}})),
    ])
    res = tiktok.enviar("t", video, "Redes na Prática #15 | x", modo="direto", privacidade="SELF_ONLY", http=http)
    assert res["post_id"] == "77"
    assert http.chamadas[1][2]["json"]["post_info"]["title"] == "Redes na Prática #15 | x"


def test_tiktok_sem_auditoria_explica_o_motivo():
    r = Resp({"error": {"code": "unaudited_client_can_only_post_to_private_accounts", "message": ""}}, 403)
    with pytest.raises(tiktok.ErroTikTok, match="inbox"):
        tiktok._checar(r)


def test_pkce_do_tiktok_desktop_e_sha256_em_hexadecimal():
    v, d = conectar_social.pkce()
    assert 43 <= len(v) <= 128 and d == hashlib.sha256(v.encode()).hexdigest()
    url = conectar_social.url_autorizar("CK", "E", d)
    assert "redirect_uri=http%3A%2F%2Flocalhost%3A8765%2Fcallback%2F" in url and "video.publish" in url.replace("%2C", ",")


def test_episodio_do_dia_sai_as_11h_no_instagram_e_tiktok():
    """11/12: pedido do usuário: tudo às 11h (YouTube, Instagram e TikTok)."""
    it = postar_social.item_do_dia(CFG, dt.date(2026, 12, 11))
    assert it["ep"] == 15 and it["hora"] == "11:00"
    assert fila_agenda_hora() == "11:00"
    assert postar_social.item_do_dia(CFG, dt.date(2026, 12, 1)) is None
    assert postar_social.segundos_ate(it, dt.datetime(2026, 12, 11, 10, 10, tzinfo=BRT)) == 50 * 60
    assert postar_social.segundos_ate(it, dt.datetime(2026, 12, 11, 12, 0, tzinfo=BRT)) == 0


def fila_agenda_hora():
    from videobot import fila
    return fila.agenda(CFG)[0]["hora"]


def _ambiente(monkeypatch, anexos):
    for n in ("IG_ACCESS_TOKEN", "IG_USER_ID", "TIKTOK_CLIENT_KEY", "TIKTOK_CLIENT_SECRET", "TIKTOK_REFRESH_TOKEN"):
        monkeypatch.setenv(n, "x-" + n)
    monkeypatch.delenv("GH_SECRETS_TOKEN", raising=False)
    monkeypatch.setattr(postar_social, "anexos", lambda tag: anexos)
    marcados, gh = [], []
    monkeypatch.setattr(postar_social, "_marcar", lambda tag, tmp, nome, c: marcados.append(nome))

    class R:
        returncode = 0
    monkeypatch.setattr(postar_social, "_gh", lambda *a, **k: gh.append(a) or R())
    return marcados, gh


def test_posta_nas_duas_com_a_legenda_da_serie_e_marca_o_release(monkeypatch):
    marcados, _ = _ambiente(monkeypatch, ["redes15_dhcp.mp4", "previa.mp4", "capa_redes15.jpg", "youtube.txt"])
    monkeypatch.setattr(instagram, "url_final", lambda u: u)
    monkeypatch.setattr(instagram, "link", lambda t, m: "https://instagram.com/reel/x")
    ig, tt = {}, {}
    monkeypatch.setattr(instagram, "publicar_reel", lambda tok, i, v, leg, capa: ig.update(v=v, leg=leg, capa=capa) or "M")
    monkeypatch.setattr(tiktok, "renovar", lambda *a: {"access_token": "A", "refresh_token": "x-TIKTOK_REFRESH_TOKEN"})
    monkeypatch.setattr(tiktok, "enviar", lambda tok, v, leg, modo, privacidade: tt.update(v=v, leg=leg, modo=modo)
                        or {"status": "SEND_TO_USER_INBOX", "publish_id": "P", "post_id": ""})
    dormiu = []
    erros = postar_social.postar(CFG, dt.date(2026, 12, 11), dormir=dormiu.append)
    assert erros == [] and len(dormiu) == 1
    assert sorted(marcados) == ["instagram.txt", "tiktok.txt"]
    assert ig["v"].endswith("/redes15_dhcp.mp4") and ig["capa"].endswith("/capa_redes15.jpg")
    assert ig["leg"].startswith("Redes na Prática #15 | ") and ig["leg"] == tt["leg"]
    assert ig["leg"].count("#") - 1 <= 4
    assert tt["modo"] == "inbox" and tt["v"].name == "redes15_dhcp.mp4"


def test_nao_posta_de_novo_e_uma_plataforma_falhar_nao_trava_a_outra(monkeypatch):
    marcados, _ = _ambiente(monkeypatch, ["v.mp4", "instagram.txt"])
    chamou = []
    monkeypatch.setattr(instagram, "publicar_reel", lambda *a: chamou.append("ig"))
    monkeypatch.setattr(tiktok, "renovar", lambda *a: (_ for _ in ()).throw(tiktok.ErroTikTok("refresh expirado")))
    erros = postar_social.postar(CFG, dt.date(2026, 12, 11), esperar=False)
    assert chamou == [] and marcados == [] and erros == ["TikTok: refresh expirado"]

    marcados, _ = _ambiente(monkeypatch, ["v.mp4", "instagram.txt", "tiktok.txt"])
    assert postar_social.postar(CFG, dt.date(2026, 12, 11), esperar=False) == []


def test_sem_segredos_da_plataforma_so_avisa(monkeypatch, capsys):
    marcados, _ = _ambiente(monkeypatch, ["v.mp4"])
    monkeypatch.setenv("IG_ACCESS_TOKEN", "")
    monkeypatch.setattr(tiktok, "renovar", lambda *a: {"access_token": "A"})
    monkeypatch.setattr(tiktok, "enviar", lambda *a, **k: {"status": "SEND_TO_USER_INBOX", "publish_id": "P", "post_id": ""})
    assert postar_social.postar(CFG, dt.date(2026, 12, 11), esperar=False) == []
    assert marcados == ["tiktok.txt"] and "instagram: sem os Secrets" in capsys.readouterr().out


def test_release_inexistente_e_erro(monkeypatch):
    _ambiente(monkeypatch, None)
    assert "não existe" in postar_social.postar(CFG, dt.date(2026, 12, 11), esperar=False)[0]


def test_workflow_das_11h_tem_os_segredos_e_comeca_antes():
    """13/12: o workflow posta só o Instagram; o TikTok saiu dele (o refresh token trocado no GitHub se perdia)."""
    wf = yaml.safe_load((RAIZ / ".github" / "workflows" / "postar-social.yml").read_text(encoding="utf-8"))
    assert wf[True]["schedule"][0]["cron"] == "10 13 * * *"  # 10:10 de Brasília
    env = wf["jobs"]["postar"]["steps"][-1]["env"]
    for n in ("IG_ACCESS_TOKEN", "IG_USER_ID"):
        assert env[n] == "${{ secrets.%s }}" % n
    assert env["POSTAR_PLATAFORMAS"] == "instagram" and not any(n.startswith("TIKTOK_") for n in env)
    assert wf["concurrency"]["group"] != "fila-serie"


def test_token_do_login_unificado_usa_graph_facebook_e_nao_expira():
    """Login unificado da Meta gera token de usuário do sistema (EAA…): vai para graph.facebook.com, a conta é lida
    pelo id do Instagram e a renovação devolve o mesmo token (não expira)."""
    http = HttpFalso([("GET", "graph.facebook.com/v27.0/1784", Resp({"id": "1784", "username": "sauloconectati"}))])
    assert instagram.conta("EAAxyz", "1784", http=http)["username"] == "sauloconectati"
    assert instagram.renovar("EAAxyz") == {"access_token": "EAAxyz"}
    http = HttpFalso([("POST", "graph.facebook.com/v27.0/1784/media", Resp({"id": "C"})),
                      ("GET", "graph.facebook.com/v27.0/C", Resp({"status_code": "FINISHED"})),
                      ("POST", "graph.facebook.com/v27.0/1784/media_publish", Resp({"id": "M"}))])
    assert instagram.publicar_reel("EAAxyz", "1784", "u", "l", http=http) == "M"
    with pytest.raises(instagram.ErroInstagram, match="IG_USER_ID"):
        instagram.conta("EAAxyz")


def test_erro_da_meta_nunca_mostra_o_token_e_colagem_dupla_vira_uma():
    """11/12: a Meta respondeu "Malformed access token EAA…" com o token inteiro (o usuário colou duas vezes, já que o
    prompt não mostra nada). O erro esconde o token e o prompt fica com uma cópia só."""
    tok = "EAAcLQqe" + "x1Y2z3" * 20
    http = HttpFalso([("GET", "/17", Resp({"error": {"code": 190, "message": f"Malformed access token {tok}{tok}"}}, 400))])
    with pytest.raises(instagram.ErroInstagram) as e:
        instagram.conta(tok, "17", http=http)
    assert "x1Y2z3" not in str(e.value) and "190" in str(e.value)
    assert conectar_social.sem_repeticao(tok + tok) == tok
    assert conectar_social.sem_repeticao(f" {tok}\r\n") == tok
    assert conectar_social.sem_repeticao("abc") == "abc"


def test_segredo_vem_da_area_de_transferencia_e_nao_do_prompt(monkeypatch):
    """11/12: no console do Windows o getpass não aceita Ctrl+V (chegou 1 caractere e o resto vazou no PowerShell).
    O segredo é lido da área de transferência depois de um Enter, sem passar pela tela."""
    monkeypatch.delenv("IG_ACCESS_TOKEN", raising=False)
    tok = "EAA" + "k" * 60
    assert conectar_social._pedir("IG_ACCESS_TOKEN", ler=lambda: tok + "\r\n", entrada=lambda p: "") == tok
    with pytest.raises(SystemExit):
        conectar_social._pedir("IG_ACCESS_TOKEN", ler=lambda: " ", entrada=lambda p: "")


def test_reagenda_no_youtube_so_o_que_ainda_nao_saiu():
    """11/12: a fila passou de 18h para 11h; os vídeos já agendados vão para 11h do seu dia, e o de hoje (já público)
    e os sem youtube.txt ficam como estão."""
    from videobot import fila
    links = {"video-2026-12-12-redes16_dns-curto": "https://youtu.be/AAA ",
             "video-2026-12-13-redes17_ping_traceroute-curto": "https://youtu.be/BBB"}
    chamadas = []
    feitos = fila.reagendar_youtube(CFG, links.get, lambda v, q: chamadas.append((v, q)) or "2026-12-12T21:00:00Z",
                                    agora=dt.datetime(2026, 12, 11, 21, 30, tzinfo=BRT))
    assert [c[0] for c in chamadas] == ["AAA", "BBB"]
    assert chamadas[0][1] == dt.datetime(2026, 12, 12, 11, 0, tzinfo=BRT) and len(feitos) == 2


def test_youtube_reagendar_troca_so_o_publishat_de_video_privado():
    from videobot import youtube
    st = {"privacyStatus": "private", "publishAt": "2026-12-12T21:00:00Z", "selfDeclaredMadeForKids": False,
          "uploadStatus": "processed"}
    http = HttpFalso([("GET", "/videos", Resp({"items": [{"status": st}]})), ("PUT", "/videos", Resp({}, 200))])
    antes = youtube.reagendar("AAA", dt.datetime(2026, 12, 12, 11, 0, tzinfo=BRT), "t", http=http)
    assert antes == "2026-12-12T21:00:00Z"
    corpo = http.chamadas[1][2]["json"]
    assert corpo["status"]["publishAt"] == "2026-12-12T14:00:00Z" and "uploadStatus" not in corpo["status"]
    http = HttpFalso([("GET", "/videos", Resp({"items": [{"status": {"privacyStatus": "public"}}]}))])
    assert youtube.reagendar("AAA", dt.datetime(2026, 12, 12, 11, 0, tzinfo=BRT), "t", http=http) == ""


def test_retorno_do_login_ignora_favicon_e_pega_o_code(monkeypatch):
    """11/12: o navegador pediu outra coisa antes do retorno do login e o script desistiu ("retorno inválido").
    Agora requisições sem code/error são ignoradas e o code com o state certo é aceito."""
    import threading
    import time
    import urllib.request
    monkeypatch.setattr(conectar_social, "PORTA", 18765)
    res = {}
    t = threading.Thread(target=lambda: res.update(code=conectar_social._esperar_codigo("EST")))
    t.start()
    time.sleep(0.5)
    for caminho in ("/favicon.ico", "/callback/?code=C1&state=EST"):
        try:
            urllib.request.urlopen(f"http://127.0.0.1:18765{caminho}", timeout=5).read()
        except Exception:
            pass
    t.join(timeout=15)
    assert res.get("code") == "C1"


def test_disparo_cedo_demais_nao_espera_alem_do_limite_do_job(monkeypatch, capsys):
    """13/12: o cron das 10:10 rodou às 02:11, esperou 9 h pelas 11h e o job foi cancelado no limite de 3 h sem postar.
    Agora, se falta mais que ESPERA_MAX, sai sem erro e sem postar (o disparo das 10:30 do PC posta no horário)."""
    marcados, _ = _ambiente(monkeypatch, ["redes15_dhcp.mp4", "capa_redes15.jpg"])
    monkeypatch.setattr(postar_social, "segundos_ate", lambda it, agora: 9 * 3600)
    monkeypatch.setattr(instagram, "publicar_reel", lambda *a, **k: pytest.fail("não podia postar"))
    dormiu = []
    assert postar_social.postar(CFG, dt.date(2026, 12, 11), dormir=dormiu.append) == []
    assert dormiu == [] and marcados == [] and "cedo demais" in capsys.readouterr().out
    assert postar_social.ESPERA_MAX < 180 * 60


def test_tiktok_guarda_o_refresh_token_novo_no_pc_e_workflow_so_faz_o_instagram(monkeypatch):
    """13/12: o GitHub renovou o TikTok, o token novo se perdeu e o antigo (PC e Secret) parou de valer
    ("invalid_grant"). Agora o token trocado vai na hora para o setx do PC, e POSTAR_PLATAFORMAS separa onde
    cada plataforma roda."""
    marcados, gh = _ambiente(monkeypatch, ["v.mp4"])
    setx = []
    monkeypatch.setattr(postar_social.sys, "platform", "win32")
    monkeypatch.setattr(postar_social.subprocess, "run", lambda cmd, **k: setx.append(cmd))
    monkeypatch.setattr(tiktok, "renovar", lambda *a: {"access_token": "A", "refresh_token": "NOVO"})
    monkeypatch.setattr(tiktok, "enviar", lambda *a, **k: {"status": "SEND_TO_USER_INBOX", "publish_id": "P", "post_id": ""})
    monkeypatch.setattr(instagram, "publicar_reel", lambda *a, **k: pytest.fail("PC não posta o Instagram"))
    monkeypatch.setenv("POSTAR_PLATAFORMAS", "tiktok")
    assert postar_social.postar(CFG, dt.date(2026, 12, 11), esperar=False) == []
    assert setx == [["setx", "TIKTOK_REFRESH_TOKEN", "NOVO"]] and os.environ["TIKTOK_REFRESH_TOKEN"] == "NOVO"
    assert marcados == ["tiktok.txt"]
    assert not any("NOVO" in str(a) for a in gh)  # o valor vai pela entrada padrão, nunca na linha de comando

    marcados, _ = _ambiente(monkeypatch, ["v.mp4"])
    monkeypatch.setenv("POSTAR_PLATAFORMAS", "instagram")
    monkeypatch.setattr(instagram, "url_final", lambda u: u)
    monkeypatch.setattr(instagram, "link", lambda t, m: "L")
    monkeypatch.setattr(instagram, "publicar_reel", lambda *a, **k: "M")
    monkeypatch.setattr(tiktok, "renovar", lambda *a: pytest.fail("workflow não mexe no TikTok"))
    assert postar_social.postar(CFG, dt.date(2026, 12, 11), esperar=False) == [] and marcados == ["instagram.txt"]


def test_renovacao_noturna_nao_mexe_no_token_do_tiktok(monkeypatch):
    """13/12: renovar o TikTok de madrugada trocava o refresh token em paralelo com a postagem."""
    monkeypatch.delenv("IG_ACCESS_TOKEN", raising=False)
    monkeypatch.setenv("TIKTOK_REFRESH_TOKEN", "R")
    monkeypatch.setattr(tiktok, "renovar", lambda *a: pytest.fail("não pode renovar o TikTok"))
    assert postar_social.renovar_tokens() == []
