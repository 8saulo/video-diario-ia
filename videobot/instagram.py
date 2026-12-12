"""11/12: publica o episódio como Reel no Instagram (API do Instagram com login do Instagram, graph.instagram.com).

Fluxo: cria o contêiner (media_type=REELS, video_url público), espera o Instagram processar (status_code FINISHED) e
publica (media_publish). O vídeo vem do Release do repositório público: a URL de download redireciona para o
armazenamento do GitHub, e o Instagram recebe a URL final. A API não agenda Reels: quem chama publica na hora certa.
O token de longa duração vale 60 dias; renovar() devolve um novo (só funciona com o token tendo mais de 24 h).
Token e id nunca vão para log: as mensagens de erro mostram só o código e a mensagem da API.
"""
from __future__ import annotations

import time

import requests

API = "https://graph.instagram.com"
API_FB = "https://graph.facebook.com"  # token do login unificado (EAA…, usuário do sistema, não expira)
VERSAO = "v27.0"


class ErroInstagram(RuntimeError):
    pass


def sem_token(texto: str) -> str:
    """A Meta às vezes devolve o token na mensagem de erro ("Malformed access token EAA…"): nunca mostrar."""
    import re
    return re.sub(r"(?<![A-Za-z0-9])(EAA|IGAA)[A-Za-z0-9_\-]{20,}", "[token]", texto)


def eh_facebook(token: str) -> bool:
    return token.startswith("EAA")


def _url(caminho: str, token: str = "") -> str:
    return f"{API_FB if eh_facebook(token) else API}/{VERSAO}/{caminho.lstrip('/')}"


def _json(resp) -> dict:
    try:
        corpo = resp.json()
    except ValueError:
        corpo = {}
    if resp.status_code >= 400 or "error" in corpo:
        e = corpo.get("error") or {}
        raise ErroInstagram(sem_token(f"HTTP {resp.status_code}: {e.get('code', '')} {e.get('message', '')}".strip()))
    return corpo


def url_final(url: str, http=requests) -> str:
    """Segue os redirecionamentos do GitHub (releases/download → armazenamento) sem baixar o vídeo."""
    r = http.head(url, allow_redirects=True, timeout=60)
    if r.status_code >= 400:
        raise ErroInstagram(f"vídeo inacessível ({r.status_code})")
    return r.url


def conta(token: str, ig_id: str = "", http=requests) -> dict:
    """{'user_id', 'username', 'account_type'}. Token do Facebook (EAA…) precisa do id da conta do Instagram."""
    if eh_facebook(token):
        if not ig_id:
            raise ErroInstagram("token do login unificado: informe IG_USER_ID")
        d = _json(http.get(_url(ig_id, token), params={"fields": "id,username", "access_token": token}, timeout=60))
        return {"user_id": d["id"], "username": d.get("username"), "account_type": "BUSINESS"}
    return _json(http.get(_url("me", token), params={"fields": "user_id,username,account_type",
                                                     "access_token": token}, timeout=60))


def renovar(token: str, http=requests) -> dict:
    """{'access_token': novo, 'expires_in': segundos}. Token de usuário do sistema (EAA…) não expira: volta o mesmo."""
    if eh_facebook(token):
        return {"access_token": token}
    return _json(http.get(f"{API}/refresh_access_token",
                          params={"grant_type": "ig_refresh_token", "access_token": token}, timeout=60))


def publicar_reel(token: str, ig_id: str, video_url: str, legenda: str, capa_url: str | None = None,
                  http=requests, espera=time.sleep, tentativas: int = 60, intervalo: float = 10) -> str:
    """Devolve o id da mídia publicada."""
    dados = {"media_type": "REELS", "video_url": video_url, "caption": legenda, "share_to_feed": "true",
             "access_token": token}
    if capa_url:
        dados["cover_url"] = capa_url
    cont = _json(http.post(_url(f"{ig_id}/media", token), data=dados, timeout=120))["id"]
    for _ in range(tentativas):
        st = _json(http.get(_url(cont, token), params={"fields": "status_code,status", "access_token": token}, timeout=60))
        if st.get("status_code") == "FINISHED":
            break
        if st.get("status_code") in ("ERROR", "EXPIRED"):
            raise ErroInstagram(f"o Instagram não processou o vídeo: {st.get('status', st.get('status_code'))}")
        espera(intervalo)
    else:
        raise ErroInstagram("o Instagram demorou demais para processar o vídeo")
    return _json(http.post(_url(f"{ig_id}/media_publish", token), data={"creation_id": cont, "access_token": token},
                           timeout=120))["id"]


def link(token: str, media_id: str, http=requests) -> str:
    return _json(http.get(_url(media_id, token), params={"fields": "permalink", "access_token": token}, timeout=60)).get(
        "permalink", "")
