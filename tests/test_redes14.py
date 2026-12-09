"""Episódio #14 (IP e máscara sem mistério): mesa do escritório em 3D e os diagramas ip_* (09/12)."""
from __future__ import annotations

import json
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
ARQ = next(p for p in (RAIZ / "roteiros" / "redes_ep14.json", RAIZ / "roteiros" / "rascunhos" / "redes_ep14.json") if p.exists())
ROT = json.loads(ARQ.read_text(encoding="utf-8"))
JS = (RAIZ / "engine" / "videos" / "redes14.js").read_text(encoding="utf-8")
ENG = (RAIZ / "engine" / "engine.js").read_text(encoding="utf-8")
CENAS = [sc for ch in ROT["chapters"] for sc in ch["scenes"]]


def test_14_cena_propria_em_codigo_e_sem_sorteio():
    assert ROT["cena3d"] == "video:redes14" and "window.VIDEO3D.redes14 = M3" in JS
    pecas = set(re.findall(r"'([a-z_]+)'", re.search(r"M3\.PECAS = \[([^\]]+)\]", JS).group(1)))
    assert {sc["params"]["peca"] for sc in CENAS} <= pecas
    assert "Math.random" not in JS and not re.search(r"['\"][^'\"]*\.(glb|gltf|obj)['\"]", JS, re.I)
    assert "M3.colisao = { solidos: M3._solidos, moveis: M3._moveis }" in JS and "M3.cena = function" in JS


def test_14_cada_cena_tem_plano_de_camera_e_diagrama_no_motor():
    for cena in CENAS:
        assert f"case '{cena['id']}'" in JS, f"cena {cena['id']} sem plano de câmera"
    tipos = {sc["params"]["tipo"] for sc in CENAS if sc["template"] == "diagrama"}
    assert tipos == {"ip_octetos", "ip_mascara", "ip_hosts", "ip_faixas", "ip_gateway_errado", "ip_duplicado", "ip_resumo"}
    for t in tipos:
        assert f"tipo === '{t}'" in ENG, t


def test_14_ips_coerentes_entre_fala_3d_e_diagramas():
    """Exemplo da fala (192.168.1.10), /24 = 255.255.255.0, 254 aparelhos, .0 rede e .255 broadcast; na mesa e no
    diagrama de faixas o notebook está em 192.168.1.10 e o computador na faixa errada 192.168.0.20; gateway .1."""
    fala = " ".join(sc["text"] for sc in CENAS).lower()
    for f in ("cento e noventa e dois, cento e sessenta e oito, um, dez", "barra vinte e quatro", "duzentos e cinquenta e quatro", "broadcast", "ipconfig", "gateway"):
        assert f in fala, f
    assert "disp(60, 'notebook', '192.168.1.10'" in ENG and "disp(540, 'computador', '192.168.0.20'" in ENG
    assert "etiqueta('192.168.1.10'" in JS and "etiqueta('192.168.0.20'" in JS and "'gateway 192.168.1.1'" in JS
    assert "Tx('254', 500, 640" in ENG and "'.255', 'broadcast'" in ENG


def test_14_ping_morre_no_switch_e_gateway_leva_para_fora():
    """No gancho o ping sai do notebook e para no switch (X vermelho); no gateway os pacotes sobem para o roteador e
    saem pelo cabo da internet; o computador só aparece com o IP corrigido a partir da dica."""
    assert "quando(seg, 'ping')" in JS and "XIS.material.opacity = Math.sin(t * 9)" in JS
    assert "correr(CABOS.up, t, 0.6, 4, LUZ); correr(CABOS.wan" in JS
    assert "const corrigido = ['dica', 'resumo', 'proximo_ep'].includes(id);" in JS
    assert " ping?! " in " " + next(sc["text"] for sc in CENAS if sc["id"] == "gancho") + " "


def test_14_telas_a_frente_da_moldura_sem_piscar():
    """Telas e placas a pelo menos 0,5 mm do corpo (CRIVO 3D): tela do monitor 2 mm à frente da moldura."""
    assert "bas(0xffffff, { map: t.k.t, toneMapped: false }), 0, 0.33, -0.0005, g)" in JS
    assert "RB(0.58, 0.35, 0.025, 0.008), std(0x111318, { roughness: 0.4 }), 0, 0.33, -0.015, g)" in JS


def test_14_legenda_com_prefixo_da_serie():
    assert ROT["publicacao"]["tiktok"]["legenda"].startswith("Redes na Prática #14 | ")
    assert ROT["publicacao"]["youtube"]["titulo"] == "Redes na Prática #14 | IP e máscara sem mistério"


def test_14_telas_inteiras_no_vertical_e_rotulo_do_gateway_abaixo_do_titulo():
    """Prints 1 (09/12): a câmera colada no monitor e no notebook cortava o ipconfig no vertical; o rótulo do gateway
    batia no título. Câmeras de frente para cada tela (na normal dela) e longe o bastante; rótulo abaixo do roteador."""
    assert "case 'barra': return MON_FRENTE(" in JS and "case 'dica': return MON_FRENTE(" in JS
    assert "case 'ip': return NB_FRENTE(" in JS and "case 'mascara': return NB_FRENTE(" in JS
    assert "ac(ET.gw, V(RT.x, RT.y - 0.1, RT.z + 0.16));" in JS


