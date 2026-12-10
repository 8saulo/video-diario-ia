"""Episódio #15 (DHCP: como o IP chega): sala de estar em 3D, o DORA no ar e os diagramas dhcp_* (09/12)."""
from __future__ import annotations

import json
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
ARQ = next(p for p in (RAIZ / "roteiros" / "redes_ep15.json", RAIZ / "roteiros" / "rascunhos" / "redes_ep15.json") if p.exists())
ROT = json.loads(ARQ.read_text(encoding="utf-8"))
JS = (RAIZ / "engine" / "videos" / "redes15.js").read_text(encoding="utf-8")
JS14 = (RAIZ / "engine" / "videos" / "redes14.js").read_text(encoding="utf-8")
ENG = (RAIZ / "engine" / "engine.js").read_text(encoding="utf-8")
CENAS = [sc for ch in ROT["chapters"] for sc in ch["scenes"]]
CENA = {sc["id"]: sc for sc in CENAS}


def test_15_cena_propria_em_codigo_sem_sorteio_e_diferente_do_14():
    """Cada episódio tem cenário próprio: o #14 foi a mesa do escritório, o #15 é a sala de estar do cliente."""
    assert ROT["cena3d"] == "video:redes15" and "window.VIDEO3D.redes15 = M3" in JS
    pecas = set(re.findall(r"'([a-z_]+)'", re.search(r"M3\.PECAS = \[([^\]]+)\]", JS).group(1)))
    assert {sc["params"]["peca"] for sc in CENAS} <= pecas
    assert "Math.random" not in JS and not re.search(r"['\"][^'\"]*\.(glb|gltf|obj)['\"]", JS, re.I)
    assert "M3.colisao = { solidos: M3._solidos, moveis: M3._moveis }" in JS and "M3.cena = function" in JS
    for peca in ("function sala()", "function rack()", "function onu()", "function televisao()", "function celular()", "function videogame()"):
        assert peca in JS, peca
    assert "function switchOito()" not in JS and "function switchOito()" in JS14


def test_15_cada_cena_tem_plano_de_camera_e_diagrama_no_motor():
    for cena in CENAS:
        assert f"case '{cena['id']}'" in JS, f"cena {cena['id']} sem plano de câmera"
    tipos = {sc["params"]["tipo"] for sc in CENAS if sc["template"] == "diagrama"}
    assert tipos == {"dhcp_discover", "dhcp_offer", "dhcp_request", "dhcp_ack", "dhcp_sem_resposta", "dhcp_dois_servidores", "dhcp_resumo"}
    for t in tipos:
        assert f"'{t}'" in ENG, t


def test_15_dora_broadcast_sai_do_notebook_e_offer_ack_voltam_so_para_ele():
    """Discover e Request são broadcast (onda que alcança a casa toda); Offer e Ack voltam do roteador só para o
    notebook, que passa a mostrar o IP na palavra 'confirma'. A fala diz que o Request vai 'de novo para todos'."""
    assert "if (id === 'discover' || id === 'request') {   // broadcast" in JS and "onda(0, NBc, f," in JS
    assert "voa(A.nb, f * 1.25, VERDE, 0.07);" in JS and "quando(seg, 'confirma')" in JS
    assert "broadcast" in CENA["discover"]["text"] and "de novo para todos" in CENA["request"]["text"]
    assert [m[0] for m in re.findall(r"\['(Discover|Offer|Request|Ack)', '([^']+)'", ENG)][:4] == ["Discover", "Offer", "Request", "Ack"]


def test_15_ips_coerentes_entre_tela_etiquetas_e_diagramas():
    """O notebook recebe 192.168.1.105 (tela, etiqueta e diagramas); sem DHCP fica 169.254 com máscara 255.255.0.0;
    o segundo roteador entrega 10.0.0.x para TV e videogame."""
    for ip in ("192.168.1.105", "169.254.37.112", "10.0.0.12", "10.0.0.13"):
        assert ip in JS, ip
    assert "'255.255.0.0'" in JS and "Tx('resultado: 169.254.x.x'" in ENG
    assert "['notebook', '192.168.1.105', OK, 140]" in ENG and "['TV', '10.0.0.12', AM, 620]" in ENG and "'IP 192.168.1.105 · máscara /24'" in ENG


