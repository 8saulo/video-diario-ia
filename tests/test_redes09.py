"""Episódio #09 (emenda por fusão): cena 3D própria, técnico do #06 e as partes realistas (05/12).
A clivagem e a fusão descem de cima do técnico até a peça e passam para a imagem realista (microscópio da máquina /
corte por dentro), sempre com diagrama ao lado; o resto segue a estética 3D da série."""
from __future__ import annotations

import json
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
ARQ = next(p for p in (RAIZ / "roteiros" / "redes_ep09.json", RAIZ / "roteiros" / "rascunhos" / "redes_ep09.json") if p.exists())
ROT = json.loads(ARQ.read_text(encoding="utf-8"))
JS = (RAIZ / "engine" / "videos" / "redes09.js").read_text(encoding="utf-8")
ENG = (RAIZ / "engine" / "engine.js").read_text(encoding="utf-8")
CENAS = [sc for ch in ROT["chapters"] for sc in ch["scenes"]]
POR_ID = {sc["id"]: sc for sc in CENAS}


def test_09_cena_propria_em_codigo_e_sem_sorteio():
    assert ROT["cena3d"] == "video:redes09" and "window.VIDEO3D.redes09 = M3" in JS
    pecas = set(re.findall(r"'([a-z_]+)'", re.search(r"M3\.PECAS = \[([^\]]+)\]", JS).group(1)))
    assert {sc["params"]["peca"] for sc in CENAS} <= pecas
    assert "Math.random" not in JS, "quadros fora de ordem: tudo é função do tempo"
    assert not re.search(r"\.(glb|gltf|obj)\b", JS, re.I), "3D só em código"


def test_09_cada_cena_tem_plano_de_camera_e_diagrama_no_motor():
    for cena in CENAS:
        assert f"case '{cena['id']}'" in JS, f"cena {cena['id']} sem plano de câmera"
    for t in {sc["params"]["tipo"] for sc in CENAS if sc["template"] == "diagrama"}:
        assert f"tipo === '{t}'" in ENG, t


def test_09_usa_o_tecnico_articulado_do_06():
    """O usuário reprovou o técnico feito para o #09 e pediu o do #06: o mesmo esqueleto (tecnico + pose)."""
    js06 = (RAIZ / "engine" / "videos" / "redes06.js").read_text(encoding="utf-8")
    for f in ("function membro(", "function tecnico(", "function pose("):
        assert f in JS and f in js06, f
    assert "POSE_CLIVA" in JS and "POSE_FUSAO" in JS


def test_09_clivagem_no_tempo_da_fala_com_tic_no_corta():
    """deite → fibra na garra, feche → tampa, corta → lâmina corre e a ponta parte com o "tic" (corta + 0,3 s,
    o mesmo atraso no som e na animação), e o caco cai no coletor."""
    cl = POR_ID["clivar"]
    assert all(p in cl["text"].lower() for p in ("deite", "feche", "corta"))
    assert {"som": "tic", "palavra": "corta", "atraso": 0.3} in cl["params"]["sons"]
    assert "quando(seg, 'corta'), tq = tc + 0.3" in JS
    for parte in ("CL.car.position.z", "CL.sobra.position", "CL.tic.material.opacity", "coletor de cacos"):
        assert parte in JS, parte


def test_09_transicao_3d_para_realista_na_clivagem_e_na_fusao():
    """As cenas realistas começam com a câmera 3D ainda entrando e a imagem do microscópio aparecendo por cima."""
    assert re.search(r"const TRANS = \{ clivar_micro: [\d.]+, fundir_micro: [\d.]+ \}", JS)
    assert "C.add(FADE)" in JS and "FADE.material.map = id === 'clivar_micro' ? CLV.k.t : MIC.k.t" in JS


def test_09_microscopio_mostra_a_ponta_clivada_eletrodos_e_brilho():
    """Liga clivagem e fusão (a mesma ponta reta entra nas câmeras X/Y) e o arco acende os eletrodos."""
    assert "'a ponta clivada'" in JS
    assert "eletrodos(g, cx, cy, R, arc)" in JS
    assert "const arred = 2 +" in JS, "pontas chegam retas (face clivada), não arredondadas"
    assert "MeshPhysicalMaterial" in JS and "MAC.luz.intensity" in JS


def test_09_camera_nunca_sobe_ate_a_lona_da_tenda():
    """A lona fica a 2,25 m: a câmera da clivagem entrou nela uma vez (quadro todo laranja) e o CRIVO não pegou."""
    tenda = float(re.search(r"TENDA_Y = ([\d.]+)", JS).group(1))
    for caso in ("clivar", "fundir"):   # descidas de dentro da tenda (o próximo episódio sai dela e sobe de propósito)
        bloco = re.search(rf"case '{caso}': \{{(.*?)\n      case ", JS, re.S).group(1)
        ys = re.findall(r"pos: V\([-\d.]+, ([\d.]+), [-\d.]+\)", bloco)
        assert ys and all(float(y) < tenda - 0.1 for y in ys), (caso, ys)
    assert "a.pos.y +=" not in JS


def test_crivo_3d_aponta_peca_atravessando_outra():
    """O usuário viu fibra atravessando a mesa, alicate e lenço dentro da máquina e o caco furando a tampa do
    coletor sem o CRIVO acusar: o motor agora testa as peças móveis declaradas contra as sólidas."""
    assert "function colisoes(" in ENG and "objeto atravessando outro (" in ENG
    assert "window.colisoesNoVideo" in ENG
    m = re.search(r"M3\.colisao = \{ solidos: SOL, moveis: MOV \}", JS)
    assert m, "redes09 precisa declarar as peças para o crivo de colisão"
    for nome in ("mesa", "manta", "máquina de fusão", "borda do coletor", "base da CEO"):
        assert f"'{nome}')" in JS, nome
    for nome in ("fibra azul", "fibra laranja", "alicate", "lenço", "tubete", "caco da fibra", "cabo"):
        assert f"'{nome}')" in JS, nome
    render = (RAIZ / "videobot" / "render.py").read_text(encoding="utf-8")
    assert 'prob.startswith("objeto atravessando")' in render, "o agrupamento não pode apagar quem atravessa quem"


def test_09_correcoes_do_usuario_na_bancada_e_na_rua():
    """Alicate e lenço trabalham na fibra fora da máquina (borda em x -0.085); coletor com boca aberta;
    bandeja com cabos entrando e fibras passando pelos tubetes; CEO aérea deitada no sentido do cabo."""
    alic = re.search(r"ALICATE\.position\.copy\(ALICATE\.userData\.casa\)\.lerp\(V\(([-\d.]+) \+ ([\d.]+) \* kp", JS)
    assert alic and float(alic.group(1)) + float(alic.group(2)) + 0.0525 < -0.085, "garras do alicate dentro da máquina"
    lenco = re.search(r"LENCO\.position\.set\(([-\d.]+) \+ ([\d.]+) \* ease\(k\)", JS)
    assert lenco and float(lenco.group(1)) + float(lenco.group(2)) + 0.015 < -0.085, "lenço dentro da máquina"
    assert "std(AMARELO), 0, 0.022, 0, col)" not in JS, "borda do coletor não pode ser uma tampa fechada"
    assert "atravessam cada tubete no berço" in JS and "os dois cabos entram pela base" in JS
    assert "CEO aérea deitada no vão" in JS and "ceoA.rotation.z = Math.PI / 2" in JS
