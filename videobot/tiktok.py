"""11/12: envia o episódio ao TikTok (Content Posting API, open.tiktokapis.com) pelo app AutoCut.

Dois modos:
- "inbox" (padrão enquanto o app não passa pela auditoria do TikTok): o vídeo chega na caixa de entrada do app do
  TikTok, e você toca em publicar (a legenda vai junto na notificação do GitHub para colar). App sem auditoria só
  publica direto em conta privada, então o modo direto fica para depois da auditoria.
- "direto": publica no perfil com a privacidade escolhida (PUBLIC_TO_EVERYONE depois da auditoria).
O vídeo vai por FILE_UPLOAD em partes (5 a 64 MB cada; a última leva o resto). O token de acesso dura 24 h e é
renovado a cada execução com o refresh token. Tokens nunca vão para log.
"""
from __future__ import annotations

import time
from pathlib import Path

import requests

API = "https://open.tiktokapis.com"
AUTORIZAR = "https://www.tiktok.com/v2/auth/authorize/"
ESCOPOS = "user.info.basic,video.upload,video.publish"
MB = 1024 * 1024
PARTE = 10 * MB
SEM_AUDITORIA = "unaudited_client_can_only_post_to_private_accounts"


class ErroTikTok(RuntimeError):
    pass


def partes(tamanho: int, parte: int = PARTE) -> tuple[int, int]:
    """(tamanho da parte, quantidade). Até 10 MB vai inteiro; acima, floor(tamanho/parte) partes."""
    if tamanho <= 0:
        raise ErroTikTok("vídeo vazio")
    if tamanho <= parte:
        return tamanho, 1
    return parte, tamanho // parte


def faixas(tamanho: int, parte: int, qtd: int) -> list[tuple[int, int]]:
    return [(i * parte, tamanho - 1 if i == qtd - 1 else (i + 1) * parte - 1) for i in range(qtd)]


def _checar(resp) -> dict:
    try:
        corpo = resp.json()
    except ValueError:
        corpo = {}
    err = corpo.get("error") if isinstance(corpo, dict) else None
    cod = (err or {}).get("code", "ok") if isinstance(err, dict) else (err or "ok")
    if resp.status_code >= 400 or cod != "ok":
        msg = (err or {}).get("message", "") if isinstance(err, dict) else corpo.get("error_description", "")
        if cod == SEM_AUDITORIA:
            msg = "app sem auditoria do TikTok só publica direto em conta privada; use o modo inbox"
        raise ErroTikTok(f"HTTP {resp.status_code}: {cod} {msg}".strip())
    return corpo


def token(client_key: str, client_secret: str, **form) -> dict:
    """grant_type=authorization_code (code, redirect_uri, code_verifier) ou refresh_token (refresh_token)."""
    r = requests.post(f"{API}/v2/oauth/token/", data={"client_key": client_key, "client_secret": client_secret, **form},
                      headers={"Content-Type": "application/x-www-form-urlencoded"}, timeout=60)
    corpo = _checar(r)
    if not corpo.get("access_token"):
        raise ErroTikTok(f"sem access_token: {corpo.get('error', '')} {corpo.get('error_description', '')}")
    return corpo


def renovar(client_key: str, client_secret: str, refresh_token: str) -> dict:
    return token(client_key, client_secret, grant_type="refresh_token", refresh_token=refresh_token)


def _post(tok: str, caminho: str, corpo: dict, http=requests) -> dict:
    r = http.post(f"{API}{caminho}", json=corpo, timeout=120,
                  headers={"Authorization": f"Bearer {tok}", "Content-Type": "application/json; charset=UTF-8"})
    return _checar(r).get("data") or {}


def criador(tok: str, http=requests) -> dict:
    return _post(tok, "/v2/post/publish/creator_info/query/", {}, http)


def enviar(tok: str, video: Path, legenda: str, modo: str = "inbox", privacidade: str = "SELF_ONLY",
           http=requests, espera=time.sleep, tentativas: int = 90, intervalo: float = 10) -> dict:
    """Envia o arquivo e espera o TikTok terminar. Devolve {'publish_id', 'status', 'post_id'?}."""
    video = Path(video)
    tam = video.stat().st_size
    parte, qtd = partes(tam)
    fonte = {"source": "FILE_UPLOAD", "video_size": tam, "chunk_size": parte, "total_chunk_count": qtd}
    if modo == "inbox":
        d = _post(tok, "/v2/post/publish/inbox/video/init/", {"source_info": fonte}, http)
    else:
        info = criador(tok, http)
        if privacidade not in (info.get("privacy_level_options") or []):
            raise ErroTikTok(f"privacidade {privacidade} indisponível: {info.get('privacy_level_options')}")
        post = {"title": legenda[:2200], "privacy_level": privacidade,
                "disable_comment": bool(info.get("comment_disabled")), "disable_duet": bool(info.get("duet_disabled")),
                "disable_stitch": bool(info.get("stitch_disabled")), "is_aigc": True}
        d = _post(tok, "/v2/post/publish/video/init/", {"post_info": post, "source_info": fonte}, http)
    pid, url = d.get("publish_id"), d.get("upload_url")
    if not pid or not url:
        raise ErroTikTok("init sem publish_id/upload_url")
    with video.open("rb") as fh:
        for ini, fim in faixas(tam, parte, qtd):
            fh.seek(ini)
            r = http.put(url, data=fh.read(fim - ini + 1), timeout=600, headers={
                "Content-Type": "video/mp4", "Content-Length": str(fim - ini + 1),
                "Content-Range": f"bytes {ini}-{fim}/{tam}"})
            if r.status_code not in (200, 201, 206):
                raise ErroTikTok(f"envio da parte {ini}-{fim} recusado (HTTP {r.status_code})")
    feito = {"SEND_TO_USER_INBOX", "PUBLISH_COMPLETE"}
    for _ in range(tentativas):
        st = _post(tok, "/v2/post/publish/status/fetch/", {"publish_id": pid}, http)
        s = st.get("status", "")
        if s in feito:
            ids = st.get("publicaly_available_post_id") or []
            return {"publish_id": pid, "status": s, "post_id": str(ids[0]) if ids else ""}
        if s == "FAILED":
            raise ErroTikTok(f"o TikTok recusou o vídeo: {st.get('fail_reason', '')}")
        espera(intervalo)
    raise ErroTikTok("o TikTok demorou demais para processar o vídeo")