def test_14_linhas_do_ipconfig_acima_da_legenda():
    """Prints 2 (09/12): a legenda cobria a linha da máscara no monitor (barra e dica). A mira sobe para a tela ficar
    entre o título e a legenda."""
    assert "alvo: MON_TELA.clone().add(V(0, -0.065, 0)) });" in JS and "alvo: NB_TELA.clone().add(V(0, -0.02, 0)) });" in JS


def test_14_gancho_dramatico_promete_e_a_dica_cumpre():
    """Pedido de 09/12: gancho mais dramático e com promessa para ficar até o final ("Computador sem ping?! E agora?").
    A promessa só cita o que o episódio entrega (IP, máscara, gateway e o comando) e a dica cumpre: o ipconfig.
    Prévia 1 (09/12): gancho de 15 s inaceitável; o comando responde em menos de 1 s, então a promessa é "um segundo"."""
    g = next(sc for sc in CENAS if sc["id"] == "gancho")
    d = next(sc for sc in CENAS if sc["id"] == "dica")
    assert g["text"].startswith("Computador sem ping?! E agora?") and "fica até o final" in g["text"].lower()
    assert "dns" not in g["text"].lower() and "comando" in g["text"] and "um segundo" in g["text"]
    assert g["params"]["text"] == "Sem ping?! E agora?"
    assert "comando prometido" in d["text"] and "ipconfig" in d["text"] and "menos de um segundo" in d["text"]
    assert ROT["publicacao"]["tiktok"]["legenda"].startswith("Redes na Prática #14 | Computador sem ping?!")


def test_14_gancho_curto_com_pausas_encurtadas_emocao_e_trilha_animada():
    """Prévia 1 (09/12): gancho lento (15 s), narração sem emoção e música triste. Gancho com no máximo 22 palavras e
    pausas internas cortadas (pausa_max), emoção forte no começo e trilha fixada em faixa corporativa animada."""
    g = next(sc for sc in CENAS if sc["id"] == "gancho")
    assert len(g["text"].split()) <= 22 and g["pausa_max"] <= 0.2
    assert "espantado" in g["emocao"] and "animado" in g["emocao"] and len(g["emocao"]) <= 60
    assert "Corporate" in ROT["trilha"]["titulo"] and ROT["trilha"]["licenca"] in ("CC BY 3.0", "CC0")


def test_14_cabos_em_raias_sem_cruzar_e_auditados():
    """Prévia 1 (09/12): cabos atravessavam switch, monitor e gabinete, e se cruzavam na frente do switch. Agora:
    portas na ordem dos destinos (impressora e notebook à esquerda, computador e roteador à direita), a porta mais de
    fora na raia de dentro, cantos de 90° arredondados, gabinete no chão debaixo da mesa (antes pendurado fora dela) e
    auditoria medindo cabo x peça, cabo x cabo e cabo x tampo para o prints_cena."""
    assert "const P_IMP = 0, P_NB = 1, P_PC = 6, P_RT = 7;" in JS
    assert "sai(P_IMP, -0.105)" in JS and "sai(P_NB, -0.085)" in JS and "sai(P_RT, -0.105)" in JS and "sai(P_PC, -0.085)" in JS
    assert "function rota(pts, raio)" in JS and "CatmullRomCurve3" not in JS.split("function cabos()")[1].split("M3.auditoria")[0]
    assert "const GAB = { c: V(0.6, 0.2, -0.2)" in JS and "MON = V(0.45, TAMPO, -0.2)" in JS   # prints 5: monitor de volta, longe do título
    assert "M3.auditoria = function" in JS and "cabo_x_peca" in JS and "cabo_x_cabo_mm" in JS and "cabo_abaixo_do_tampo" in JS


def test_14_destaque_do_terceiro_numero_em_cima_dele():
    """Prévia 1 (09/12): no diagrama ip_faixas o quadro do destaque estava fora do terceiro número. O IP é escrito em
    pedaços em fonte mono e o quadro usa o mesmo avanço (0,602 em), então fica em cima do número."""
    bloco = ENG.split("tipo === 'ip_faixas'")[1].split("tipo === 'ip_gateway_errado'")[0]
    assert "CW = 0.602 * Math.round(TAM * 1.35)" in bloco and "xo = x0 + (a.length + b.length + 2) * CW" in bloco
    assert "x: 255, y: 280" not in bloco and "x: 735, y: 280" not in bloco


def test_14_cabo_da_parede_dentro_de_canaleta_ao_lado_do_titulo():
    """Prints 6 (09/12): o cabo amarelo subindo a parede no meio do quadro cortava o título. Ele sobe em x 0,235
    (ao lado da prateleira) dentro de uma canaleta da cor da parede."""
    assert "V(0.235, yD, -0.46), V(0.235, TAMPO + 0.016, zW)" in JS and "V(0.165, 1.3, zW)" not in JS
    assert "BoxGeometry(0.026, 1.385 - TAMPO, 0.018), std(0x2c3441" in JS
