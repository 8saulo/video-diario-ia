"""11/12: posta o episódio do dia da fila no Instagram (Reel) e no TikTok às 11h (serie.fila.hora_social) (.github/workflows/postar-social.yml).

O episódio do dia sai da agenda da fila (config.yml → serie.fila). O vídeo e a capa vêm do Release do episódio; a
legenda é a mesma do legenda_instagram.txt ("Redes na Prática #NN | " + no máximo 4 hashtags). Depois de postar, o
Release ganha instagram.txt / tiktok.txt: rodar de novo não posta duas vezes. Uma plataforma falhar não impede a outra.

Segredos (Secrets do GitHub / setx no PC): IG_ACCESS_TOKEN, IG_USER_ID, TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET,
TIKTOK_REFRESH_TOKEN; TIKTOK_MODO (inbox|direto) e TIKTOK_PRIVACIDADE são opcionais. GH_SECRETS_TOKEN (opcional)
deixa o GitHub gravar o refresh token novo quando o TikTok troca; sem ele, o PC renova (renovar_tokens, rotina diária).
Uso: python -m videobot.postar_social            (POSTAR_DATA=AAAA-MM-DD e POSTAR_AGORA=1 para testes)
     python -m videobot.postar_social --renovar  (PC: renova os tokens e grava nos Secrets e no setx)
"""
from __future__ import annotations

import datetime as dt
import json
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from . import instagram, tiktok
from .baixar_fila import legenda
from .fila import BRT, RAIZ, agenda

REPO = os.environ.get("GITHUB_REPOSITORY", "8saulo/video-diario-ia")
SEGREDOS = {"instagram": ("IG_ACCESS_TOKEN", "IG_USER_ID"),
            "tiktok": ("TIKTOK_CLIENT_KEY", "TIKTOK_CLIENT_SECRET", "TIKTOK_REFRESH_TOKEN")}


def item_do_dia(cfg: dict, hoje: dt.date) -> dict | None:
    """Episódio da fila do dia; a hora é serie.fila.hora_social (Instagram/TikTok), não a do YouTube."""
    hora = str(((cfg.get("serie") or {}).get("fila") or {}).get("hora_social") or "")
    for it in agenda(cfg):
        if it["data"] == hoje.isoformat():
            return {**it, "hora": hora} if hora else it
    return None


ESPERA_MAX = 170 * 60  # o job do GitHub tem 180 min


def segundos_ate(it: dict, agora: dt.datetime) -> float:
    h, m = (it["hora"].split(":") + ["0"])[:2]
    alvo = dt.datetime.fromisoformat(it["data"]).replace(hour=int(h), minute=int(m), tzinfo=BRT)
    return max(0.0, (alvo - agora).total_seconds())


def _gh(*args, entrada: str | None = None, env: dict | None = None) -> subprocess.CompletedProcess:
    return subprocess.run(["gh", *args], cwd=RAIZ, capture_output=True, text=True, input=entrada,
                          env={**os.environ, **(env or {})})


def anexos(tag: str) -> list[str] | None:
    r = _gh("release", "view", tag, "--json", "assets", "-q", "[.assets[].name]")
    return json.loads(r.stdout or "[]") if r.returncode == 0 else None


def salvar_segredo(nome: str, valor: str, setx: bool = False) -> bool:
    """Grava no Secret do GitHub (valor pela entrada padrão, nunca na linha de comando) e, no PC, no setx."""
    env = {"GH_TOKEN": os.environ["GH_SECRETS_TOKEN"]} if os.environ.get("GH_SECRETS_TOKEN") else None
    ok = _gh("secret", "set", nome, "--repo", REPO, entrada=valor, env=env).returncode == 0
    if setx and sys.platform == "win32":
        subprocess.run(["setx", nome, valor], capture_output=True)
    return ok


def guardar_refresh_tiktok(valor: str) -> None:
    """O refresh token antigo deixa de valer: grava o novo já (setx no PC; o Secret é só cópia de reserva)."""
    os.environ["TIKTOK_REFRESH_TOKEN"] = valor
    if sys.platform == "win32":
        subprocess.run(["setx", "TIKTOK_REFRESH_TOKEN", valor], capture_output=True)
    else:
        print("::warning::o TikTok trocou o refresh token fora do PC e o novo não foi guardado; rode o TikTok só no PC.")
    salvar_segredo("TIKTOK_REFRESH_TOKEN", valor)


