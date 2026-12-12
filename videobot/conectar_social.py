"""11/12: conecta as contas uma vez, no PC, e grava os tokens nos Secrets do GitHub e no setx (nunca na tela).

  python -m videobot.conectar_social tiktok      pede a chave e o segredo do app (copiados para a área de transferência), abre o
                                                 login do TikTok no navegador e recebe o retorno em localhost:8765
  python -m videobot.conectar_social instagram   lê o token copiado do painel da Meta
"""
from __future__ import annotations

import hashlib
import http.server
import os
import secrets
import sys
import webbrowser
from urllib.parse import parse_qs, urlencode, urlparse

from . import instagram, tiktok
from .postar_social import salvar_segredo

PORTA = 8765
RETORNO = f"http://localhost:{PORTA}/callback/"


def pkce() -> tuple[str, str]:
    """TikTok (desktop): code_challenge é o SHA-256 do verificador em hexadecimal."""
    v = secrets.token_urlsafe(48)[:64]
    return v, hashlib.sha256(v.encode()).hexdigest()


def url_autorizar(client_key: str, estado: str, desafio: str) -> str:
    return tiktok.AUTORIZAR + "?" + urlencode({
        "client_key": client_key, "scope": tiktok.ESCOPOS, "response_type": "code", "redirect_uri": RETORNO,
        "state": estado, "code_challenge": desafio, "code_challenge_method": "S256"})


def sem_repeticao(v: str) -> str:
    """Colar duas vezes (nada aparece na tela, então é fácil) gera o valor repetido: fica uma cópia só."""
    v = "".join(v.split())
    n = len(v)
    for k in (2, 3):
        if n % k == 0 and v[: n // k] * k == v:
            return v[: n // k]
    return v


def area_de_transferencia(limpar: bool = True) -> str:
    """Lê (e depois limpa) a área de transferência do Windows. O prompt escondido do Python no console do Windows
    não aceita Ctrl+V (chega 1 caractere), então o valor vem daqui, sem passar pela tela."""
    import subprocess
    ps = ["powershell", "-NoProfile", "-Command"]
    v = subprocess.run(ps + ["Get-Clipboard -Raw"], capture_output=True, text=True).stdout or ""
    if limpar:
        subprocess.run(ps + ["Set-Clipboard -Value ' '"], capture_output=True)
    return v


def _pedir(nome: str, ler=area_de_transferencia, entrada=input) -> str:
    v = os.environ.get(nome, "")
    if not v:
        entrada(f"Copie {nome} (botão Copiar ou Ctrl+C), volte aqui e tecle só Enter: ")
        v = ler()
    v = sem_repeticao(v)
    if not v:
        sys.exit(f"{nome} vazio")
    print(f"{nome}: recebido ({len(v)} caracteres).")
    return v


def _esperar_codigo(estado: str) -> str:
    achado: dict = {}

    class H(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            u = urlparse(self.path)
            q = parse_qs(u.query)
            ok = q.get("state", [""])[0] == estado and "code" in q
            if ok:
                achado["code"] = q["code"][0]
            elif "error" in q:
                achado["erro"] = f"{q['error'][0]}: {q.get('error_description', [''])[0]}"
            elif "code" in q:
                print("Retorno de um login antigo (state diferente); use o link desta janela.")
            else:  # favicon, pré-carregamento etc.: não é o retorno do login
                self.send_response(404)
                self.end_headers()
                return
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.end_headers()
            self.wfile.write(("<h2>Pronto, pode fechar esta aba.</h2>" if ok else
                              "<h2>Não deu certo; veja o terminal.</h2>").encode())

        def log_message(self, *a):  # sem o código na tela
            pass

    srv = http.server.HTTPServer(("127.0.0.1", PORTA), H)
    srv.timeout = 5
    fim = __import__("time").time() + 600
    while "code" not in achado and "erro" not in achado and __import__("time").time() < fim:
        srv.handle_request()
    srv.server_close()
    if "code" not in achado:
        sys.exit(f"TikTok: {achado.get('erro', 'tempo esgotado')}")
    return achado["code"]


def conectar_tiktok() -> None:
    ck, cs = _pedir("TIKTOK_CLIENT_KEY"), _pedir("TIKTOK_CLIENT_SECRET")
    verif, desafio = pkce()
    estado = secrets.token_urlsafe(16)
    url = url_autorizar(ck, estado, desafio)
    print("Abrindo o login do TikTok no navegador: entre com a conta do canal e autorize.")
    print("Se abrir no navegador errado, copie este link para o Chrome:")
    print(url)
    print()
    webbrowser.open(url)
    code = _esperar_codigo(estado)
    tok = tiktok.token(ck, cs, grant_type="authorization_code", code=code, redirect_uri=RETORNO,
                       code_verifier=verif)
    info = tiktok.criador(tok["access_token"])
    for nome, valor in (("TIKTOK_CLIENT_KEY", ck), ("TIKTOK_CLIENT_SECRET", cs),
                        ("TIKTOK_REFRESH_TOKEN", tok["refresh_token"])):
        print(f"{nome}: {'gravado' if salvar_segredo(nome, valor, setx=True) else 'FALHOU no GitHub'}")
    print(f"TikTok conectado: @{info.get('creator_username')} (privacidades: {info.get('privacy_level_options')}).")


def conectar_instagram() -> None:
    tok = _pedir("IG_ACCESS_TOKEN")
    ig_id = os.environ.get("IG_USER_ID") or (input("Id da conta do Instagram (aparece no painel da Meta): ").strip()
                                             if instagram.eh_facebook(tok) else "")
    c = instagram.conta(tok, ig_id)
    if c.get("account_type") not in ("BUSINESS", "MEDIA_CREATOR"):
        sys.exit(f"@{c.get('username')} não é conta profissional ({c.get('account_type')})")
    for nome, valor in (("IG_ACCESS_TOKEN", tok), ("IG_USER_ID", str(c["user_id"]))):
        print(f"{nome}: {'gravado' if salvar_segredo(nome, valor, setx=True) else 'FALHOU no GitHub'}")
    print(f"Instagram conectado: @{c.get('username')}.")


if __name__ == "__main__":
    try:
        {"tiktok": conectar_tiktok, "instagram": conectar_instagram}.get(
            (sys.argv[1:] or [""])[0], lambda: sys.exit(__doc__))()
    except (instagram.ErroInstagram, tiktok.ErroTikTok) as e:
        sys.exit(f"Erro: {instagram.sem_token(str(e))}")
