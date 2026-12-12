"""Publicação no YouTube (API oficial) e aprendizado com o YouTube Analytics.

Autorização (OAuth, uma vez só): `python -m videobot youtube-auth --cliente client_secret.json` no seu PC abre o login do
Google e mostra o refresh token. No GitHub: Secrets YT_CLIENT_ID, YT_CLIENT_SECRET e YT_REFRESH_TOKEN. Sem eles, nada é
publicado (o vídeo continua no Release). As chaves nunca são impressas pelo pipeline.

- publicar(): upload resumível do vídeo + metadados (título, descrição, tags, categoria, idioma, rótulo de conteúdo sintético)
  e thumb; privacidade em entrega.youtube.privacidade (private | unlisted | public) e agendamento opcional.
- atualizar_desempenho(): lê do Analytics visualizações, retenção média, duração média e inscritos dos vídeos publicados e grava
  historico/desempenho.json.
- licoes(): resume o que funcionou e o que não funcionou (por retenção), para entrar no prompt do roteiro.
"""
from __future__ import annotations

import datetime as dt
import json
import os
from pathlib import Path

import requests

from .util import RAIZ, chave, escrever_json, ler_json, log, nota

TOKEN_URL = "https://oauth2.googleapis.com/token"
# 11/12: "youtube" permite mudar o horário de vídeos já agendados (videos.update); só upload não deixa
ESCOPOS = ["https://www.googleapis.com/auth/youtube.upload", "https://www.googleapis.com/auth/youtube", "https://www.googleapis.com/auth/youtube.readonly",
           "https://www.googleapis.com/auth/yt-analytics.readonly"]
DESEMPENHO = RAIZ / "historico" / "desempenho.json"


def configurado() -> bool:
    return all(chave(n) for n in ("YT_CLIENT_ID", "YT_CLIENT_SECRET", "YT_REFRESH_TOKEN"))


def _token() -> str:
    r = requests.post(TOKEN_URL, data={"client_id": chave("YT_CLIENT_ID"), "client_secret": chave("YT_CLIENT_SECRET"),
                                       "refresh_token": chave("YT_REFRESH_TOKEN"), "grant_type": "refresh_token"}, timeout=30)
    if r.status_code != 200:
        raise RuntimeError(f"o Google recusou a autorização (HTTP {r.status_code}); refaça o youtube-auth")
    return r.json()["access_token"]


def canal_do_token(token: str, get=None) -> str:
    """Nome e @ do canal que o token autoriza (channels?mine=true). Mostra para onde os envios vão; "" se não der."""
    get = get or requests.get
    try:
        r = get("https://www.googleapis.com/youtube/v3/channels", params={"part": "snippet", "mine": "true"},
                headers={"Authorization": f"Bearer {token}"}, timeout=30)
        it = (r.json().get("items") or []) if r.status_code == 200 else []
    except Exception:
        return ""
    if not it:
        return ""
    sn = it[0].get("snippet") or {}
    arroba = sn.get("customUrl", "")
    return (sn.get("title", "") + (f" ({arroba})" if arroba else "")).strip()