def postar(cfg: dict, hoje: dt.date, esperar: bool = True, dormir=time.sleep) -> list[str]:
    """Devolve a lista de erros (vazia = tudo certo ou nada a fazer)."""
    it = item_do_dia(cfg, hoje)
    if not it:
        print(f"{hoje}: nenhum episódio da fila hoje.")
        return []
    nomes = anexos(it["tag"])
    if nomes is None:
        return [f"#{it['ep']}: o Release {it['tag']} não existe (episódio não renderizado)"]
    mp4 = next((n for n in nomes if n.endswith(".mp4") and "previa" not in n), None)
    capa = next((n for n in sorted(nomes) if n.startswith("capa_") and n.endswith(".jpg")), None)
    if not mp4:
        return [f"#{it['ep']}: o Release não tem o vídeo"]
    # 13/12: o TikTok troca o refresh token a cada uso e invalida o anterior; o GitHub não consegue regravar o Secret,
    # então o TikTok roda só no PC (disparar_postagem.ps1, token no setx) e o workflow só faz o Instagram.
    quais = [p.strip() for p in os.environ.get("POSTAR_PLATAFORMAS", "instagram,tiktok").split(",") if p.strip()]
    faltam = [p for p in ("instagram", "tiktok") if p in quais and f"{p}.txt" not in nomes]
    for p in list(faltam):
        if not all(os.environ.get(n) for n in SEGREDOS[p]):
            print(f"::warning::{p}: sem os Secrets {', '.join(SEGREDOS[p])}; não posta.")
            faltam.remove(p)
    if not faltam:
        print(f"#{it['ep']}: nada a postar.")
        return []
    roteiro = json.loads((RAIZ / "roteiros" / f"redes_ep{it['ep']:02d}.json").read_text(encoding="utf-8"))
    texto = legenda(roteiro).strip()
    if esperar:
        s = segundos_ate(it, dt.datetime.now(BRT))
        if s > ESPERA_MAX:
            # 13/12: o cron das 10:10 rodou às 02:11 e o job estourou o limite de 3 h esperando; quem dispara no
            # horário é a tarefa do PC (disparar_postagem.ps1, 10:30). Cedo demais: não posta e sai sem erro.
            print(f"#{it['ep']}: faltam {s / 3600:.1f} h para {it['hora']}; cedo demais, fica para o disparo do PC.")
            return []
        print(f"#{it['ep']}: esperando {s / 60:.0f} min até {it['hora']}.")
        dormir(s)
    erros = []
    base = f"https://github.com/{REPO}/releases/download/{it['tag']}"
    with tempfile.TemporaryDirectory() as tmp:
        if "instagram" in faltam:
            try:
                tok, ig = os.environ["IG_ACCESS_TOKEN"], os.environ["IG_USER_ID"]
                mid = instagram.publicar_reel(tok, ig, instagram.url_final(f"{base}/{mp4}"), texto,
                                              instagram.url_final(f"{base}/{capa}") if capa else None)
                _marcar(it["tag"], tmp, "instagram.txt", instagram.link(tok, mid) or mid)
                print(f"#{it['ep']}: Reel publicado no Instagram.")
            except (KeyError, instagram.ErroInstagram) as e:
                erros.append(f"Instagram: {'segredo ausente ' + str(e) if isinstance(e, KeyError) else e}")
        if "tiktok" in faltam:
            try:
                ck, cs = os.environ["TIKTOK_CLIENT_KEY"], os.environ["TIKTOK_CLIENT_SECRET"]
                rt = os.environ["TIKTOK_REFRESH_TOKEN"]
                novo = tiktok.renovar(ck, cs, rt)
                if novo.get("refresh_token") and novo["refresh_token"] != rt:
                    guardar_refresh_tiktok(novo["refresh_token"])
                r = _gh("release", "download", it["tag"], "-D", tmp, "-p", mp4)
                if r.returncode != 0:
                    raise tiktok.ErroTikTok("não baixou o vídeo do Release")
                modo = os.environ.get("TIKTOK_MODO", "inbox")
                res = tiktok.enviar(novo["access_token"], Path(tmp) / mp4, texto, modo=modo,
                                    privacidade=os.environ.get("TIKTOK_PRIVACIDADE", "PUBLIC_TO_EVERYONE"))
                _marcar(it["tag"], tmp, "tiktok.txt", f"{res['status']} {res['publish_id']} {res['post_id']}".strip())
                print(f"#{it['ep']}: TikTok {res['status']}.")
                if res["status"] == "SEND_TO_USER_INBOX":
                    _resumo(f"### TikTok #{it['ep']}: o vídeo está na caixa de entrada do app\n"
                            f"Abra a notificação no TikTok, cole a legenda e publique:\n\n```\n{texto}\n```\n")
            except (KeyError, tiktok.ErroTikTok) as e:
                erros.append(f"TikTok: {'segredo ausente ' + str(e) if isinstance(e, KeyError) else e}")
    return erros


def _marcar(tag: str, tmp: str, nome: str, conteudo: str) -> None:
    p = Path(tmp) / nome
    p.write_text(conteudo + "\n", encoding="utf-8")
    _gh("release", "upload", tag, str(p), "--clobber")


def _resumo(md: str) -> None:
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as f:
            f.write(md)


def renovar_tokens() -> list[str]:
    """PC (rodar_diario.ps1): renova o token do Instagram e grava no Secret e no setx. Nada de token no log."""
    erros = []
    if os.environ.get("IG_ACCESS_TOKEN"):
        try:
            novo = instagram.renovar(os.environ["IG_ACCESS_TOKEN"])["access_token"]
            if novo != os.environ["IG_ACCESS_TOKEN"] and not salvar_segredo("IG_ACCESS_TOKEN", novo, setx=True):
                erros.append("Instagram: não gravou o Secret")
        except instagram.ErroInstagram as e:
            erros.append(f"Instagram: {e}")
    # 13/12: o TikTok não é renovado aqui: cada renovação troca o refresh token (vale 1 ano) e renovar em dois lugares
    # invalidou o token; ele só é usado (e trocado) na postagem do PC.
    return erros


def main() -> int:
    import yaml
    if "--renovar" in sys.argv:
        erros = renovar_tokens()
    else:
        cfg = yaml.safe_load((RAIZ / "config.yml").read_text(encoding="utf-8"))
        hoje = dt.date.fromisoformat(os.environ["POSTAR_DATA"]) if os.environ.get("POSTAR_DATA") else \
            dt.datetime.now(BRT).date()
        erros = postar(cfg, hoje, esperar=os.environ.get("POSTAR_AGORA") != "1")
    for e in erros:
        print(f"::error::{e}")
    return 1 if erros else 0


if __name__ == "__main__":
    sys.exit(main())
