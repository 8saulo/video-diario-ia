"""Episódio #11 (VLAN na prática): centro de triagem de quadros e os diagramas vlan_* (05/12)."""
from __future__ import annotations

import json
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
ARQ = next(p for p in (RAIZ / "roteiros" / "redes_ep11.json", RAIZ / "roteiros" / "rascunhos" / "redes_ep11.json") if p.exists())
ROT = json.loads(ARQ.read_text(encoding="utf-8"))
JS = (RAIZ / "engine" / "videos" / "redes11.js").read_text(encoding="utf-8")
ENG = (RAIZ / "engine" / "engine.js").read_text(encoding="utf-8")
CENAS = [sc for ch in ROT["chapters"] for sc in ch["scenes"]]
POR_ID = {sc["id"]: sc for sc in CENAS}


def test_11_cena_propria_em_codigo_e_sem_sorteio():
    assert ROT["cena3d"] == "video:redes11" and "window.VIDEO3D.redes11 = M3" in JS
    pecas = set(re.findall(r"'([a-z_]+)'", re.search(r"M3\.PECAS = \[([^\]]+)\]", JS).group(1)))
    assert {sc["params"]["peca"] for sc in CENAS} <= pecas
    assert "Math.random" not in JS and not re.search(r"\.(glb|gltf|obj)\b", JS, re.I)
    assert "M3.colisao = { solidos: M3._solidos, moveis: M3._moveis }" in JS, "caixas nas esteiras contra switch/prédios/OLT"


def test_11_cada_cena_tem_plano_de_camera_e_diagrama_no_motor():
    for cena in CENAS:
        assert f"case '{cena['id']}'" in JS, f"cena {cena['id']} sem plano de câmera"
    tipos = {sc["params"]["tipo"] for sc in CENAS if sc["template"] == "diagrama"}
    assert tipos == {"vlan_tag", "vlan_ids", "vlan_nativa", "vlan_servicos", "vlan_broadcast", "vlan_resumo"}
    for t in tipos:
        assert f"tipo === '{t}'" in ENG, t


def test_11_access_sem_etiqueta_trunk_com_etiqueta_e_nativa_sem():
    """Esteiras access levam caixas sem etiqueta; no trunk a etiqueta entra embaixo do braço; 1 em 7 vai sem (nativa)."""
    assert "c.set(0); M3._moveis.push(c.g)" in JS
    assert "o.c.set(x > BRACO_X ? v : 0)" in JS
    assert "c === 6 ? 0 :" in JS


def test_11_numeros_e_servicos_coerentes():
    """IDs 1 a 4094, tag de 4 bytes e o mesmo plano (100 internet, 200 telefone, 300 TV) no texto, no 3D e no 2D."""
    texto = " ".join(sc["text"] for sc in CENAS).lower()
    assert "quatro mil e noventa e quatro" in texto and "quatro bytes" in texto
    assert "LANES = [[-7.5, 100], [-4.5, 100], [-1.5, 200], [1.5, 200], [4.5, 300], [7.5, 300]]" in JS
    assert "[100, 'internet'" in ENG and "[200, 'telefone'" in ENG and "[300, 'TV'" in ENG
    prov = POR_ID["provedor"]["text"].lower()
    assert "concentrador" in prov and "central de voz" in prov and "servidor de vídeo" in prov
    assert "gerência" not in prov, "o 3D e o diagrama mostram três serviços; a fala também"


def test_11_vlan_errada_e_conferida_no_tempo_da_fala():
    """Na casa do cliente a tela mostra VLAN 101 e 'sem IP' (caixas recusadas no cesto); depois de 'confira' vira 100."""
    assert "lt > quando(seg, 'confira') + 0.6" in JS
    assert "certo ? '100' : '101'" in JS and "'sem IP'" in JS
    assert "confira" in POR_ID["conferir"]["text"].lower()


def test_11_rotulos_e_mini_esteira_na_escala_da_mesa():
    """Prévia 1: rótulo do 802.1Q cobria a tela e a mini esteira da casa tinha pernas de 84 cm atravessando a mesa."""
    alt = float(re.search(r"etiqueta\('etiqueta 802\.1Q · 4 bytes', '[^']+', ([\d.]+)", JS).group(1))
    assert alt <= 0.15
    assert "esteira(-0.75, 0.12" not in JS


def test_11_rotulos_access_e_trunk_presos_abaixo_do_titulo():
    """Prévia: a câmera passeava e 'access'/'trunk' saíam cortados da tela; quem assiste sem som precisa ler."""
    assert "const fixo = id === 'access' ? M3._et.access : id === 'trunk' ? M3._et.trunk : null;" in JS
    assert "fixo.position.copy(C.localToWorld(V(0, 0.08 * hv, -dist)))" in JS
