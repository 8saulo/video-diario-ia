"""Render dividido entre o PC e o GitHub Actions (05/12): o PC monta narração, timeline e mixagem; os quadros do fim do
vídeo vão para várias máquinas do GitHub ao mesmo tempo (workflow render-partes.yml) enquanto o PC renderiza o começo;
depois o PC baixa os pedaços e junta tudo com o áudio. A divisão é proporcional à velocidade medida de cada lado.

Ligado por RENDER_DIVIDIDO=1 (só no PC: no GitHub o render é o normal). Taxas em quadros por segundo:
RENDER_TAXA_PC (padrão 0,9) e RENDER_TAXA_GH (por máquina do GitHub, padrão 3,4) e RENDER_MAQUINAS_GH (padrão 4).
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import time
import zipfile
from concurrent.futures import ProcessPoolExecutor
from multiprocessing import get_context
from pathlib import Path

from .util import RAIZ, log, nota, run

WORKFLOW = "render-partes.yml"
RAIZ_TAG, PASTA_TAG = "@@RAIZ@@", "@@PASTA@@"


def dividir(nf: int, taxa_pc: float, taxa_gh: float, maquinas_gh: int, atraso_gh: float = 240.0) -> tuple[int, list[tuple[int, int]]]:
    """Quantos quadros do começo ficam no PC e as fatias [f0, f1) de cada máquina do GitHub, para os dois lados
    terminarem juntos. O GitHub começa `atraso_gh` segundos depois (fila, instalação, Chromium):
    T = (nf + G·atraso) / (P + G), com P = taxa do PC e G = taxa somada das máquinas do GitHub."""
    nf = int(nf)
    if maquinas_gh <= 0 or taxa_gh <= 0:
        return nf, []
    G = taxa_gh * maquinas_gh
    T = (nf + G * atraso_gh) / (taxa_pc + G)
    pc = max(0, min(nf, int(round(taxa_pc * T))))
    if pc >= nf:  # vídeo curto demais para compensar a espera do GitHub
        return nf, []
    resto = nf - pc
    lim = [pc + round(resto * k / maquinas_gh) for k in range(maquinas_gh + 1)]
    return pc, [(lim[k], lim[k + 1]) for k in range(maquinas_gh) if lim[k + 1] > lim[k]]


def _trocar_caminhos(obj, de: dict, para: dict):
    """Troca prefixos de URIs file:// (raiz do repo e pasta da execução) para a timeline valer em outra máquina."""
    if isinstance(obj, dict):
        return {k: _trocar_caminhos(v, de, para) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_trocar_caminhos(v, de, para) for v in obj]
    if isinstance(obj, str) and (obj.startswith("file:") or obj.startswith("@@")):
        for chave in ("pasta", "raiz"):  # a pasta fica dentro da raiz: troca a mais específica primeiro
            if obj.startswith(de[chave]):
                return para[chave] + obj[len(de[chave]):]
    return obj


def portatil(data: dict, pasta: Path) -> tuple[dict, list[Path]]:
    """Timeline com marcadores no lugar dos caminhos do PC e a lista de arquivos da pasta que ela usa."""
    de = {"raiz": RAIZ.resolve().as_uri() + "/", "pasta": pasta.resolve().as_uri() + "/"}
    novo = _trocar_caminhos(data, de, {"raiz": RAIZ_TAG + "/", "pasta": PASTA_TAG + "/"})
    usados = []
    texto = json.dumps(data, ensure_ascii=False)
    for p in pasta.rglob("*"):
        if p.is_file() and (pasta.resolve().as_uri() + "/" + p.relative_to(pasta).as_posix()) in texto:
            usados.append(p)
    return novo, usados


def local(data: dict, raiz: Path, pasta: Path) -> dict:
    """O inverso de portatil(), na máquina que vai renderizar."""
    return _trocar_caminhos(data, {"raiz": RAIZ_TAG + "/", "pasta": PASTA_TAG + "/"},
                            {"raiz": raiz.resolve().as_uri() + "/", "pasta": pasta.resolve().as_uri() + "/"})