def metadados(pub_md: Path | None, ultimo: dict, cfg: dict, agora: dt.datetime | None = None) -> dict:
    """Título, descrição e tags a partir do pacote de publicação do vídeo (publicacao.md)."""
    ycfg = (cfg.get("entrega") or {}).get("youtube") or {}
    texto = pub_md.read_text(encoding="utf-8") if pub_md and pub_md.is_file() else ""

    def bloco(titulo: str) -> str:
        i = texto.find(titulo)
        if i < 0:
            return ""
        a = texto.find("```", i)
        b = texto.find("```", a + 3)
        return texto[a + 3:b].strip() if a >= 0 and b > a else ""
    desc = bloco("### Descrição")
    tags = [t.strip() for t in bloco("### Tags").split(",") if t.strip()]
    status = {"privacyStatus": ycfg.get("privacidade", "private"), "selfDeclaredMadeForKids": False,
              "containsSyntheticMedia": True}  # narração com voz sintética: o YouTube pede esse rótulo
    # YT_AGENDAR_HORA (input "hora" do workflow Publicar no YouTube) troca o horário do config só nesse envio
    agendar = str(os.environ.get("YT_AGENDAR_HORA") or ycfg.get("agendar_hora") or "").strip()
    if agendar and status["privacyStatus"] in ("private", "public"):
        # o YouTube só agenda vídeo privado: ele sobe privado com publishAt e vira PÚBLICO sozinho no horário (Brasília)
        h, m = (agendar.split(":") + ["0"])[:2]
        agora = agora or dt.datetime.now(dt.timezone(dt.timedelta(hours=-3)))
        quando = agora.astimezone(dt.timezone(dt.timedelta(hours=-3))).replace(hour=int(h), minute=int(m), second=0, microsecond=0)
        # 09/12: YT_AGENDAR_DATA (input "data" do workflow, AAAA-MM-DD) fixa o dia. Sem isso, agendar depois do horário
        # de hoje num canal "public" publicava na hora (o #14 aprovado às 20h iria ao ar em vez de esperar o dia seguinte)
        dia = str(os.environ.get("YT_AGENDAR_DATA") or "").strip()
        if dia:
            d = dt.date.fromisoformat(dia)
            quando = quando.replace(year=d.year, month=d.month, day=d.day)
            if quando < agora + dt.timedelta(minutes=20):
                raise SystemExit(f"YouTube: a data pedida ({dia} {agendar}) já passou; nada foi enviado")
        if quando < agora + dt.timedelta(minutes=20):
            if status["privacyStatus"] == "public":
                quando = None  # a rotina atrasou e o horário já passou: publica na hora, sem esperar o dia seguinte
            else:
                quando += dt.timedelta(days=1)
        if quando:
            status["privacyStatus"] = "private"
            status["publishAt"] = quando.astimezone(dt.timezone.utc).isoformat().replace("+00:00", "Z")
    # 11/12: o YouTube recusa "<" e ">" no título e na descrição (HTTP 400 "invalid video description"; o #18 tinha
    # "< 50 ms"). Vão como os sinais de largura cheia, que aparecem iguais.
    limpo = lambda t: str(t).replace("<", "＜").replace(">", "＞")
    desc = limpo(desc)
    tags = [limpo(t).replace("＜", "").replace("＞", "") for t in tags]
    return {"snippet": {"title": limpo(ultimo.get("titulo") or "Vídeo")[:100], "description": desc[:4900], "tags": tags[:30],
                        "categoryId": str(ycfg.get("categoria_id", "28")), "defaultLanguage": "pt-BR", "defaultAudioLanguage": "pt-BR"},
            "status": status}


def escolher_thumb(thumbs: list, curto: bool = False) -> Path | None:
    """Capa do YouTube conforme o formato: curto -> a vertical (capa_1080x1920); longo -> a horizontal, a maior que
    caiba no limite de 2 MB da API (thumb_1920x1080, senão thumb_1280x720). Sem a do formato, usa a outra.
    20/11/2026: o filtro pegava a capa vertical e depois a descartava, e o vídeo subia sem capa."""
    fs = [Path(t) for t in thumbs or [] if Path(t).exists() and Path(t).stat().st_size <= 2 * 1024 * 1024]
    vert = [f for f in fs if f.name.startswith("capa_")]
    hor = sorted((f for f in fs if not f.name.startswith("capa_")), key=lambda f: ("1920" not in f.name, "1280" not in f.name))
    ordem = vert + hor if curto else hor + vert
    return ordem[0] if ordem else None


def reagendar(vid: str, quando: dt.datetime, token: str, http=requests) -> str:
    """Troca o publishAt de um vídeo agendado (privado). Devolve o horário antigo; vídeo já público não é mexido."""
    h = {"Authorization": f"Bearer {token}"}
    r = http.get("https://www.googleapis.com/youtube/v3/videos", params={"part": "status", "id": vid}, headers=h,
                 timeout=30)
    itens = r.json().get("items") or [] if r.status_code == 200 else []
    if not itens:
        raise RuntimeError(f"vídeo {vid} não encontrado (HTTP {r.status_code})")
    st = itens[0]["status"]
    antes = st.get("publishAt", "")
    if st.get("privacyStatus") != "private" or not antes:
        return antes
    novo = {k: st[k] for k in ("privacyStatus", "selfDeclaredMadeForKids", "license", "embeddable",
                                "publicStatsViewable", "containsSyntheticMedia") if k in st}
    novo["publishAt"] = quando.astimezone(dt.timezone.utc).isoformat().replace("+00:00", "Z")
    u = http.put("https://www.googleapis.com/youtube/v3/videos", params={"part": "status"}, headers=h, timeout=30,
                 json={"id": vid, "status": novo})
    if u.status_code != 200:
        raise RuntimeError(f"YouTube recusou o novo horário de {vid} (HTTP {u.status_code}: {u.text[:160]})")
    return antes


