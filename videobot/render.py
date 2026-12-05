"""Render determinístico: Chromium (Playwright) desenha cada quadro com renderAt(t) e o ffmpeg codifica."""
from __future__ import annotations

import base64
import json
import math
import os
import subprocess
from concurrent.futures import ProcessPoolExecutor
from multiprocessing import get_context
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from .util import ENGINE, RAIZ, duracao, ffprobe, garantir_gsap, log, nota, run

CARD_DUR = 2.2
CAUDA = 0.45
FINAL_EXTRA = 1.5


# ---------------------------------------------------------------- linha do tempo
_MULT = {"mil": 1e3, "k": 1e3, "mi": 1e6, "m": 1e6, "milhao": 1e6, "milhão": 1e6, "milhoes": 1e6, "milhões": 1e6,
         "bi": 1e9, "b": 1e9, "bilhao": 1e9, "bilhão": 1e9, "bilhoes": 1e9, "bilhões": 1e9, "tri": 1e12}


def _escala(valor: float) -> tuple[float, str]:
    """Número cru → (valor, sufixo) legível: 8000000 → (8, ' mi'); 14000 → (14, ' mil'); 500 → (500, '')."""
    for lim, div, suf in ((1e12, 1e12, " tri"), (1e9, 1e9, " bi"), (1e6, 1e6, " mi"), (1e4, 1e3, " mil")):
        if abs(valor) >= lim:
            v = round(valor / div, 1)
            return (int(v) if v == int(v) else v), suf
    return valor, ""


def corrigir_numeros(obj):
    """Conserta número com sufixo de escala que já veio escrito por extenso (o roteiro manda value 14000 + suffix ' mi',
    que vira '14.000 mi' = 14 bilhões). Se o valor já tem 4+ dígitos, o sufixo é redundante: reescala a partir do número cru.
    Vale para qualquer template (bignumber, compare, barras...) e para vídeo curto e longo."""
    if isinstance(obj, list):
        return [corrigir_numeros(x) for x in obj]
    if not isinstance(obj, dict):
        return obj
    out = {k: corrigir_numeros(v) for k, v in obj.items()}
    v, suf = out.get("value"), out.get("suffix")
    if isinstance(v, (int, float)) and not isinstance(v, bool) and isinstance(suf, str):
        chave = suf.strip().lower().rstrip(".")
        if chave in _MULT and abs(v) >= 1000:
            out["value"], out["suffix"] = _escala(v)
    return out


def _logo(v: dict) -> dict:
    """Marca d'água em imagem (visual.marca_logo): caminho relativo à raiz do repo ou absoluto."""
    p = (v.get("marca_logo") or "").strip()
    if not p:
        return {}
    f = Path(p) if Path(p).is_absolute() else ENGINE.parent / p
    if not f.exists():
        nota(f"marca_logo não encontrada: {p}; vídeo sai sem marca d'água.")
        return {}
    return {"brandLogo": f.resolve().as_uri(), "brandLogoOpacity": float(v.get("marca_opacidade", 0.5))}


REDES = {  # logos oficiais (Simple Icons, CC0) em assets/redes
    "youtube": {"nome": "YouTube", "cor": "#FF0000", "acao": "INSCREVA-SE", "feito": "INSCRITO"},
    "instagram": {"nome": "Instagram", "cor": "#E4405F", "acao": "SEGUIR", "feito": "SEGUINDO"},
    "tiktok": {"nome": "TikTok", "cor": "#111111", "acao": "SEGUIR", "feito": "SEGUINDO"},
}


def final_seguir(cfg: dict, t: float, longo: bool) -> dict | None:
    """Cena final de todo vídeo: animação de seguir/se inscrever no YouTube, Instagram e TikTok (visual.final_seguir)."""
    f = (cfg.get("visual") or {}).get("final_seguir") or {}
    if not f.get("ativo", True):
        return None
    perfis = f.get("perfis") or {}
    redes = []
    for r in f.get("redes") or ["youtube", "instagram", "tiktok"]:
        svg = ENGINE.parent / "assets" / "redes" / f"{r}.svg"
        if r in REDES and svg.exists():
            redes.append({**REDES[r], "rede": r, "svg": svg.resolve().as_uri(), "perfil": str(perfis.get(r) or "").strip()})
    if not redes:
        return None
    dur = float(f.get("dur", 4.2))
    taps = [round(1.25 + i * 0.55, 2) for i in range(len(redes))]  # o mixer põe um clique em cada toque
    logo = _logo(cfg.get("visual") or {}).get("brandLogo", "")
    return {"id": "seguir", "kind": "seguir", "start": t, "dur": dur, "text": "", "params": {}, "redes": redes, "taps": taps,
            "titulo": str(f.get("titulo") or "Gostou? Então siga!"), "sub": str(f.get("sub") or ""),
            "logo": logo, "chapterTitle": ""}


