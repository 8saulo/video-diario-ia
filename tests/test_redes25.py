"""Episódio #25 (Loop de rede e STP): a loja em corte em 3D (switches nos racks, cabos nas canaletas, quadros como
luzes nos cabos) e os diagramas loop_*/stp_* (10/12; refeita no mesmo dia a pedido do usuário)."""
from __future__ import annotations

import json
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
ARQ = next(p for p in (RAIZ / "roteiros" / "redes_ep25.json", RAIZ / "roteiros" / "rascunhos" / "redes_ep25.json") if p.exists())
ROT = json.loads(ARQ.read_text(encoding="utf-8"))
JS = (RAIZ / "engine" / "videos" / "redes25.js").read_text(encoding="utf-8")
ENG = (RAIZ / "engine" / "engine.js").read_text(encoding="utf-8")
CENAS = [sc for ch in ROT["chapters"] for sc in ch["scenes"]]
CENA = {sc["id"]: sc for sc in CENAS}


def test_25_cena_propria_maquete_em_codigo_sem_sorteio():
    assert ROT["cena3d"] == "video:redes25" and "window.VIDEO3D.redes25 = M3" in JS
    pecas = set(re.findall(r"'([a-z_]+)'", re.search(r"M3\.PECAS = \[([^\]]+)\]", JS).group(1)))
    assert {sc["params"]["peca"] for sc in CENAS} <= pecas
    assert "Math.random" not in JS and not re.search(r"['\"][^'\"]*\.(glb|gltf|obj)['\"]", JS, re.I)
    for f in ("function sala()", "function moveis()", "function equipe()", "function estacao(k)", "function trilhos()", "function cancela()", "function coroa()", "function caboLoop()"):
        assert f in JS, f
    assert "M3.auditoria = function" in JS


def test_25_cada_cena_tem_plano_de_camera_e_diagrama_no_motor():
    for cena in CENAS:
        assert f"case '{cena['id']}'" in JS, f"cena {cena['id']} sem plano de câmera"
    tipos = {sc["params"]["tipo"] for sc in CENAS if sc["template"] == "diagrama"}
    assert tipos == {"loop_cabo", "loop_broadcast", "loop_sem_ttl", "loop_tabela_mac", "stp_raiz", "stp_reserva", "stp_bpdu_guard", "loop_resumo"}
    for t in tipos:
        assert f"'{t}'" in ENG, t


def test_25_gancho_dramatico_e_o_jeito_prometido_e_cumprido():
    g, c = CENA["gancho"], CENA["campo"]
    assert g["text"].startswith("Todos os LEDs piscando e a rede parou?! E agora?!") and "fica até o final" in g["text"].lower()
    assert len(g["text"].split()) <= 22 and g["pausa_max"] <= 0.2 and "cabo culpado" in g["text"]
    assert c["text"].startswith("O jeito prometido") and c["params"]["eyebrow"] == "O jeito prometido"
    assert "um cabo por vez" in c["text"] and "Corporate" in ROT["trilha"]["titulo"]


def test_25_stp_bloqueia_b_c_e_libera_quando_a_b_cai():
    """A cancela (porta bloqueada) fica no trilho B–C, o que fecharia o loop; quando o A–B cai, ela sobe e o caminho
    passa por C; a raiz (coroa) é o SW-A."""
    assert "g.position.copy(SEG.BC.mid)" in JS and "COROA.position.copy(P.A)" in JS
    assert "quebra = lt > d * 0.3; stp = !quebra; raiz = true;" in JS
    assert "CANCELA.position.y = stp ? 0.065 : 0.1; CANCELA.rotation.y = (stp ? 0 : 1.25);" in JS
    assert "CAM.ciclo.add(SEG.AB.c); CAM.ciclo.add(SEG.BC.c);" in JS   # o ciclo do loop passa pelo cabo a mais


def test_25_broadcast_se_multiplica_e_o_cabo_do_cliente_sai_no_campo():
    assert "n = Math.min(12, 1 << Math.min(3, voltas))" in JS
    assert "laco = lt < d * 0.55;" in JS and "CABO_LOOP.visible = id === 'campo' ? laco : ['gancho', 'tempestade'].includes(id);" in JS
    assert "Tx('PC do caixa → porta 2'" in ENG


def test_25_loja_em_corte_no_lugar_do_campo_aberto():
    """Pedido do usuário (10/12): nada de roteador no meio do campo; cenário novo e de mais qualidade: uma loja em corte
    com sala do servidor, loja e escritório, switches de verdade nos racks, cabos nas canaletas e a equipe trabalhando."""
    assert "ConeGeometry(0.1, 0.26, 10)" not in JS and "feltro" not in JS
    assert "['SERVIDOR', -2.0, -0.85], ['LOJA', -1.0, 1.55], ['ESCRITÓRIO', 1.7, 1.55]" in JS
    assert "rack(P.A, 1.35); rack(P.C, 1.35);" in JS and "function frontalSw(cli)" in JS
    assert "function pessoa(o)" in JS and "M3._pessoas = P0.map" in JS
    assert "canaletas brancas nos trechos do rodapé" in JS and "PCT.desenha(semRede ? 'x' : 'ok'" in JS
    # quadro da cena inteira: a loja entre o título e a legenda, e embaixo do painel nos diagramas
    assert "const TEXTO = { pos: V(0, 10.2, 9.8), alvo: V(0, 0.5, 0.6) };" in JS and "const DIAG = { pos: V(0, 9.4, 8.4), alvo: V(0, 1.4, -0.7) };" in JS


def test_25_legenda_e_titulo_com_prefixo_da_serie():
    assert ROT["publicacao"]["tiktok"]["legenda"].startswith("Redes na Prática #25 | Todos os LEDs piscando e a rede parou?!")
    assert ROT["publicacao"]["youtube"]["titulo"] == "Redes na Prática #25 | Loop de rede e STP"
    assert len(ROT["publicacao"]["youtube"]["tags"]) >= 15


def test_25_loja_dentro_de_predio_numa_rua_comercial():
    """Pedido do usuário (10/12): a loja flutuava num vazio. Agora fica num prédio comercial (casca com letreiro) numa
    quadra da cidade, com vizinhos de parede com parede; o gancho começa com a fachada fechada e abre para o corte."""
    assert "MU.bairro({" in JS and "CASCA = MU.casca({ x0: XE - 0.12, x1: XD + 0.12" in JS and "'LOJA'" in JS
    assert "vizinhos de parede com parede" in JS and "S.background" not in JS and "PlaneGeometry(40, 40)" not in JS
    assert "const ab = id === 'gancho' ? clamp((lt / d - 0.2) / 0.35) : 1; window.MUNDO.abre(CASCA, ab);" in JS


def test_25_uplink_do_switch_do_cliente_entra_de_frente_sem_atravessar():
    """Pedido do usuário (10/12): o cabo cinza atravessava o switch de 5 portas por trás até a porta da frente.
    Agora contorna o switch pela esquerda e entra de frente na porta 1."""
    assert "V(P.D.x, 0.76, P.D.z - 0.3), porta('D', 0)]" not in JS
    assert "V(P.D.x - 0.24, P.D.y + 0.012, P.D.z + 0.2), V(P.D.x - 0.098, P.D.y + 0.03, P.D.z + 0.2)" in JS