def renderizar_fatia(timeline: Path, f0: int, f1: int, saida: Path, processos: int) -> Path:
    """Renderiza [f0, f1) com vários processos do Chromium e junta num mp4 só (mesma máquina: concat sem recodificar)."""
    from .render import _worker
    processos = max(1, min(processos, f1 - f0))
    lim = [f0 + round((f1 - f0) * k / processos) for k in range(processos + 1)]
    jobs = [(str(timeline), lim[k], lim[k + 1], str(saida.parent / f"{saida.stem}_{k:02d}.mp4")) for k in range(processos) if lim[k + 1] > lim[k]]
    with ProcessPoolExecutor(max_workers=len(jobs), mp_context=get_context("spawn")) as ex:
        partes = list(ex.map(_worker, jobs))
    concatenar(partes, saida)
    for p in partes:
        Path(p).unlink(missing_ok=True)
    return saida


def concatenar(partes: list, saida: Path, audio: Path | None = None, recodificar: bool = False) -> Path:
    lst = saida.parent / f"_{saida.stem}_lista.txt"
    lst.write_text("".join(f"file '{Path(p).resolve().as_posix()}'\n" for p in partes), encoding="utf-8")
    cmd = ["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(lst)]
    if audio:
        cmd += ["-i", str(audio), "-map", "0:v", "-map", "1:a"]
    if recodificar:
        cmd += ["-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p"]
    else:
        cmd += ["-c:v", "copy"]
    if audio:
        cmd += ["-c:a", "aac", "-b:a", "192k", "-ar", "44100", "-shortest", "-movflags", "+faststart"]
    run(cmd + [str(saida)])
    lst.unlink(missing_ok=True)
    return saida


def decodifica_sem_erro(video: Path) -> bool:
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", str(video), "-f", "null", "-"], capture_output=True, text=True)
    return r.returncode == 0 and not r.stderr.strip()


def _gh(*args, saida=False):
    r = subprocess.run(["gh", *args], capture_output=True, text=True, cwd=RAIZ)
    if r.returncode:
        raise RuntimeError(f"gh {' '.join(args[:3])}: {r.stderr.strip()[:300]}")
    return r.stdout.strip() if saida else None


def render(data: dict, audio: Path, pasta: Path, nome: str) -> Path:
    """Substitui render.render: começo no PC, fim em várias máquinas do GitHub, e junta com o áudio."""
    from .render import garantir_gsap
    garantir_gsap()
    fps = data["fps"]
    nf = int(round(data["duration"] * fps))
    taxa_pc = float(os.environ.get("RENDER_TAXA_PC", 0.9))
    taxa_gh = float(os.environ.get("RENDER_TAXA_GH", 3.4))
    maq = int(os.environ.get("RENDER_MAQUINAS_GH", 4))
    pc, fatias = dividir(nf, taxa_pc, taxa_gh, maq, float(os.environ.get("RENDER_ATRASO_GH", 240)))
    log(f"render dividido: {nf} quadros — PC {pc} (0–{pc}) e GitHub {nf - pc} em {len(fatias)} máquina(s) {fatias}")
    dp = pasta / "_timeline.json"
    dp.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    run_id = tag = None
    if fatias:
        port, arquivos = portatil(data, pasta)
        tag = f"render-{pasta.name}-{int(time.time())}"[:100]
        pac = pasta / "_render_partes.zip"
        with zipfile.ZipFile(pac, "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr("timeline.json", json.dumps(port, ensure_ascii=False))
            for a in arquivos:
                z.write(a, "pasta/" + a.relative_to(pasta).as_posix())
        ref = subprocess.run(["git", "rev-parse", "HEAD"], capture_output=True, text=True, cwd=RAIZ).stdout.strip()
        _gh("release", "create", tag, str(pac), "--draft", "--title", tag, "--notes", "timeline para o render em partes (apagado no fim)")
        partes = json.dumps([[k, f0, f1] for k, (f0, f1) in enumerate(fatias)])
        antes = _gh("run", "list", "--workflow", WORKFLOW, "--limit", "1", "--json", "databaseId", "-q", ".[0].databaseId // 0", saida=True)
        _gh("workflow", "run", WORKFLOW, "-f", f"tag={tag}", "-f", f"partes={partes}", "-f", f"ref={ref}")
        for _ in range(60):  # o id da execução aparece alguns segundos depois do disparo
            time.sleep(3)
            novo = _gh("run", "list", "--workflow", WORKFLOW, "--limit", "1", "--json", "databaseId", "-q", ".[0].databaseId // 0", saida=True)
            if novo and novo != antes:
                run_id = novo
                break
        if not run_id:
            raise RuntimeError("o GitHub não iniciou o render em partes")
        log(f"GitHub: execução {run_id} renderizando {nf - pc} quadros")
    t0 = time.time()
    partes_pc = [renderizar_fatia(dp, 0, pc, pasta / "_pc.mp4", int(os.environ.get("RENDER_PROCESSOS_PC", os.cpu_count() or 2)))] if pc else []
    log(f"PC: {pc} quadros em {time.time() - t0:.0f}s ({pc / max(1, time.time() - t0):.2f} q/s)")
    partes_gh = []
    if run_id:
        st = subprocess.run(["gh", "run", "watch", run_id, "--exit-status", "--interval", "15"], cwd=RAIZ, capture_output=True, text=True)
        if st.returncode:
            raise RuntimeError(f"render em partes falhou no GitHub (execução {run_id})")
        dl = pasta / "_gh"
        shutil.rmtree(dl, ignore_errors=True)
        _gh("run", "download", run_id, "-D", str(dl))
        for k in range(len(fatias)):
            achado = sorted(dl.rglob(f"parte_{k:02d}.mp4"))
            if not achado:
                raise RuntimeError(f"faltou a parte {k} do GitHub")
            partes_gh.append(achado[0])
        log(f"GitHub: {len(partes_gh)} parte(s) baixada(s) {time.time() - t0:.0f}s depois do início do PC")
    out = pasta / nome
    concatenar(partes_pc + partes_gh, out, audio)
    if not decodifica_sem_erro(out):  # x264 do Windows e do Linux podem divergir no cabeçalho: refaz recodificando
        nota("Render dividido: a junção direta deu erro de decodificação; juntei recodificando.")
        concatenar(partes_pc + partes_gh, out, audio, recodificar=True)
    if tag:
        subprocess.run(["gh", "release", "delete", tag, "--yes", "--cleanup-tag"], cwd=RAIZ, capture_output=True)
    for p in partes_pc:
        Path(p).unlink(missing_ok=True)
    shutil.rmtree(pasta / "_gh", ignore_errors=True)
    (pasta / "_render_partes.zip").unlink(missing_ok=True)
    return out


def main(argv=None):
    """No GitHub: python -m videobot.render_dividido <pacote.zip> <k> <f0> <f1> <saida.mp4>"""
    import sys
    a = argv or sys.argv[1:]
    pac, k, f0, f1, saida = Path(a[0]), int(a[1]), int(a[2]), int(a[3]), Path(a[4])
    base = saida.parent / "_pacote"
    shutil.rmtree(base, ignore_errors=True)
    with zipfile.ZipFile(pac) as z:
        z.extractall(base)
    pasta = base / "pasta"
    pasta.mkdir(exist_ok=True)
    data = local(json.loads((base / "timeline.json").read_text(encoding="utf-8")), RAIZ, pasta)
    tl = saida.parent / "_timeline_local.json"
    tl.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    from .render import garantir_gsap
    garantir_gsap()
    t0 = time.time()
    renderizar_fatia(tl, f0, f1, saida, int(os.environ.get("RENDER_PROCESSOS", os.cpu_count() or 2)))
    log(f"parte {k}: {f1 - f0} quadros em {time.time() - t0:.0f}s ({(f1 - f0) / max(1, time.time() - t0):.2f} q/s)")


if __name__ == "__main__":
    main()