def montar_timeline(roteiro: dict, narr: dict, cfg: dict) -> dict:
    longo = roteiro["formato"] == "longo"
    cena3d = roteiro.get("cena3d") or cfg["visual"].get("cena3d") or ""
    if cena3d and cena3d not in ("gpon", "planta", "rota") and not str(cena3d).startswith("video:"):  # 3D temático: objetos de cada cena (params._3d); "planta" é a ilustração contínua
        from .objetos3d import para_cenas
        para_cenas(roteiro)
    W, H = (1920, 1080) if longo else (1080, 1920)
    segs, caps = [], []
    t = 0.0
    for ci, ch in enumerate(roteiro["chapters"]):
        # 05/12: o longo é contínuo, sem cartela "Capítulo N" entre as partes (parecia telejornal); as partes ficam só
        # no campo "bloco" das cenas (corte do TikTok)
        for sc in ch["scenes"]:
            a = narr["cenas"][sc["id"]]
            d = a["dur"] + CAUDA
            seg = {"id": sc["id"], "kind": "scene", "template": sc.get("template", "headline"), "params": corrigir_numeros(sc.get("params", {})),
                   "start": t, "dur": d, "wav": a["wav"], "source": sc.get("source", ""), "text": sc["text"],
                   "chapterTitle": ("" if longo else (cfg["tema"].get("nicho") or "")), "bloco": ci, "blocoTitulo": ch["title"]}
            segs.append(seg)
            ws = a["words"]
            for g in range(0, len(ws), 4):
                grp = ws[g:g + 4]
                ini = t + grp[0]["s"]
                fim = t + (ws[g + 4]["s"] if g + 4 < len(ws) else min(grp[-1]["e"] + 0.35, d - 0.05))
                caps.append({"start": round(ini, 3), "end": round(max(fim, ini + 0.2), 3),
                             "words": [{"w": x["w"], "s": round(t + x["s"], 3)} for x in grp]})
            t += d
    fim = final_seguir(cfg, t, longo)
    extra = 0.5 if fim else FINAL_EXTRA  # com a cena de seguir, só um respiro curto depois da última fala
    segs[-1]["dur"] += extra
    t += extra
    if fim:
        fim["start"] = round(t, 3)
        segs.append(fim)
        t += fim["dur"]
    caps.sort(key=lambda c: c["start"])
    for a, b in zip(caps, caps[1:]):
        a["end"] = min(a["end"], b["start"])
    v = cfg["visual"]
    return {"w": W, "h": H, "fps": int(v.get("fps", 30)), "duration": round(t, 3), "segments": segs, "captions": caps,
            "showCaptions": bool(v.get("legendas", True)), "brand": v.get("marca", ""), **_logo(v), "scene3d": cena3d,
            "scale3d": float(v.get("escala3d_longo", v.get("escala3d", 0.75)) if longo else v.get("escala3d", 0.75)), "brandLogoPeriod": float(v.get("marca_troca_s", 9)),
            "theme": _tema(v, roteiro.get("tema", "")), "planta": roteiro.get("planta") or {}}


# ---------------------------------------------------------------- navegador
def _abrir(w, h, escala: float = 1):
    from playwright.sync_api import sync_playwright
    pw = sync_playwright().start()
    args = ["--font-render-hinting=none", "--disable-lcd-text", "--force-color-profile=srgb", "--hide-scrollbars", "--disable-gpu"]
    for tentativa in range(3):
        try:
            br = pw.chromium.launch(args=args)
            break
        except Exception as e:
            # o executável às vezes some ou fica bloqueado (antivírus, atualização): reinstala e tenta de novo
            if tentativa == 2:
                pw.stop()
                raise
            log(f"  o Chromium não abriu ({str(e).splitlines()[0][:120]}); reinstalando e tentando de novo")
            import sys
            import time
            subprocess.run([sys.executable, "-m", "playwright", "install", "chromium"], check=False)
            time.sleep(10)
    pg = br.new_page(viewport={"width": w, "height": h}, device_scale_factor=escala)
    pg.goto((ENGINE / "index.html").as_uri())
    pg.wait_for_function("window.boot && window.gsap")
    return pw, br, pg


