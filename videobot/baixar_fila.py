"""10/12: baixa no PC os episódios prontos da fila (Releases do GitHub) para postar no Instagram/TikTok.

Cada episódio vai para "Vídeos/Redes na Prática/#NN - título/": o vídeo, a capa vertical e legenda_instagram.txt
(a legenda do roteiro, que já começa com "Redes na Prática #NN | ", e no máximo 4 hashtags). O que já está na pasta
não é baixado de novo. Uso: python -m videobot.baixar_fila   (o rodar_diario.ps1 chama todo dia)
"""
from __future__ import annotations

import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from .fila import RAIZ, agenda

DESTINO = Path.home() / "Videos" / "Redes na Prática"
MAX_HASHTAGS = 4


def nome_pasta(n: int, titulo: str) -> str:
    """'#21 - PPPoE - o login do cliente' (sem caracteres que o Windows não aceita em pasta)."""
    t = re.sub(r"\s*:\s*", " - ", titulo)
    t = re.sub(r'[<>:"/\\|?*]', "", t).strip(" .")
    return f"#{n:02d} - {t}"


def legenda(roteiro: dict) -> str:
    """14/12: a legenda completa (publicacao.instagram.legenda: gancho, pontos técnicos, ⚠️ dica de campo, pergunta e
    CTA, como até o #13) vale para Instagram e TikTok; a linha curta de publicacao.tiktok só fica de reserva."""
    pub = roteiro.get("publicacao") or {}
    tk = pub.get("tiktok") or {}
    n = roteiro["serie"]["n"]
    txt = str((pub.get("instagram") or {}).get("legenda") or tk.get("legenda") or "").strip()
    pref = f"Redes na Prática #{n:02d} | "
    if not txt.startswith(pref):
        txt = pref + txt
    tags = [h if h.startswith("#") else "#" + h for h in (tk.get("hashtags") or [])][:MAX_HASHTAGS]
    return txt + ("\n\n" + " ".join(tags) if tags else "") + "\n"


def baixar(destino: Path = DESTINO, gh=subprocess.run) -> list[str]:
    import yaml
    cfg = yaml.safe_load((RAIZ / "config.yml").read_text(encoding="utf-8"))
    feitos = []
    for it in agenda(cfg):
        r = json.loads((RAIZ / "roteiros" / f"redes_ep{it['ep']:02d}.json").read_text(encoding="utf-8"))
        pasta = destino / nome_pasta(it["ep"], r["serie"]["titulo"])
        video = pasta / f"redes{it['ep']:02d}_{r['slug'].split('_', 1)[-1]}.mp4"
        capa = pasta / f"capa_redes{it['ep']:02d}.jpg"
        if video.exists() and capa.exists():
            arq = pasta / "legenda_instagram.txt"
            if not arq.exists() or arq.read_text(encoding="utf-8") != legenda(r):
                arq.write_text(legenda(r), encoding="utf-8")  # legenda do roteiro mudou: atualiza sem baixar de novo
            continue
        with tempfile.TemporaryDirectory() as tmp:
            res = gh(["gh", "release", "download", it["tag"], "-D", tmp, "-p", "*.mp4", "-p", "capa_*.jpg"],
                     cwd=RAIZ, capture_output=True, text=True)
            if res.returncode != 0:
                continue  # ainda não renderizado
            mp4 = [p for p in Path(tmp).glob("*.mp4") if "previa" not in p.name]
            jpg = sorted(Path(tmp).glob("capa_*.jpg"))
            if not mp4 or not jpg:
                continue
            pasta.mkdir(parents=True, exist_ok=True)
            shutil.copy2(mp4[0], video)
            shutil.copy2(jpg[0], capa)
        (pasta / "legenda_instagram.txt").write_text(legenda(r), encoding="utf-8")
        feitos.append(str(pasta))
    return feitos


def main() -> int:
    for p in baixar():
        print(f"baixado: {p}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
