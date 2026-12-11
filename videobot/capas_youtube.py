"""11/12: aplica a capa do Release nos vídeos do canal que subiram sem ela.

O YouTube só aceita capa personalizada com os "Recursos intermediários" ATIVADOS no canal (verificação por telefone);
até lá o envio da capa dá 403 e os vídeos ficam com um quadro automático. Esta rotina roda todo dia na fila
(fila-serie.yml): para cada vídeo do histórico (slug → id do YouTube) cujo Release ainda não tem capa_youtube.txt,
baixa a capa (vertical nos curtos, horizontal nos longos), envia e marca o Release. No primeiro 403 para: o canal
ainda não liberou a capa e as outras dariam o mesmo erro.
Uso: python -m videobot.capas_youtube
"""
from __future__ import annotations

import json
import subprocess
import sys
import tempfile
from pathlib import Path

from .fila import RAIZ

HIST = RAIZ / "historico" / "temas.json"
MARCA = "capa_youtube.txt"


def videos_do_historico(hist: list) -> list[tuple[str, str]]:
    """(slug, id do YouTube) de cada envio, sem repetir id."""
    vistos, out = set(), []
    for e in hist:
        vid, slug = e.get("youtube"), e.get("slug")
        if vid and slug and vid not in vistos:
            vistos.add(vid)
            out.append((slug, vid))
    return out


def tag_do_slug(slug: str, tags: list[str]) -> str | None:
    """Release do vídeo: tag video-AAAA-MM-DD-<slug>-curto|longo (o mais recente, se houver dois)."""
    c = sorted(t for t in tags if t.startswith("video-") and (t.endswith(f"-{slug}-curto") or t.endswith(f"-{slug}-longo")))
    return c[-1] if c else None


def _gh(args: list[str], **k):
    return subprocess.run(["gh", *args], cwd=RAIZ, capture_output=True, text=True, **k)


def pendentes(hist: list, tags: list[str], assets) -> list[tuple[str, str]]:
    """(id do YouTube, tag) dos vídeos cujo Release existe e ainda não tem a capa aplicada."""
    out = []
    for slug, vid in videos_do_historico(hist):
        tag = tag_do_slug(slug, tags)
        if not tag:
            continue
        nomes = assets(tag) or []
        if MARCA in nomes and vid in (assets(tag, MARCA) or ""):
            continue
        out.append((vid, tag))
    return out


def aplicar(itens, baixar, enviar, marcar) -> tuple[int, bool]:
    """Devolve (capas aplicadas, bloqueado pelo canal)."""
    from .youtube import escolher_thumb
    feitos = 0
    for vid, tag in itens:
        with tempfile.TemporaryDirectory() as tmp:
            fs = baixar(tag, Path(tmp))
            thumb = escolher_thumb([str(f) for f in fs], curto=tag.endswith("-curto"))
            if not thumb:
                continue
            ok = enviar(vid, thumb)
            if ok == "403":
                return feitos, True
            if ok:
                marcar(tag, vid)
                feitos += 1
    return feitos, False


def main() -> int:
    from . import youtube
    if not youtube.configurado():
        print("capas: sem credenciais do YouTube")
        return 0
    hist = json.loads(HIST.read_text(encoding="utf-8"))
    tags = json.loads(_gh(["release", "list", "--limit", "300", "--json", "tagName", "-q", "[.[].tagName]"]).stdout or "[]")
    cache: dict = {}

    def assets(tag, arquivo=None):
        if arquivo:
            r = _gh(["release", "download", tag, "-p", arquivo, "-O", "-"])
            return r.stdout if r.returncode == 0 else ""
        if tag not in cache:
            r = _gh(["release", "view", tag, "--json", "assets", "-q", "[.assets[].name]"])
            cache[tag] = json.loads(r.stdout) if r.returncode == 0 and r.stdout.strip() else None
        return cache[tag]

    def baixar(tag, d):
        _gh(["release", "download", tag, "-D", str(d), "-p", "capa_*.jpg", "-p", "thumb_*.jpg"])
        return sorted(d.glob("*.jpg"))

    tk = youtube._token()

    def enviar(vid, thumb):
        import requests
        r = requests.post(f"https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId={vid}",
                          headers={"Authorization": f"Bearer {tk}", "Content-Type": "image/jpeg"},
                          data=thumb.read_bytes(), timeout=120)
        if r.status_code == 403 and "permissions to upload and set custom video thumbnails" in r.text:
            return "403"
        if r.status_code != 200:
            print(f"capas: {vid} recusada (HTTP {r.status_code}): {r.text[:160]}")
            return False
        print(f"capas: {vid} ok ({thumb.name})")
        return True

    def marcar(tag, vid):
        atual = assets(tag, MARCA) or ""
        with tempfile.TemporaryDirectory() as tmp:
            f = Path(tmp) / MARCA
            f.write_text(atual + vid + "\n", encoding="utf-8")
            _gh(["release", "upload", tag, str(f), "--clobber"])

    feitos, bloqueado = aplicar(pendentes(hist, tags, assets), baixar, enviar, marcar)
    print(f"capas: {feitos} aplicada(s)")
    if bloqueado:
        print("::warning::YouTube recusou a capa (403): ative os recursos intermediários do canal no Studio "
              "(Configurações → Canal → Qualificação para recursos → Verificar número de telefone).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