def _shot(cdp, fmt="jpeg", q=92) -> bytes:
    args = {"format": fmt, "optimizeForSpeed": True}
    if fmt == "jpeg":
        args["quality"] = q
    return base64.b64decode(cdp.send("Page.captureScreenshot", args)["data"])


def _boot(pg, data):
    res = pg.evaluate("d => window.boot(d)", data)
    for sid, err in res.get("errors", []):
        nota(f"Cena {sid}: o modelo de cena falhou ({err[:80]}); usei título simples.")
    return res


# ---------------------------------------------------------------- CRIVO 5
def previa(data: dict, pasta: Path) -> list:
    garantir_gsap()
    pw, br, pg = _abrir(data["w"], data["h"])
    try:
        _boot(pg, data)
        issues = pg.evaluate("() => window.audit()")
        cdp = pg.context.new_cdp_session(pg)
        thumbs = []
        for s in data["segments"]:
            for frac in (0.4, 0.85):
                t = s["start"] + min(s["dur"] - 0.3, s["dur"] * frac)
                pg.evaluate("t => window.renderAt(t)", t)
                im = Image.open(__import__("io").BytesIO(_shot(cdp)))
                thumbs.append((s["id"], im.convert("RGB")))
    finally:
        br.close(); pw.stop()
    folha(thumbs, pasta / "previa_crivo5.png", 2 * (4 if data["w"] > data["h"] else 6))
    return issues


# ---------------------------------------------------------------- CRIVO 3D (04/12)
def agrupar_crivo3d(amostras: list, tem_cena: bool = True) -> list:
    """Junta as amostras do crivo 3D (engine.js → window.crivo3d) em alertas por cena e problema.

    Cada problema vira um alerta só, com o primeiro e o último instante em que apareceu. Se o vídeo tem
    cena 3D própria e nenhuma amostra voltou, a cena 3D não desenhou (erro de JS ou módulo sem cena())."""
    if tem_cena and not amostras:
        return [{"seg": "*", "tipo": "3D: a cena 3D não desenhou nenhum quadro", "de": 0.0, "ate": 0.0}]
    grupos: dict = {}
    for a in amostras:
        for prob in a.get("problemas") or []:
            # colisão guarda quem atravessa quem ("fibra em mesa"); os outros juntam pelo tipo, sem a porcentagem
            chave = (a["seg"], prob if prob.startswith("objeto atravessando") else prob.split(" (")[0].split(" cobrindo")[0])
            g = grupos.setdefault(chave, {"seg": a["seg"], "tipo": "3D: " + chave[1], "de": a["lt"], "ate": a["lt"]})
            g["ate"] = a["lt"]
    return list(grupos.values())


def crivo_3d(data: dict, passo: float = 1.0) -> list:
    """Percorre os quadros da cena 3D própria do vídeo e devolve os alertas de câmera/luz (ver agrupar_crivo3d)."""
    if not str(data.get("scene3d") or "").startswith("video:"):
        return []
    garantir_gsap()
    pw, br, pg = _abrir(data["w"], data["h"])
    try:
        _boot(pg, data)
        amostras = pg.evaluate("p => window.crivo3d(p)", passo)
    finally:
        br.close(); pw.stop()
    return agrupar_crivo3d(amostras)


