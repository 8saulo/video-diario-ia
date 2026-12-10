"""Episódio #27 (OSPF e o custo do enlace): pátio dos canos em 3D (tanques = roteadores, mostrador = custo) e os
diagramas ospf_* (10/12)."""
from __future__ import annotations

import json
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
ARQ = next(p for p in (RAIZ / "roteiros" / "redes_ep27.json", RAIZ / "roteiros" / "rascunhos" / "redes_ep27.json") if p.exists())
ROT = json.loads(ARQ.read_text(encoding="utf-8"))
JS = (RAIZ / "engine" / "videos" / "redes27.js").read_text(encoding="utf-8")
ENG = (RAIZ / "engine" / "engine.js").read_text(encoding="utf-8")
CENAS = [sc for ch in ROT["chapters"] for sc in ch["scenes"]]
CENA = {sc["id"]: sc for sc in CENAS}


def test_27_cena_propria_sala_de_equipamentos_em_codigo_sem_sorteio():
    assert ROT["cena3d"] == "video:redes27" and "window.VIDEO3D.redes27 = M3" in JS
    pecas = set(re.findall(r"'([a-z_]+)'", re.search(r"M3\.PECAS = \[([^\]]+)\]", JS).group(1)))
    assert {sc["params"]["peca"] for sc in CENAS} <= pecas
    assert "Math.random" not in JS and not re.search(r"['\"][^'\"]*\.(glb|gltf|obj)['\"]", JS, re.I)
    for f in ("function sala()", "function frente(tipo, w, h)", "function tanque(n, p)", "function canos()", "function contador(n, p)", "function painel()", "M3.auditoria = function"):
        assert f in JS, f


def test_27_cada_cena_tem_plano_de_camera_e_diagrama_no_motor():
    ordem = re.search(r"const ORDEM = \[([^\]]+)\]", JS).group(1)
    assert re.findall(r"'([a-z_]+)'", ordem) == [sc["id"] for sc in CENAS]
    tipos = {sc["params"]["tipo"] for sc in CENAS if sc["template"] == "diagrama"}
    assert tipos == {"ospf_custo_soma", "ospf_formula", "ospf_ref_100", "ospf_empate", "ospf_ref_100g", "ospf_custo_manual", "ospf_ecmp", "ospf_resumo"}
    for t in tipos:
        assert f"'{t}'" in ENG, t


def test_27_gancho_dramatico_e_o_ajuste_prometido_e_cumprido():
    g, c = CENA["gancho"], CENA["correcao"]
    assert g["text"].startswith("Tudo passando no cabo de um giga e o de dez parado?! E agora?!") and "fica até o final" in g["text"].lower()
    assert len(g["text"].split()) <= 22 and g["pausa_max"] <= 0.2 and "ajuste" in g["text"]
    assert c["text"].startswith("O ajuste prometido") and c["params"]["title"] == "O ajuste prometido"
    assert "Corporate" in ROT["trilha"]["titulo"] and not re.search(r"\d", " ".join(sc["text"] for sc in CENAS))