def test_15_gancho_dramatico_curto_promete_e_a_dica_cumpre():
    """Padrão aprovado no #14: gancho com problema + "E agora?!", no máximo 22 palavras, pausas cortadas e emoção
    forte; a promessa (as quatro mensagens e o comando) é cumprida pelo DORA e pela dica com o ipconfig /renew."""
    g, d = CENA["gancho"], CENA["dica"]
    assert g["text"].startswith("Notebook sem IP?! E agora?!") and "fica até o final" in g["text"].lower()
    assert len(g["text"].split()) <= 22 and g["pausa_max"] <= 0.2
    assert "quatro mensagens" in g["text"] and "comando" in g["text"]
    assert "espantado" in g["emocao"] and "animado" in g["emocao"] and len(g["emocao"]) <= 60
    assert d["text"].startswith("O comando prometido") and "barra renew" in d["text"] and d["params"]["text"] == "ipconfig /renew"
    assert "Corporate" in ROT["trilha"]["titulo"] and ROT["trilha"]["licenca"] in ("CC BY 3.0", "CC0")


def test_15_closes_na_tela_sem_nada_na_frente_e_dora_sem_etiquetas_na_borda():
    """Prints 1 (09/12): no gancho a onda de broadcast e a etiqueta 169.254 cobriam a tela do notebook (câmera colada)
    e, nas cenas do DORA, as etiquetas 3D ficavam cortadas na borda do quadro atrás do painel."""
    bloco = JS.split("if (id === 'gancho' || id === 'apipa') {")[1].split("} else if (id === 'o_que')")[0]
    assert "onda(" not in bloco and "voa(" not in bloco and "ap(ET" not in bloco
    assert "Object.values(ET).forEach(e => { e.material.opacity = 0; });   // prints 1" in JS
    assert "q.globalAlpha = 0.3;" in JS   # TV escura atrás do título
    # prints 3 (09/12): na concessão e na dica a etiqueta do notebook batia no título e no selo do topo
    for cena in ("lease", "dica"):
        bloco = JS.split(f"}} else if (id === '{cena}') {{")[1].split("} else if")[0]
        assert "ap(ET.nb" not in bloco, cena


def test_15_cabos_no_rack_auditados():
    """Fibra (tomada -> ONU), WAN (ONU -> roteador) e a LAN do segundo roteador correm deitados no tampo do rack, atrás
    do videogame, com cantos arredondados; a auditoria do prints_cena mede cabo x peça, cabo x cabo e cabo x rack."""
    assert "function rota(pts, raio)" in JS and "CatmullRomCurve3" not in JS
    assert "M3.auditoria = function" in JS and "cabo_x_peca" in JS and "cabo_x_cabo_mm" in JS and "cabo_dentro_do_rack" in JS
    assert "RT2.visible = id === 'dois'; CABOS.lan2.visible = id === 'dois';" in JS


def test_15_textos_do_diagrama_dois_servidores_cabem_nas_caixas():
    """Prints 2 (09/12): '192.168.1.x · internet' e os IPs dos aparelhos estouravam as caixas. IP e status em linhas
    separadas e IP dos aparelhos em fonte menor."""
    bloco = ENG.split("tipo === 'dhcp_dois_servidores'")[1].split("tipo === 'dhcp_resumo'")[0]
    assert "192.168.1.x · internet" not in bloco and "Tx('com internet'" in bloco and "Tx('sem internet'" in bloco
    assert "Tx(ip, x, y + 50, t + 0.1, { tam: 17," in bloco


def test_15_legenda_e_titulo_com_prefixo_da_serie():
    assert ROT["publicacao"]["tiktok"]["legenda"].startswith("Redes na Prática #15 | Notebook sem IP?!")
    assert ROT["publicacao"]["youtube"]["titulo"] == "Redes na Prática #15 | DHCP: como o IP chega"
    assert len(ROT["publicacao"]["youtube"]["tags"]) >= 15