def aplicar_thumb(vid: str, thumb: Path, token: str | None = None) -> bool:
    """Envia a thumb personalizada. Exige os "Recursos intermediários" ATIVADOS no Studio (Configurações → Canal →
    Qualificação para recursos → Verificar número de telefone); "Qualificado" não basta (403)."""
    rt = requests.post(f"https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId={vid}",
                       headers={"Authorization": f"Bearer {token or _token()}", "Content-Type": "image/jpeg"},
                       data=thumb.read_bytes(), timeout=120)
    if rt.status_code != 200:
        nota(f"YouTube: thumb não aplicada (HTTP {rt.status_code}: {rt.text[:160]}); ative os recursos intermediários no Studio (verificar telefone do canal).")
        return False
    log(f"YouTube: thumb aplicada ({thumb.name})")
    return True


def esperar_processamento(vid: str, token: str, limite: float = 600, passo: float = 15, dormir=None) -> bool:
    """Espera o YouTube terminar de processar o vídeo. 21/11/2026: a capa enviada no mesmo segundo do upload foi aceita,
    mas o YouTube não gerou a versão vertical dos Shorts (shortsAspectRatio) e a aba Shorts mostrou um quadro do vídeo."""
    import time
    dormir = dormir or time.sleep
    gasto = 0.0
    while gasto <= limite:
        r = requests.get("https://www.googleapis.com/youtube/v3/videos", params={"part": "status,processingDetails", "id": vid},
                         headers={"Authorization": f"Bearer {token}"}, timeout=30)
        it = (r.json().get("items") or [{}])[0] if r.status_code == 200 else {}
        proc = (it.get("processingDetails") or {}).get("processingStatus")
        if (it.get("status") or {}).get("uploadStatus") == "processed" or proc in ("succeeded", "failed", "terminated"):
            return True
        dormir(passo)
        gasto += passo
    return False


def _tem_capa_vertical(vid: str, token: str) -> bool:
    r = requests.get("https://www.googleapis.com/youtube/v3/videos", params={"part": "snippet", "id": vid},
                     headers={"Authorization": f"Bearer {token}"}, timeout=30)
    it = (r.json().get("items") or [{}])[0] if r.status_code == 200 else {}
    return "shortsAspectRatio" in ((it.get("snippet") or {}).get("thumbnails") or {})


def publicar(cfg: dict) -> str | None:
    """Envia o vídeo de saida/ultimo.json. Devolve o id do vídeo no YouTube ou None."""
    if not ((cfg.get("entrega") or {}).get("youtube") or {}).get("ativo", True):
        return None
    if not configurado():
        nota("YouTube: sem YT_CLIENT_ID/YT_CLIENT_SECRET/YT_REFRESH_TOKEN; o vídeo ficou só no Release.")
        return None
    ultimo = ler_json(RAIZ / "saida" / "ultimo.json", {})
    video = Path(ultimo.get("video", ""))
    if not video.exists():
        raise RuntimeError("não achei o vídeo de saida/ultimo.json")
    if ultimo.get("alertas3d"):  # 04/12: vídeo com câmera atravessando objeto ou cena piscando não vai ao ar
        a = ultimo["alertas3d"]
        raise RuntimeError("CRIVO 3D barrou a publicação: " + "; ".join(f"{x['seg']}: {x['tipo'][4:]}" for x in a[:5]))
    meta = metadados(Path(ultimo.get("publicacao", "")), ultimo, cfg)
    tk = _token()
    log(f"YouTube: enviando para o canal {canal_do_token(tk) or '(nome não lido)'}")
    h = {"Authorization": f"Bearer {tk}"}
    r = requests.post("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
                      headers={**h, "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": "video/mp4",
                               "X-Upload-Content-Length": str(video.stat().st_size)}, data=json.dumps(meta), timeout=60)
    if r.status_code != 200:
        raise RuntimeError(f"YouTube recusou o envio (HTTP {r.status_code}): {r.text[:200]}")
    destino = r.headers["Location"]
    with open(video, "rb") as f:
        r = requests.put(destino, headers={**h, "Content-Type": "video/mp4"}, data=f, timeout=3600)
    if r.status_code not in (200, 201):
        raise RuntimeError(f"upload falhou (HTTP {r.status_code}): {r.text[:200]}")
    vid = r.json()["id"]
    curto = "_curto" in video.name or "-curto" in str(ultimo.get("tag", ""))
    thumb = escolher_thumb(ultimo.get("thumbs", []), curto=curto)
    if thumb:
        if not esperar_processamento(vid, tk):
            nota("YouTube: o processamento do vídeo passou de 10 min; capa enviada assim mesmo.")
        if aplicar_thumb(vid, thumb, tk) and curto:
            import time
            time.sleep(20)
            if not _tem_capa_vertical(vid, tk):  # ainda sem a versão vertical dos Shorts: reenvia uma vez
                time.sleep(40)
                aplicar_thumb(vid, thumb, tk)
    quando = meta["status"].get("publishAt")
    log(f"YouTube: enviado como {meta['status']['privacyStatus']}" + (f", fica público em {quando} (UTC)" if quando else "") + f" -> https://youtu.be/{vid}")
    # guarda o id no histórico (para o Analytics saber de qual vídeo é cada número)
    from .pipeline import HIST
    hist = ler_json(HIST, []) or []
    for e in reversed(hist):
        if e.get("slug") and e["slug"] in str(video):
            e["youtube"] = vid
            e["titulo"] = meta["snippet"]["title"]
            break
    escrever_json(HIST, hist)
    return vid


