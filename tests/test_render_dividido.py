"""Render dividido entre o PC e o GitHub (05/12): divisão proporcional à velocidade de cada lado e timeline portátil."""
from __future__ import annotations

import subprocess
from pathlib import Path

import yaml

from videobot import render_dividido as rd
from videobot.util import RAIZ


def test_divisao_faz_os_dois_lados_terminarem_juntos():
    """O PC fica com o começo; as máquinas do GitHub, com fatias iguais do fim; ambos terminam no mesmo instante,
    contando a espera de instalação do GitHub."""
    pc, fatias = rd.dividir(4000, taxa_pc=1.0, taxa_gh=3.0, maquinas_gh=4, atraso_gh=200)
    assert fatias[0][0] == pc and fatias[-1][1] == 4000
    assert all(b > a for a, b in fatias) and all(fatias[i][1] == fatias[i + 1][0] for i in range(len(fatias) - 1))
    t_pc = pc / 1.0
    t_gh = 200 + max(b - a for a, b in fatias) / 3.0
    assert abs(t_pc - t_gh) < 2.0, (t_pc, t_gh)


def test_divisao_sem_github_ou_video_curto_fica_toda_no_pc():
    assert rd.dividir(3000, 1.0, 3.0, 0) == (3000, [])
    assert rd.dividir(150, 1.0, 3.0, 4, atraso_gh=240) == (150, [])   # o PC acaba antes de o GitHub começar


def test_timeline_portatil_troca_caminhos_do_pc_e_leva_os_arquivos_da_pasta(tmp_path):
    """Caminhos file:// do Windows não existem no GitHub: viram marcadores e voltam com a raiz da outra máquina."""
    pasta = tmp_path / "exec"; (pasta / "midia").mkdir(parents=True)
    foto = pasta / "midia" / "a.jpg"; foto.write_bytes(b"x"); (pasta / "midia" / "nao_usada.jpg").write_bytes(b"y")
    logo = (RAIZ / "engine" / "index.html").resolve().as_uri()
    data = {"brandLogo": logo, "segments": [{"params": {"photo": foto.resolve().as_uri()}}], "texto": "file: não"}
    port, arquivos = rd.portatil(data, pasta)
    assert port["brandLogo"] == "@@RAIZ@@/engine/index.html"
    assert port["segments"][0]["params"]["photo"] == "@@PASTA@@/midia/a.jpg"
    assert arquivos == [foto] and port["texto"] == "file: não"
    outra = tmp_path / "runner"; nova_pasta = outra / "p"
    volta = rd.local(port, outra, nova_pasta)
    assert volta["segments"][0]["params"]["photo"] == (nova_pasta.resolve().as_uri() + "/midia/a.jpg")


def test_concatenar_junta_partes_com_audio(tmp_path):
    """As partes do PC e do GitHub viram um vídeo só, com o áudio da mixagem, e o resultado decodifica sem erro."""
    partes = []
    for k, cor in enumerate(("red", "blue")):
        p = tmp_path / f"p{k}.mp4"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color={cor}:s=64x64:d=1:r=30",
                        "-c:v", "libx264", "-pix_fmt", "yuv420p", str(p)], check=True)
        partes.append(p)
    audio = tmp_path / "a.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "sine=d=2", str(audio)], check=True)
    out = rd.concatenar(partes, tmp_path / "v.mp4", audio)
    assert rd.decodifica_sem_erro(out)
    dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(out)],
                               capture_output=True, text=True).stdout)
    assert abs(dur - 2.0) < 0.15


def test_workflow_render_partes_recebe_fatias_e_devolve_artefatos():
    wf = yaml.safe_load((RAIZ / ".github" / "workflows" / "render-partes.yml").read_text(encoding="utf-8"))
    on = wf.get("on") or wf.get(True)
    assert set(on["workflow_dispatch"]["inputs"]) == {"tag", "partes", "ref"}
    job = wf["jobs"]["parte"]
    assert job["strategy"]["matrix"]["p"] == "${{ fromJson(inputs.partes) }}"
    passos = " ".join(str(s.get("run", "")) + str(s.get("uses", "")) for s in job["steps"])
    assert "python -m videobot.render_dividido" in passos and "upload-artifact" in passos


def test_pipeline_so_divide_no_pc():
    src = (RAIZ / "videobot" / "pipeline.py").read_text(encoding="utf-8")
    assert 'os.environ.get("RENDER_DIVIDIDO") == "1" and not os.environ.get("GITHUB_ACTIONS")' in src
