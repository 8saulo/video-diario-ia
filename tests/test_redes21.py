"""Episódio #21 (PPPoE: o login do cliente): datacenter do provedor em 3D, o caminho do login e os diagramas pppoe_*
(10/12)."""
from __future__ import annotations

import json
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
ARQ = next(p for p in (RAIZ / "roteiros" / "redes_ep21.json", RAIZ / "roteiros" / "rascunhos" / "redes_ep21.json") if p.exists())
ROT = json.loads(ARQ.read_text(encoding="utf-8"))
JS = (RAIZ / "engine" / "videos" / "redes21.js").read_text(encoding="utf-8")
ENG = (RAIZ / "engine" / "engine.js").read_text(encoding="utf-8")
CENAS = [sc for ch in ROT["chapters"] for sc in ch["scenes"]]
CENA = {sc["id"]: sc for sc in CENAS}


def test_21_cena_propria_datacenter_em_codigo_sem_sorteio():
    assert ROT["cena3d"] == "video:redes21" and "window.VIDEO3D.redes21 = M3" in JS
    pecas = set(re.findall(r"'([a-z_]+)'", re.search(r"M3\.PECAS = \[([^\]]+)\]", JS).group(1)))
    assert {sc["params"]["peca"] for sc in CENAS} <= pecas
    assert "Math.random" not in JS and not re.search(r"['\"][^'\"]*\.(glb|gltf|obj)['\"]", JS, re.I)
    for f in ("function racks()", "function bancada()", "function calha()", "function caixote()", "function rota(pts, raio)"):
        assert f in JS, f
    assert "M3.auditoria = function" in JS and "cabo_x_peca" in JS


def test_21_cada_cena_tem_plano_de_camera_e_diagrama_no_motor():
    for cena in CENAS:
        assert f"case '{cena['id']}'" in JS, f"cena {cena['id']} sem plano de câmera"
    tipos = {sc["params"]["tipo"] for sc in CENAS if sc["template"] == "diagrama"}
    assert tipos == {"pppoe_descoberta", "pppoe_autentica", "pppoe_ip", "pppoe_erro_senha", "pppoe_erro_vlan", "pppoe_cabecalho", "pppoe_mtu_sintoma", "pppoe_resumo"}
    for t in tipos:
        assert f"'{t}'" in ENG, t


def test_21_gancho_dramatico_e_a_dica_cumpre_os_tres_itens():
    g, d = CENA["gancho"], CENA["dica"]
    assert g["text"].startswith("Fibra boa e o roteador não conecta?! E agora?!") and "fica até o final" in g["text"].lower()
    assert len(g["text"].split()) <= 22 and g["pausa_max"] <= 0.2 and "três itens" in g["text"]
    assert "espantado" in g["emocao"] and "animado" in g["emocao"]
    assert d["text"].startswith("Os três itens prometidos") and all(k in d["text"] for k in ("usuário", "VLAN", "MTU"))
    assert "Corporate" in ROT["trilha"]["titulo"]


def test_21_caminho_do_login_e_onde_cada_erro_para():
    """Descoberta vai do roteador ao concentrador; a autenticação vai do concentrador ao servidor (verde aceita,
    vermelho recusa); VLAN errada morre na OLT e o concentrador nunca vê."""
    assert "CAM_RT_BNG = rota(" in JS and "CAM_BNG_RAD = rota(" in JS and "CAM_RT_OLT = rota(" in JS
    assert "rad = f > 0.5 ? VERDE : null; nb = 'login';" in JS and "rad = f > 0.5 ? VERMELHO : null; nb = 'log_senha';" in JS
    assert "voa(CAM_RT_OLT, Math.min(1, f * 1.25), CIANO, 0.11);" in JS
    assert "'PPP: falha de autenticação'" in JS and "'PPPoE: sem resposta (timeout)'" in JS


def test_21_mtu_1492_coerente_na_tela_no_caixote_e_no_diagrama():
    assert "campo(q, 430, 'MTU', '1492');" in JS and "'1492 + 8 = 1500'" in JS
    assert "Tx('1500 − 8 = 1492'" in ENG
    assert "mil quatrocentos e noventa e dois" in CENA["mtu"]["text"] and "oito bytes" in CENA["por_que_mtu"]["text"]


def test_21_enquadramentos_corrigidos_nos_prints():
    """Prints 1 a 3 (10/12): datacenter todo preto; ONU e roteador cortados na borda no gancho; o X da VLAN subia até o
    selo do topo; a calha amarela cruzava o título do próximo episódio; o caixote do MTU ficava atrás do painel e a
    etiqueta cortava na borda."""
    assert "HemisphereLight(0xdce8ff, 0x30343c, 1.6)" in JS and "std(0x1b1f25, { metalness: 0.4, roughness: 0.55 })" in JS and "map: f.t, roughness: 0.45" in JS
    assert "const RT_FRENTE = { pos: V(-0.15, 1.42, 2.4)" in JS
    assert "XIS.position.set(-0.82, 1.0, OLT.z);" in JS
    assert "M3._alto.forEach(o => { o.visible = !(close || id === 'proximo_ep'); });" in JS
    assert "g.position.set(-0.15, MESA_Y + 0.2, 1.42); g.scale.setScalar(0.6);" in JS


def test_21_legenda_e_titulo_com_prefixo_da_serie():
    assert ROT["publicacao"]["tiktok"]["legenda"].startswith("Redes na Prática #21 | Fibra boa e o roteador não conecta?!")
    assert ROT["publicacao"]["youtube"]["titulo"] == "Redes na Prática #21 | PPPoE: o login do cliente"
    assert len(ROT["publicacao"]["youtube"]["tags"]) >= 15


def test_21_equipamentos_de_verdade_com_cabos_nos_organizadores():
    """Pedido do usuário (10/12): no lugar do painel falso com LED, equipamentos bonitos (switch, patch panel, OLT com
    placas PON, concentrador, servidores, DIO) com cordões ópticos e cabos de rede passando pelos organizadores."""
    assert "function frontal(tipo, nU, sem)" in JS and "function juntaGeo(lista)" in JS
    for t in ("'switch'", "'patch'", "'servidor'", "'olt'", "'roteador'", "'dio'"):
        assert f"tipo === {t}" in JS, t
    assert "const organizador = (y) =>" in JS and "TubeGeometry" in JS
    # fibra (amarela / água, fina) e rede (azul, cinza, amarelo) saem das portas e vão para a lateral
    assert "0xf0c419 : 0x6fd6e0" in JS and "[0x2f6fe0, 0x8e959e, 0xf0c419, 0x2f6fe0]" in JS
    assert "if (y + h > RACK.h - 0.2) return;" in JS