def atualizar_desempenho(dias: int = 28) -> int:
    """Lê do YouTube Analytics os números dos vídeos publicados e grava historico/desempenho.json."""
    if not configurado():
        return 0
    from .pipeline import HIST
    hist = [e for e in (ler_json(HIST, []) or []) if e.get("youtube")]
    if not hist:
        return 0
    tk = _token()
    fim = dt.date.today()
    ini = fim - dt.timedelta(days=max(dias, 3))
    dados = ler_json(DESEMPENHO, {}) or {}
    for i in range(0, len(hist), 40):
        lote = hist[i:i + 40]
        r = requests.get("https://youtubeanalytics.googleapis.com/v2/reports", headers={"Authorization": f"Bearer {tk}"}, params={
            "ids": "channel==MINE", "startDate": ini.isoformat(), "endDate": fim.isoformat(), "dimensions": "video",
            "metrics": "views,averageViewDuration,averageViewPercentage,likes,subscribersGained",
            "filters": "video==" + ",".join(e["youtube"] for e in lote)}, timeout=60)
        if r.status_code != 200:
            nota(f"YouTube Analytics: HTTP {r.status_code} ({r.text[:120]})")
            break
        cols = [c["name"] for c in r.json().get("columnHeaders", [])]
        for linha in r.json().get("rows", []) or []:
            d = dict(zip(cols, linha))
            e = next((x for x in lote if x["youtube"] == d["video"]), {})
            dados[d["video"]] = {**d, "tema": e.get("tema", ""), "titulo": e.get("titulo", ""), "data": e.get("data", ""),
                                 "gancho": e.get("gancho", ""), "atualizado": fim.isoformat()}
    escrever_json(DESEMPENHO, dados)
    log(f"YouTube Analytics: {len(dados)} vídeo(s) com números")
    return len(dados)


def licoes(n: int = 3) -> str:
    """O que funcionou e o que não funcionou no canal (retenção média), para o roteirista aprender."""
    dados = [d for d in (ler_json(DESEMPENHO, {}) or {}).values() if (d.get("views") or 0) >= 30]
    if len(dados) < 4:
        return ""
    dados.sort(key=lambda d: d.get("averageViewPercentage") or 0, reverse=True)
    fmt = lambda d: f'- "{d.get("titulo") or d.get("tema")}" (gancho: "{d.get("gancho", "")}"): retenção {d.get("averageViewPercentage", 0):.0f}%, {d.get("views")} views'
    return ("O QUE O PÚBLICO DO CANAL MOSTROU (YouTube Analytics, use como aprendizado; não copie temas):\n"
            "Mais retenção:\n" + "\n".join(fmt(d) for d in dados[:n]) +
            "\nMenos retenção:\n" + "\n".join(fmt(d) for d in dados[-n:]) +
            "\nRepita o que os de mais retenção têm em comum (gancho, ritmo, tipo de revelação) e evite o padrão dos de menos.")


REPO = "8saulo/video-diario-ia"


def salvar_secrets_github(valores: dict, repo: str = REPO, run=None) -> None:
    """Grava cada valor como Secret do repositório com o gh CLI. O valor vai pela entrada padrão (nunca na linha de
    comando, que fica no histórico/lista de processos) e nada é impresso além do nome do Secret."""
    import subprocess
    run = run or subprocess.run
    for nome, valor in valores.items():
        run(["gh", "secret", "set", nome, "--repo", repo], input=valor, text=True, check=True, capture_output=True)
        print(f"  Secret {nome} gravado no GitHub")


