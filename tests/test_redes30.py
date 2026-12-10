"""Episódio #30 (Checklist da visita técnica, o último da série): a casa do #29 com a visita passo a passo — poste com a
CTO e escada, drop até a ONU, o técnico indo de passo em passo — e os diagramas check_* (10/12)."""
from __future__ import annotations

import json
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
ARQ = next(p for p in (RAIZ / "roteiros" / "redes_ep30.json", RAIZ / "roteiros" / "rascunhos" / "redes_ep30.json") if p.exists())
ROT = json.loads(ARQ.read_text(encoding="utf-8"))
JS = (RAIZ / "engine" / "videos" / "redes30.js").read_text(encoding="utf-8")
ENG = (RAIZ / "engine" / "engine.js").read_text(encoding="utf-8")
CENAS = [sc for ch in ROT["chapters"] for sc in ch["scenes"]]
CENA = {sc["id"]: sc for sc in CENAS}


def test_30_cena_propria_visita_em_codigo_sem_sorteio():
    assert ROT["cena3d"] == "video:redes30" and "window.VIDEO3D.redes30 = M3" in JS
    pecas = set(re.findall(r"'([a-z_]+)'", re.search(r"M3\.PECAS = \[([^\]]+)\]", JS).group(1)))
    assert {sc["params"]["peca"] for sc in CENAS} <= pecas
    assert "Math.random" not in JS and not re.search(r"['\"][^'\"]*\.(glb|gltf|obj)['\"]", JS, re.I)
    for f in ("function casa()", "function mundo()", "function poste()", "function drop()", "function onu()", "function tecnico()", "function prancheta()"):
        assert f in JS, f
    assert "M3.auditoria = function" in JS


def test_30_cada_cena_tem_plano_e_passo_do_tecnico_e_diagrama_no_motor():
    ordem = re.findall(r"'([a-z_]+)'", re.search(r"const ORDEM = \[([^\]]+)\]", JS).group(1))
    assert ordem == [sc["id"] for sc in CENAS]
    for sc in CENAS:
        assert f"{sc['id']}: [" in JS, f"técnico sem posição em {sc['id']}"
    tipos = {sc["params"]["tipo"] for sc in CENAS if sc["template"] == "diagrama"}
    assert tipos == {"check_potencia", "check_conectores", "check_drop", "check_onu", "check_roteador", "check_wifi", "check_teste", "check_registro", "check_resumo"}
    for t in tipos:
        assert f"tipo === '{t}'" in ENG, t


def test_30_gancho_no_padrao_da_serie_e_fim_agradece():
    g = CENA["gancho"]
    assert g["text"].startswith("Saiu da visita e o cliente ligou de novo?! E agora?!") and "fica até o final" in g["text"].lower()
    assert len(g["text"].split()) <= 22 and g["pausa_max"] <= 0.2
    assert CENA["resumo"]["text"].startswith("O checklist prometido") and "Obrigado por acompanhar" in CENA["fim"]["text"]
    assert ROT["publicacao"]["tiktok"]["legenda"].startswith("Redes na Prática #30 | Saiu da visita e o cliente ligou de novo?!")
    assert len(ROT["publicacao"]["tiktok"]["hashtags"]) <= 4 and "Corporate" in ROT["trilha"]["titulo"]


def test_30_valores_coerentes_com_o_roteiro():
    """Potência dentro de −15 a −24 dBm em 1490 nm; ONU com PON fixo e LOS apagado; teste 470 no cabo e 180 no Wi-Fi."""
    assert "'−17 dBm na CTO'" in JS and "['−19', '#3dff9a', 90]" in JS and "['1490 nm'" in JS
    assert "LEDS.LOS.material.color.setHex(0x1a1d22)" in JS
    assert "(quem === 'pc' ? 470 : 180)" in JS
    assert "const ITENS = ['potência', 'conectores', 'drop', 'ONU', 'roteador', 'Wi-Fi', 'teste', 'registro'];" in JS
    for t in ("Tx('−15'", "Tx('−24'", "Tx('em 1490 nm'", "Tx('470'", "Tx('180'"):
        assert t in ENG, t


def test_30_planta_2d_no_wifi_com_sinal_medido_nos_comodos():
    assert "const PLANTA = ['wifi'];" in JS and "'quarto −62 dBm'" in JS and "'sala −45 dBm'" in JS
    assert "Tx('−62 dBm'" not in ENG and "['quarto', '−62 dBm', '#ffb020']" in ENG


def test_30_enquadramentos_corrigidos_nos_prints():
    """Prints 1 e 2 (10/12): o poste tampava o drop e a visita ao cliente; a cabeça do técnico tampava o PC no teste."""
    # 10/12 (casa completa no bairro): câmeras pelo lado esquerdo, sem o poste na frente; técnico e cliente lado a lado
    assert "case 'drop': return mistura({ pos: V(-5.6, 5.6, 11.6)" in JS
    assert "case 'orientar': return mistura({ pos: V(-0.1, 1.75, -0.12)" in JS
    assert "teste: [-2.55, 0.1, -0.95, Math.PI * 0.85]" in JS
    # print 3: a etiqueta grande 'roteador' cobria a legenda no passo 5; a planta 2D saía cortada
    assert "M3._rotLbl.visible = kp < 0.5 && id === 'resumo';" in JS and "const TOPO = { pos: V(0, 19.35, -2.19), alvo: V(0, 2.95, -2.2) };" in JS


def test_30_casa_normal_com_telhado_cto_do_06_e_etiqueta_da_onu():
    """Pedido do usuário (10/12): a casa cortada sem telhado e a CTO diferente das melhores. Agora a casa é a casca
    completa no bairro (o telhado só some na planta 2D), a CTO é a do #06 (MUNDO.cto aberta, com splitter, adaptadores
    e sobra de cabo), num poste de concreto do bairro com escada; a etiqueta grande da ONU não tampa mais a ONU."""
    assert "MU.casca({" in JS and "MU.bairro({" in JS and "PC_.telhado.visible = PC_.laje.visible = kp < 0.05" in JS
    assert "MU.cto({ aberta: true })" in JS
    assert "M3._onuLbl.visible = id === 'resumo';" in JS
    assert not re.search(r"//[^\n]*M3\._onuLbl\.visible", JS)   # o comando não pode ficar engolido por um comentário


def test_30_drop_entra_na_parede_logo_abaixo_do_gancho():
    """Pedido do usuário (10/12): a fibra descia pela fachada até o chão do lado de fora. Agora o drop entra na
    parede por uma bucha logo abaixo do gancho e desce por dentro."""
    assert "V(GANCHO.x - 0.05, 0.45, GANCHO.z + 0.03)" not in JS
    assert "entra na parede por uma bucha" in JS and "V(GANCHO.x - 0.05, 1.95, 2.18)" in JS