def test_27_custos_da_cena_batem_com_a_formula_do_ospf():
    """custo = referência ÷ banda, nunca abaixo de 1. Ref 100M: 1G e 10G dão 1 (empate e o fino vence, 1 contra 1+1);
    ref 100G: 1G dá 100 e 10G dá 10 (via R3: 20 vence 100)."""
    custo = lambda ref, banda: max(1, ref // banda)
    m = re.search(r"const CUSTO = \{ padrao: \{ grosso: (\d+), fino: (\d+) \}, novo: \{ grosso: (\d+), fino: (\d+) \}", JS)
    g0, f0, g1, f1 = map(int, m.groups())
    assert (g0, f0) == (custo(100, 10_000), custo(100, 1_000)) == (1, 1)
    assert (g1, f1) == (custo(100_000, 10_000), custo(100_000, 1_000)) == (10, 100)
    assert 2 * g0 > f0 and 2 * g1 < f1
    assert "manual: { grosso: 10, fino: 200 }, ecmp: { grosso: 10, fino: 20 }" in JS


def test_27_fluxo_so_no_caminho_de_menor_soma():
    assert "vai = somaG < somaF ? 'grosso' : somaF < somaG ? 'fino' : 'os dois'" in JS
    assert "if (vai !== 'fino') { flui(CANOS.g1" in JS and "if (vai !== 'grosso') flui(CANOS.f" in JS
    assert "if (id === 'correcao') fase = lt > quando(seg, 'cem') ? 'novo' : 'padrao';" in JS


def test_27_enquadramentos_corrigidos_nos_prints():
    """Prints 1 a 4 (10/12): R1/R2 cortavam nas bordas, galpões atrás do título, painel cortado nos planos largos e
    o cano fino sob a legenda."""
    assert "const R1 = V(-1.4, 0, 0.3), R2 = V(1.4, 0, 0.3), R3 = V(0, 0, -1.2);" in JS
    assert "M3._fundo.forEach(o => { o.visible = false; });" in JS and "M3._painelG.visible = close;" in JS
    assert "const LARGO = { pos: V(0, 5.6, 8.4), alvo: V(0, 1.55, -0.3) };" in JS   # sala inteira entre título e legenda (10/12)
    assert "const DIAG = { pos: V(0, 5.9, 8.4), alvo: V(0, 2.6, -0.3) };" in JS


def test_27_legenda_e_titulo_com_prefixo_da_serie():
    assert ROT["publicacao"]["tiktok"]["legenda"].startswith("Redes na Prática #27 | Tudo no cabo de 1 giga e o de 10 parado")
    assert ROT["publicacao"]["youtube"]["titulo"] == "Redes na Prática #27 | OSPF e o custo do enlace"
    assert len(ROT["publicacao"]["youtube"]["tags"]) >= 15


def test_27_sala_de_equipamentos_com_fibra_na_eletrocalha_e_cobre_no_piso():
    """Pedido do usuário (10/12): cenário novo no lugar do pátio de canos. Racks com os roteadores de verdade; 10G é
    fibra (aqua) pela eletrocalha aramada, 1G é cobre (laranja) pela canaleta do piso; sem cano nem volante."""
    assert "VOLANTE" not in JS and "cano fino" not in JS and "CylinderGeometry(0.5, 0.5, 0.9" not in JS
    assert "const fibra = std(0x2ad4d0" in JS and "cobre = std(0xff8a2a" in JS
    assert "eletrocalha aramada" in JS and "['10G fibra'" in JS and "['1G cobre'" in JS
    assert "porta.rotation.y = -1.9" in JS and "q.fillText(c < 2 ? '10G' : '1G'" in JS



def test_27_explica_o_custo_antes_da_pegadinha_e_legendas_para_leigo():
    """Pedido do usuário (10/12): 'Tráfego no de 1' e 'Todos com custo 1' só quem fez o vídeo entende; primeiro explicar
    o que é o custo. A cena o_que (logo depois do gancho) explica OSPF e custo; o empate vira 'Rápido e lento com o
    mesmo custo'; o efeito mostra a conta (um contra um mais um)."""
    ordem = [sc["id"] for sc in CENAS]
    assert ordem[:3] == ["gancho", "o_que", "custo"] and ordem.index("o_que") < ordem.index("empate")
    assert "o protocolo" in CENA["o_que"]["text"] and "nota" in CENA["o_que"]["text"] and "Quanto menor, melhor" in CENA["o_que"]["text"]
    assert CENA["gancho"]["params"]["text"] == "Link rápido sem uso?! E agora?"
    assert CENA["empate"]["params"]["text"] == "Rápido e lento com o mesmo custo"
    assert "um mais um, dois" in CENA["efeito"]["text"] and "dez mais dez, vinte" in CENA["custo"]["text"]
    for sc in CENAS:
        assert "Tráfego no de" not in sc["params"].get("text", "") and "Todos com custo" not in sc["params"].get("text", "")
    assert "if (id === 'o_que' || id === 'custo') fase = 'novo';" in JS   # mostradores batem com o exemplo (10 + 10 contra 100)


def test_27_sala_dentro_de_um_pop_na_cidade_sem_piso_quadriculado():
    """Pedido do usuário (10/12): chão cinza quadriculado num vazio. Agora a sala fica num POP (prédio com placa) numa
    quadra da cidade, com piso antiestático de placas grandes, faixa de segurança, ar-condicionado de precisão e
    extintor; o gancho mostra o prédio fechado na rua e abre em corte."""
    assert "MU.bairro({" in JS and "MU.casca({" in JS and "'POP'" in JS and "S.background" not in JS
    assert "#c9ccd2" not in JS and "piso elevado antiestático" in JS and "ar-condicionado de precisão" in JS
    assert "window.MUNDO.abre(CASCA, ab);" in JS