def salvar_no_pc(valores: dict, winreg_mod=None) -> None:
    """Grava cada valor como variável de ambiente da conta do Windows (HKCU\\Environment, o mesmo lugar do `setx`),
    sem passar pela linha de comando e sem imprimir. util.chave() lê de lá mesmo em terminais já abertos."""
    import os
    if winreg_mod is None:
        import winreg as winreg_mod
    with winreg_mod.OpenKey(winreg_mod.HKEY_CURRENT_USER, "Environment", 0, winreg_mod.KEY_SET_VALUE) as k:
        for nome, valor in valores.items():
            winreg_mod.SetValueEx(k, nome, 0, winreg_mod.REG_SZ, valor)
            os.environ[nome] = valor
            print(f"  {nome} gravado nas variáveis de ambiente do Windows")


def _cliente(cliente_json: str) -> dict:
    """client_id/client_secret: do client_secret.json ou digitados no terminal (o secret sem eco na tela)."""
    if cliente_json:
        c = json.loads(Path(cliente_json).read_text(encoding="utf-8"))
        return c.get("installed") or c.get("web") or c
    import getpass
    cid = input("Client ID (termina em .apps.googleusercontent.com): ").strip()
    sec = getpass.getpass("Client secret (não aparece enquanto digita): ").strip()
    if not cid.endswith(".apps.googleusercontent.com") or not sec:
        raise SystemExit("Client ID ou Client secret inválido.")
    return {"client_id": cid, "client_secret": sec}


def autorizar(cliente_json: str = "", destino: str = "github") -> None:
    """Fluxo OAuth local (loopback): abre o login do Google e grava YT_CLIENT_ID, YT_CLIENT_SECRET e YT_REFRESH_TOKEN
    direto nos Secrets do GitHub (gh CLI). Com salvar_github=False, mostra os valores só no SEU terminal."""
    import http.server
    import secrets
    import threading
    import urllib.parse
    import webbrowser
    c = _cliente(cliente_json)
    estado, porta, codigo = secrets.token_urlsafe(16), 8765 + 2, {}

    class H(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            if q.get("state", [""])[0] == estado:
                codigo["c"] = q.get("code", [""])[0]
            self.send_response(200); self.end_headers()
            self.wfile.write("Pronto! Pode fechar esta aba e voltar ao terminal.".encode("utf-8"))

        def log_message(self, *a):
            pass
    srv = http.server.HTTPServer(("127.0.0.1", porta), H)
    threading.Thread(target=srv.handle_request, daemon=True).start()
    redir = f"http://127.0.0.1:{porta}"
    url = "https://accounts.google.com/o/oauth2/v2/auth?" + urllib.parse.urlencode({
        "client_id": c["client_id"], "redirect_uri": redir, "response_type": "code", "scope": " ".join(ESCOPOS),
        "access_type": "offline", "prompt": "consent", "state": estado})
    print("Abrindo o login do Google no navegador...")
    webbrowser.open(url)
    srv.timeout = 300
    while "c" not in codigo:
        srv.handle_request()
    r = requests.post(TOKEN_URL, data={"code": codigo["c"], "client_id": c["client_id"], "client_secret": c["client_secret"],
                                       "redirect_uri": redir, "grant_type": "authorization_code"}, timeout=30)
    r.raise_for_status()
    rt = r.json().get("refresh_token")
    if not rt:
        raise SystemExit("O Google não devolveu o refresh token; tente de novo (o login precisa mostrar a tela de permissões).")
    canal = canal_do_token(r.json().get("access_token", ""))
    print(f"Canal autorizado: {canal or '(não consegui ler o nome)'} — é para ele que os vídeos vão.")
    valores = {"YT_CLIENT_ID": c["client_id"], "YT_CLIENT_SECRET": c["client_secret"], "YT_REFRESH_TOKEN": rt}
    ok = bool(destino)
    if destino in ("pc", "ambos"):
        try:
            salvar_no_pc(valores)
        except Exception as e:
            ok = False
            print(f"\nNão consegui gravar no Windows ({type(e).__name__}).")
    if destino in ("github", "ambos"):
        try:
            salvar_secrets_github(valores)
        except Exception as e:
            ok = False
            print(f"\nNão consegui gravar no GitHub com o gh ({type(e).__name__}).")
    if ok:
        print("Pronto! " + {"github": "A próxima execução no GitHub já publica no YouTube.",
                            "pc": "O PC já pode publicar (python -m videobot publicar-youtube).",
                            "ambos": "GitHub e PC já podem publicar no YouTube."}[destino])
        return
    print("\nSalve estes 3 valores como Secrets do repositório no GitHub (Settings > Secrets and variables > Actions):")
    print("  YT_CLIENT_ID     =", c["client_id"])
    print("  YT_CLIENT_SECRET = (o client_secret do arquivo JSON)")
    print("  YT_REFRESH_TOKEN =", rt)
    print("Depois apague este terminal/histórico. Não compartilhe o refresh token com ninguém.")
