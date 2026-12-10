"""Episódio #23 (IPv6 sem medo): rodovia dos endereços em 3D, a placa que encurta o endereço e os diagramas v6_*
(10/12)."""
from __future__ import annotations

import json
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
ARQ = next(p for p in (RAIZ / "roteiros" / "redes_ep23.json", RAIZ / "roteiros" / "rascunhos" / "redes_ep23.json") if p.exists())
ROT = json.loads(ARQ.read_text(encoding="utf-8"))
JS = (RAIZ / "engine" / "videos" / "redes23.js").read_text(encoding="utf-8")
ENG = (RAIZ / "engine" / "engine.js").read_text(encoding="utf-8")
CENAS = [sc for ch in ROT["chapters"] for sc in ch["scenes"]]
CENA = {sc["id"]: sc for sc in CENAS}


def test_23_cena_propria_rodovia_em_codigo_sem_sorteio():
    assert ROT["cena3d"] == "video:redes23" and "window.VIDEO3D.redes23 = M3" in JS
    pecas = set(re.findall(r"'([a-z_]+)'", re.search(r"M3\.PECAS = \[([^\]]+)\]", JS).group(1)))
    assert {sc["params"]["peca"] for sc in CENAS} <= pecas
    assert "Math.random" not in JS and not re.search(r"['\"][^'\"]*\.(glb|gltf|obj)['\"]", JS, re.I)
    for f in ("function estrada()", "function portico()", "function cabine()", "function casa()", "function placa(k, modo)", "function caminhos()"):
        assert f in JS, f
    assert "M3.auditoria = function" in JS


def test_23_cada_cena_tem_plano_de_camera_e_diagrama_no_motor():
    for cena in CENAS:
        assert f"case '{cena['id']}'" in JS, f"cena {cena['id']} sem plano de câmera"
    tipos = {sc["params"]["tipo"] for sc in CENAS if sc["template"] == "diagrama"}
    assert tipos == {"v6_tamanho", "v6_quantidade", "v6_escrita", "v6_prefixo", "v6_delegacao", "v6_sem_nat", "v6_pilha_dupla", "v6_resumo"}
    for t in tipos:
        assert f"'{t}'" in ENG, t


def test_23_gancho_dramatico_e_o_truque_prometido_e_cumprido():
    g, e = CENA["gancho"], CENA["escrita"]
    assert g["text"].startswith("Endereço gigante, cheio de letras, no roteador?! E agora?!") and "fica até o final" in g["text"].lower()
    assert len(g["text"].split()) <= 22 and g["pausa_max"] <= 0.2 and "truque" in g["text"]
    assert e["text"].startswith("O truque prometido") and e["params"]["title"] == "O truque prometido"
    assert "dois-pontos duplo" in e["text"] and "Corporate" in ROT["trilha"]["titulo"]


def test_23_endereco_de_documentacao_e_a_forma_curta_correta():
    """A placa usa o prefixo de documentação 2001:db8::/32; a forma curta do diagrama bate com a regra (zeros à
    esquerda somem e os três blocos de zero viram ::)."""
    end = ["2001", "0db8", "00a1", "0042", "0000", "0000", "0000", "0020"]
    assert "const END = [" + ", ".join(f"'{b}'" for b in end) + "];" in JS
    curto = ":".join(b.lstrip("0") or "0" for b in end[:4]) + "::" + end[7].lstrip("0")
    assert curto == "2001:db8:a1:42::20"
    assert f"Tx('{curto}'" in ENG and "const PREFIXO = '2001:db8:a1:42';" in JS
    for ip in re.findall(r"\b[0-9a-f]{1,4}(?::[0-9a-f]{0,4}){2,7}\b", JS):
        assert ip.startswith("2001:db8") or ip.startswith("2001:0db8"), ip


def test_23_placa_encurta_so_no_truque_e_fica_curta_depois():
    assert "const k = ie < iE ? 0 : ie > iE ? 1 : ease(clamp((lt - quando(seg, 'zeros')) / 1.6));" in JS
    assert "[4, 5, 6].forEach(i => { TILES[i].scale.x = Math.max(0.001, 1 - k); TILES[i].material.opacity = 1 - k; });" in JS
    assert "DUPLO.material.opacity = k;" in JS


def test_23_ipv4_troca_no_nat_ipv6_sai_com_o_proprio_endereco_e_o_firewall_barra_de_fora():
    assert "g * 0.5 < CAM.uNat ? '192.168.1.20' : '203.0.113.7'" in JS
    assert "carro(CAM.sai6, f * 0.5, C6, id === 'sem_nat' ? dev(0) : null, '#19c3ff');" in JS
    assert "carro(CAM.entra6, Math.max(u, CAM.uCancela * 0.75), C6, 'de fora, sem pedido', '#ff5a4d');" in JS


def test_23_enquadramentos_corrigidos_nos_prints():
    """Prints 1 e 2 (10/12): a placa do pórtico ficava atrás do título no 'quanto' e no próximo ep; a placa cortava nos
    lados nos closes; paredes da casa tapavam os aparelhos; painel sobreposto à TV; pedágio do NAT na legenda."""
    assert "case 'quanto': return mistura({ pos: V(0.2, 1.4, -4.6)" in JS
    assert "case 'escrita': return mistura(PLACA(12.4, 0.3), PLACA(12.0, 0.3), s);" in JS
    assert "st.position.set(4.75, 0, 0.75);" in JS and "['TV', '::b', V(4.0, 0, 0.6)]" in JS
    assert "M3._cabine.visible = !closePlaca;" in JS


def test_23_legenda_e_titulo_com_prefixo_da_serie():
    assert ROT["publicacao"]["tiktok"]["legenda"].startswith("Redes na Prática #23 | Endereço gigante, cheio de letras, no roteador?!")
    assert ROT["publicacao"]["youtube"]["titulo"] == "Redes na Prática #23 | IPv6 sem medo"
    assert len(ROT["publicacao"]["youtube"]["tags"]) >= 15
