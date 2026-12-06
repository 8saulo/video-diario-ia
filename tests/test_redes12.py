"""Episódio #12 (Cabo de rede: 100 ou 1 giga?): bancada, cabo aberto em macro, RJ45 gigante e os diagramas cabo_* (06/12)."""
from __future__ import annotations

import json
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
ARQ = next(p for p in (RAIZ / "roteiros" / "redes_ep12.json", RAIZ / "roteiros" / "rascunhos" / "redes_ep12.json") if p.exists())
ROT = json.loads(ARQ.read_text(encoding="utf-8"))
JS = (RAIZ / "engine" / "videos" / "redes12.js").read_text(encoding="utf-8")
ENG = (RAIZ / "engine" / "engine.js").read_text(encoding="utf-8")
CENAS = [sc for ch in ROT["chapters"] for sc in ch["scenes"]]


def test_12_cena_propria_em_codigo_e_sem_sorteio():
    assert ROT["cena3d"] == "video:redes12" and "window.VIDEO3D.redes12 = M3" in JS
    pecas = set(re.findall(r"'([a-z_]+)'", re.search(r"M3\.PECAS = \[([^\]]+)\]", JS).group(1)))
    assert {sc["params"]["peca"] for sc in CENAS} <= pecas
    assert "Math.random" not in JS and not re.search(r"\.(glb|gltf|obj)\b", JS, re.I)
    assert "M3.colisao = { solidos: M3._solidos, moveis: M3._moveis }" in JS


def test_12_cada_cena_tem_plano_de_camera_e_diagrama_no_motor():
    for cena in CENAS:
        assert f"case '{cena['id']}'" in JS, f"cena {cena['id']} sem plano de câmera"
    tipos = {sc["params"]["tipo"] for sc in CENAS if sc["template"] == "diagrama"}
    assert tipos == {"cabo_94", "cabo_pares", "cabo_crimpagem", "cabo_cca", "cabo_link", "cabo_resumo"}
    for t in tipos:
        assert f"tipo === '{t}'" in ENG, t


def test_12_100_usa_laranja_e_verde_e_giga_os_quatro_pares():
    """100BASE-TX: pares laranja (1-2) e verde (3-6); 1000BASE-T: os quatro. O par azul rompido derruba para 100."""
    assert "ativos = lt < quando(seg, 'gigabit') ? ['laranja', 'verde'] : ativos" in JS
    assert "if (lt > quando(seg, 'negocia')) ativos = ['laranja', 'verde']" in JS
    assert "['laranja', '1 · 2', '#ff7a1a', true], ['verde', '3 · 6', '#22b14c', true]" in ENG
    assert "i !== 3 && i !== 4" in JS, "no testador o 4 e o 5 (par azul) não acendem no remoto"


def test_12_numeros_coerentes_no_texto_e_na_tela():
    """94 é o teto do link de 100; destrançado de até 13 mm; limite de 100 m; ordem T568B dos 8 fios."""
    texto = " ".join(sc["text"] for sc in CENAS).lower()
    for f in ("noventa e quatro", "treze milímetros", "cem metros", "cat cinco e", "quatro pares"):
        assert f in texto, f
    assert "≤ 13 mm" in ENG and "'100 m'" in JS and "~940" in ENG
    assert "const T568B = ['wlaranja', 'laranja', 'wverde', 'azul', 'wazul', 'verde', 'wmarrom', 'marrom']" in JS


def _bloco(src, ini, fim):
    i = src.index(ini)
    return src[i:src.index(fim, i + len(ini))]


def test_12_roteador_acima_do_tampo_e_leds_sem_dividir_plano():
    """O usuário viu o roteador entrando na mesa e os LEDs alternando para preto (06/12)."""
    rot = _bloco(JS, "function roteador()", "function notebook()")
    alt = float(re.search(r"RB\(0\.24, ([\d.]+), 0\.16", rot).group(1))
    y_rt = float(re.search(r"RT = V\(-0\.30, TAMPO \+ ([\d.]+)", JS).group(1))
    assert y_rt - alt / 2 > 0, "o fundo do roteador fica acima do tampo"
    ph, py = map(float, re.search(r"PlaneGeometry\(0\.22, ([\d.]+)\), bas\(0xffffff, \{ map: placa \}\), 0, (-?[\d.]+)", rot).groups())
    assert py - ph / 2 > -alt / 2, "a placa das portas não desce abaixo do corpo (entrava no tampo)"
    zp = float(re.search(r"map: placa \}\), 0, -?[\d.]+, ([\d.]+)", rot).group(1))
    led = re.search(r"BoxGeometry\(0\.005, 0\.003, ([\d.]+)\).*?x - 0\.005, [\d.]+, ([\d.]+), g\)", rot)
    prof, zl = map(float, led.groups())
    assert zl - prof / 2 > zp + 0.0015, "o LED fica inteiro à frente da placa"
    assert "Math.floor" not in _bloco(JS, "LEDS_RT.forEach", "\n"), "LED do roteador aceso fixo, sem piscar para preto"


def test_12_corte_mostra_o_metal_dentro_do_isolamento():
    """O corte cobre x CCA mostrava só o isolamento azul vazio: o metal sem ambiente saía preto (06/12)."""
    corte = _bloco(JS, "// corte dos condutores", "// ---------------------------------------------------------------- corredor")
    for mat in ("const cobre", "const alu"):
        linha = next(l for l in corte.splitlines() if mat in l)
        assert float(re.search(r"metalness: ([\d.]+)", linha).group(1)) <= 0.5 and "emissive" in linha
    assert "X0 = 6.6, XI = 7.6, XF = 8.3" in corte, "o metal sai do isolamento (descascado) até a ponta"
    assert "RingGeometry(0.255, 0.3, 40), cobre, XF," in corte, "a ponta do CCA mostra o anel de cobre em volta do alumínio"


def test_12_diagrama_dos_pares_mostra_o_azul_rompido():
    """O par azul rompido do 3D aparecia inteiro no diagrama dos pares (06/12)."""
    pares = _bloco(ENG, "tipo === 'cabo_pares'", "tipo === 'cabo_crimpagem'")
    assert "const rompido = n === 'azul'" in pares and "Tag('rompido'" in pares
    assert "rompido ? 386 : 620" in pares, "a luz do giga para no rompimento"
    assert "azul rompido = 100" in pares
    assert "if (p.nome === 'azul' && w === 0 && x > GAP[0]) continue;" in JS, "no 3D a luz também nunca atravessa o rompimento"