def folha(thumbs, out: Path, cols: int):
    if not thumbs:
        return
    w0, h0 = thumbs[0][1].size
    tw = 400 if w0 > h0 else 225
    th = int(tw * h0 / w0)
    rows = math.ceil(len(thumbs) / cols)
    sheet = Image.new("RGB", (cols * tw, rows * (th + 22)), (12, 12, 14))
    d = ImageDraw.Draw(sheet)
    try:
        f = ImageFont.truetype(str(RAIZ / "fonts" / "figtree_Figtree-Variable.ttf"), 15)
    except Exception:
        f = ImageFont.load_default()
    for i, (lab, im) in enumerate(thumbs):
        x, y = (i % cols) * tw, (i // cols) * (th + 22)
        sheet.paste(im.resize((tw, th), Image.LANCZOS), (x, y + 22))
        d.text((x + 6, y + 3), str(lab)[:40], fill=(230, 230, 230), font=f)
    sheet.save(out)


def _tema(v: dict, titulo: str = "") -> dict:
    t = {"accent": v.get("acento") or "#ff4f12", "accent2": v.get("acento2") or "#d4ff3a"}
    if v.get("acento_suave"):
        t["accentSoft"] = v["acento_suave"]
    tokens = v.get("tokens") or {}
    if tokens:  # cores de base da paleta (fundo, cartões, textos): viram variáveis CSS do motor (--ink-900, --fog-50...)
        t["vars"] = {("--" + str(k).lstrip("-")): str(c) for k, c in tokens.items()}
    fundo = str(v.get("fundo") or "").strip().lower()
    if fundo:
        t["fundo"] = fundo  # "terminal" = tela de terminal (vibe code) no fundo de todas as cenas
        if titulo:
            t["termTitle"] = titulo
    return t


# ---------------------------------------------------------------- render completo
def _worker(args):
    data_path, f0, f1, out = args
    data = json.loads(Path(data_path).read_text(encoding="utf-8"))
    fps = data["fps"]
    pw, br, pg = _abrir(data["w"], data["h"])
    try:
        pg.evaluate("d => window.boot(d)", data)
        cdp = pg.context.new_cdp_session(pg)
        enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "image2pipe", "-framerate", str(fps), "-c:v", "mjpeg", "-i", "-",
                                "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-r", str(fps),
                                "-g", str(fps * 2), "-x264-params", "keyint=" + str(fps * 2), str(out)], stdin=subprocess.PIPE)
        passo = max(1, (f1 - f0) // 20)
        for f in range(f0, f1):
            pg.evaluate("t => window.renderAt(t)", f / fps)
            enc.stdin.write(_shot(cdp))
            if (f - f0 + 1) % passo == 0 or f == f1 - 1:
                print(f"  render {Path(out).stem}: {f - f0 + 1}/{f1 - f0} quadros", flush=True)
        enc.stdin.close()
        enc.wait()
        if enc.returncode:
            raise RuntimeError("ffmpeg falhou no pedaço " + str(out))
    finally:
        br.close(); pw.stop()
    return str(out)


def render(data: dict, audio: Path, pasta: Path, nome: str, workers: int = 0) -> Path:
    garantir_gsap()
    fps = data["fps"]
    nf = int(round(data["duration"] * fps))
    n = workers or max(1, min(8, os.cpu_count() or 2))
    dp = pasta / "_timeline.json"
    dp.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    partes = []
    lim = [round(nf * k / n) for k in range(n + 1)]
    jobs = [(str(dp), lim[k], lim[k + 1], str(pasta / f"_parte_{k:02d}.mp4")) for k in range(n) if lim[k + 1] > lim[k]]
    log(f"render: {nf} quadros a {fps} fps em {len(jobs)} processo(s)")
    with ProcessPoolExecutor(max_workers=len(jobs), mp_context=get_context("spawn")) as ex:
        partes = list(ex.map(_worker, jobs))
    lst = pasta / "_partes.txt"
    lst.write_text("".join(f"file '{Path(p).name}'\n" for p in partes), encoding="utf-8")
    out = pasta / nome
    run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-i", audio, "-map", "0:v", "-map", "1:a",
         "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "44100", "-shortest", "-movflags", "+faststart", out])
    for p in partes:
        Path(p).unlink(missing_ok=True)
    return out


# ---------------------------------------------------------------- CRIVO 6
def conferir(video: Path, data: dict, pasta: Path) -> dict:
    info = ffprobe(video)
    v = next(s for s in info["streams"] if s["codec_type"] == "video")
    a = [s for s in info["streams"] if s["codec_type"] == "audio"]
    d = float(info["format"]["duration"])
    res = {"largura": v["width"], "altura": v["height"], "fps": v.get("r_frame_rate"), "duracao": round(d, 2),
           "audio": bool(a), "tamanho_mb": round(video.stat().st_size / 2**20, 1)}
    ok = v["width"] == data["w"] and v["height"] == data["h"] and bool(a) and abs(d - data["duration"]) < 1.5
    res["ok"] = ok
    if not ok:
        nota(f"CRIVO 6: conferência do arquivo falhou: {res}")
    cols = 6 if data["w"] > data["h"] else 10
    run(["ffmpeg", "-v", "error", "-y", "-i", video, "-vf",
         f"fps=1/5,scale={320 if data['w'] > data['h'] else 180}:-1,tile={cols}x{math.ceil(d / 5 / cols)}",
         "-frames:v", "1", pasta / "folha_crivo6.png"])
    return res


def previa_leve(video: Path, pasta: Path, limite_mb: float) -> Path | None:
    """Versão que abre no celular: mesma resolução, bitrate calculado para caber no limite."""
    if video.stat().st_size / 2**20 <= limite_mb:
        return None
    d = duracao(video)
    kbps = max(250, int((limite_mb * 0.92 * 8 * 1024) / d - 128))
    out = pasta / (video.stem + f"_previa_{int(limite_mb)}mb.mp4")
    run(["ffmpeg", "-v", "error", "-y", "-i", video, "-c:v", "libx264", "-preset", "slow", "-b:v", f"{kbps}k",
         "-maxrate", f"{int(kbps * 1.4)}k", "-bufsize", f"{kbps * 3}k", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k",
         "-movflags", "+faststart", out])
    if out.stat().st_size / 2**20 > limite_mb:
        nota(f"A prévia ficou com {out.stat().st_size / 2**20:.1f} MB (acima de {limite_mb} MB).")
    return out


# ---------------------------------------------------------------- thumbnails (CRIVO 7)
def thumb_foto(info: dict, cfg: dict, pasta: Path) -> list[Path]:
    """Thumb do longo com foto real: desenhada a 1280x720 e capturada em 1,5x (1920x1080, nítida), mais a versão 1280x720.
    O YouTube aceita até 2 MB: a qualidade do JPEG baixa até caber."""
    import io
    garantir_gsap()
    pw, br, pg = _abrir(1280, 720, escala=1.5)
    try:
        res = pg.evaluate("d => window.bootThumbFoto(d)", dict(info, w=1280, h=720, theme=_tema(cfg["visual"])))
        png = pg.screenshot(type="png")
    finally:
        br.close(); pw.stop()
    if any(i.get("tipo") == "foto_nao_carregou" for i in res["issues"]):
        raise RuntimeError("a foto da thumb não carregou")
    im = Image.open(io.BytesIO(png)).convert("RGB")
    hq = pasta / "thumb_1920x1080.jpg"
    for q in (95, 92, 88, 84, 80):
        im.save(hq, quality=q, optimize=True, subsampling=0 if q >= 92 else 2)
        if hq.stat().st_size < 1_900_000:
            break
    pq = pasta / "thumb_1280x720.jpg"
    im.resize((1280, 720), Image.LANCZOS).save(pq, quality=93, optimize=True)
    im.resize((320, 180), Image.LANCZOS).save(pasta / "_25pct_thumb_1280x720.png")
    if res["issues"]:
        nota(f"CRIVO 7 (thumb com foto): {res['issues']}")
    if res["mainFontAt25"] < 18:
        nota(f"CRIVO 7 (thumb com foto): a palavra principal fica com {res['mainFontAt25']:.0f}px a 25% (pode ficar pequena).")
    return [hq, pq]


def thumbs(info: dict, cfg: dict, pasta: Path, curto: bool) -> list[Path]:
    if not curto and info.get("photo"):  # longo com foto real escolhida: thumb de alta qualidade
        try:
            return thumb_foto(info, cfg, pasta)
        except Exception as e:
            nota(f"Thumb com foto falhou ({str(e)[:90]}); usei a thumb gráfica.")
    garantir_gsap()
    v = cfg["visual"]
    alvos = [("thumb_1280x720.jpg", 1280, 720)] + ([("capa_1080x1920.jpg", 1080, 1920)] if curto else [])
    saidas = []
    for nome, w, h in alvos:
        pw, br, pg = _abrir(w, h)
        try:
            dd = dict(info, w=w, h=h, theme=_tema(v))
            res = pg.evaluate("d => window.bootThumb(d)", dd)
            png = pg.screenshot(type="png")
        finally:
            br.close(); pw.stop()
        im = Image.open(__import__("io").BytesIO(png)).convert("RGB")
        im.save(pasta / nome, quality=93)
        im.resize((w // 4, h // 4), Image.LANCZOS).save(pasta / ("_25pct_" + nome.replace(".jpg", ".png")))
        if res["issues"]:
            nota(f"CRIVO 7 ({nome}): {res['issues']}")
        if res["mainFontAt25"] < 18:
            nota(f"CRIVO 7 ({nome}): a palavra principal fica com {res['mainFontAt25']:.0f}px a 25% (pode ficar pequena).")
        saidas.append(pasta / nome)
    return saidas
