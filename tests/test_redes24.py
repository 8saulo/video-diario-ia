"""Episódio #24 (MTU: o pacote que não passa): centro de distribuição em 3D (esteira, gabaritos de MTU, cortador,
aviso que volta) e os diagramas mtu_* (10/12)."""
from __future__ import annotations

import json
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
ARQ = next(p for p in (RAIZ / "roteiros" / "redes_ep24.json", RAIZ / "roteiros" / "rascunhos" / "redes_ep24.json") if p.exists())
ROT = json.loads(ARQ.read_text(encoding="utf-8"))
JS = (RAIZ / "engine" / "videos" / "redes24.js").read_text(encoding="utf-8")
ENG = (RAIZ / "engine" / "engine.js").read_text(encoding="utf-8")
CENAS = [sc for ch in ROT["chapters"] for sc in ch["scenes"]]
CENA = {sc["id"]: sc for sc in CENAS}


def Hb(b: int) -> float:
    """Espelho da altura da caixa no 3D."""
    return max(0.1, 0.1 + (b - 1440) / 60 * 0.42)


def test_24_cena_propria_centro_de_distribuicao_em_codigo_sem_sorteio():
    assert ROT["cena3d"] == "video:redes24" and "window.VIDEO3D.redes24 = M3" in JS
    pecas = set(re.findall(r"'([a-z_]+)'", re.search(r"M3\.PECAS = \[([^\]]+)\]", JS).group(1)))
    assert {sc["params"]["peca"] for sc in CENAS} <= pecas
    assert "Math.random" not in JS and not re.search(r"['\"][^'\"]*\.(glb|gltf|obj)['\"]", JS, re.I)
    for f in ("function galpao()", "function esteira()", "function arco(x, mtu)", "function cortador()", "function muro()", "function caixa()"):
        assert f in JS, f
    assert "M3.auditoria = function" in JS


def test_24_cada_cena_tem_plano_de_camera_e_diagrama_no_motor():
    for cena in CENAS:
        assert f"case '{cena['id']}'" in JS, f"cena {cena['id']} sem plano de câmera"
    tipos = {sc["params"]["tipo"] for sc in CENAS if sc["template"] == "diagrama"}
    assert tipos == {"mtu_tamanho", "mtu_maior", "mtu_df", "mtu_sintoma", "mtu_teste_ping", "mtu_28", "mtu_desce", "mtu_resumo"}
    for t in tipos:
        assert f"'{t}'" in ENG, t


def test_24_gancho_dramatico_e_o_teste_prometido_e_cumprido():
    g, te = CENA["gancho"], CENA["teste"]
    assert g["text"].startswith("Ping funciona e o site não abre?! E agora?!") and "fica até o final" in g["text"].lower()
    assert len(g["text"].split()) <= 22 and g["pausa_max"] <= 0.2 and "teste de ping" in g["text"]
    assert te["text"].startswith("O teste prometido") and te["params"]["title"] == "O teste prometido"
    assert "Corporate" in ROT["trilha"]["titulo"]


def test_24_gabarito_1500_passa_no_1500_trava_no_1492_e_1464_mais_28_passa():
    """A regra visual tem que bater com a conta: caixa de 1500 cabe no arco de 1500 e não no de 1492; 1464 + 28 = 1492
    cabe no de 1492; 1472 + 28 e 1468 + 28 não cabem."""
    assert "const Hb = (b) => Math.max(0.1, 0.1 + (b - 1440) / 60 * 0.42);" in JS
    assert "const VAO = { [ARCO1]: Hb(1500) + 0.012, [ARCO2]: Hb(1492) + 0.012 };" in JS
    v1500, v1492 = Hb(1500) + 0.012, Hb(1492) + 0.012
    assert Hb(1500) <= v1500 and Hb(1500) > v1492 and Hb(1464 + 28) <= v1492
    assert Hb(1472 + 28) > v1492 and Hb(1468 + 28) > v1492
    assert "[1472, 1468, 1464][etapa]" in JS and "'1464 + 28 = 1492'" in JS and "'1472 + 28 = 1500'" in JS


def test_24_df_para_e_o_aviso_volta_e_no_buraco_negro_o_aviso_some():
    assert "bota(r.x, 1500, { df: true, tag: '1500 · não fragmentar', cor: '#ff5a4d' });" in JS
    assert "avisoVolta((f - tp - 0.3) / 1.6, id === 'buraco');" in JS
    assert "if (id === 'buraco') { MURO.visible = true;" in JS
    assert "'> ping 203.0.113.10 -f -l 1472'" in JS and "Tx('ping 203.0.113.10 -f -l 1472'" in ENG


def test_24_enquadramentos_corrigidos_nos_prints():
    """Prints 1 e 2 (10/12): telas do notebook cortadas; estantes altas atrás dos títulos; placas do chão cortadas na
    borda; colunas enormes no quadro; muro e aviso no alto, atrás do título."""
    assert "case 'gancho': return mistura(NB(0.86, -0.03), NB(0.82, -0.03), s);" in JS
    assert "m(new THREE.BoxGeometry(0.06, 1.3, 0.06), std(0x2a5aa8), x, 0.65, z, g)" in JS and "0, -4.8); CENA.add(g)" in JS
    assert "M3._placas.forEach(o => { o.visible = ['sintoma', 'resumo', 'proximo_ep', 'df'].includes(id); });" in JS
    assert "MURO.position.set(FW, 1.5, 0);" in JS and "XIS.position.set(FW, 1.95, 0);" in JS


def test_24_legenda_e_titulo_com_prefixo_da_serie():
    assert ROT["publicacao"]["tiktok"]["legenda"].startswith("Redes na Prática #24 | Ping funciona e o site não abre?!")
    assert ROT["publicacao"]["youtube"]["titulo"] == "Redes na Prática #24 | MTU: o pacote que não passa"
    assert len(ROT["publicacao"]["youtube"]["tags"]) >= 15
