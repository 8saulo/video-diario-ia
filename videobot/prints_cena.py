"""Prints de uma cena (quadros escolhidos, sem voz) para aprovar a imagem antes de voz e render.

Roda no GitHub (workflow "Prints da cena") quando o PC está pesado: o tempo de cada palavra é estimado pela posição
no texto (0,36 s por palavra), igual à prévia que já se usava no PC. Se o módulo 3D da cena tiver `auditoria()`,
o resultado (folgas de colisão) vai para o log e para auditoria.json.

Uso: python -m videobot.prints_cena roteiros/x.json saida/prints "gancho=0.3,0.9;start=0.5" [--nicho TXT] [--redes instagram]
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
from pathlib import Path

SEG_POR_PALAVRA = 0.36


def ler_quadros(spec: str) -> dict[str, list[float]]:
    """'gancho=0.3,0.9;start=0.5' -> {'gancho': [0.3, 0.9], 'start': [0.5]} (frações da duração de cada cena)."""
    out: dict[str, list[float]] = {}
    for parte in filter(None, (p.strip() for p in spec.split(";"))):
        cena, _, fr = parte.partition("=")
        out[cena.strip()] = [float(x) for x in fr.split(",") if x.strip()]
    return out


def narracao_estimada(roteiro: dict) -> dict:
    """Narração falsa (sem áudio) com tempo de palavra estimado: cada cena dura max(3 s, palavras x 0,36 s)."""
    cenas = [sc for ch in roteiro["chapters"] for sc in ch["scenes"]]
    narr = {"cenas": {}}
    for sc in cenas:
        ws = sc["text"].split()
        d = max(3.0, len(ws) * SEG_POR_PALAVRA)
        narr["cenas"][sc["id"]] = {"dur": d, "wav": "", "words": [{"w": w, "s": i * d / len(ws), "e": (i + 0.8) * d / len(ws)} for i, w in enumerate(ws)]}
    return narr


def folha(pngs: list[Path], destino: Path, colunas: int = 6, escala: float = 0.25) -> None:
    from PIL import Image
    ims = [Image.open(p).convert("RGB") for p in pngs]
    if not ims:
        return
    w, h = ims[0].size
    tw, th = int(w * escala), int(h * escala)
    linhas = (len(ims) + colunas - 1) // colunas
    sh = Image.new("RGB", (tw * min(colunas, len(ims)), th * linhas))
    for i, im in enumerate(ims):
        sh.paste(im.resize((tw, th)), ((i % colunas) * tw, (i // colunas) * th))
    sh.save(destino, quality=88)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("roteiro"); ap.add_argument("saida"); ap.add_argument("quadros")
    ap.add_argument("--nicho", default=""); ap.add_argument("--redes", default="")
    a = ap.parse_args(argv)
    from videobot import render, util
    from videobot.pipeline import escolher_paleta
    out = Path(a.saida); out.mkdir(parents=True, exist_ok=True)
    util.garantir_gsap()
    cfg = util.carregar_config(); cfg["formato"] = "curto"
    cfg["visual"]["paleta"] = "redes"
    if a.nicho:
        cfg["tema"]["nicho"] = a.nicho
    if a.redes:
        cfg["visual"].setdefault("final_seguir", {})["redes"] = [r for r in a.redes.split(",") if r]
    escolher_paleta(cfg, [], dt.date.today())
    roteiro = json.loads(Path(a.roteiro).read_text(encoding="utf-8"))
    data = render.montar_timeline(roteiro, narracao_estimada(roteiro), cfg)
    print("duração estimada:", round(data["duration"], 1), "s")
    fr = ler_quadros(a.quadros)
    pw, br, pg = render._abrir(data["w"], data["h"])
    erros: list[str] = []
    pg.on("console", lambda m: erros.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: erros.append(str(e)))
    feitos: list[Path] = []
    try:
        render._boot(pg, data)
        nome = str(roteiro.get("cena3d", "")).removeprefix("video:")
        if nome:
            aud = pg.evaluate("n => { const M = (window.VIDEO3D || {})[n]; return M && M.auditoria ? M.auditoria() : null; }", nome)
            if aud is not None:
                print("auditoria:", json.dumps(aud, ensure_ascii=False))
                (out / "auditoria.json").write_text(json.dumps(aud, ensure_ascii=False, indent=1), encoding="utf-8")
        for s in data["segments"]:
            for f in fr.get(s["id"], []):
                pg.evaluate("t => window.renderAt(t)", s["start"] + s["dur"] * f)
                dest = out / f"{s['id']}_{f}.png"
                pg.screenshot(path=str(dest)); feitos.append(dest)
    finally:
        br.close(); pw.stop()
    folha(feitos, out / "folha.jpg")
    print("quadros:", len(feitos), "| erros do navegador:", erros[:5])
    return 1 if erros else 0


if __name__ == "__main__":
    raise SystemExit(main())
