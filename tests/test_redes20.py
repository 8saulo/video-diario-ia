"""Episódio #20 (Canal de Wi-Fi congestionado): prédio em corte com doze roteadores por canal e os diagramas canal_*
(10/12)."""
from __future__ import annotations

import json
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
ARQ = next(p for p in (RAIZ / "roteiros" / "redes_ep20.json", RAIZ / "roteiros" / "rascunhos" / "redes_ep20.json") if p.exists())
ROT = json.loads(ARQ.read_text(encoding="utf-8"))
JS = (RAIZ / "engine" / "videos" / "redes20.js").read_text(encoding="utf-8")
ENG = (RAIZ / "engine" / "engine.js").read_text(encoding="utf-8")
CENAS = [sc for ch in ROT["chapters"] for sc in ch["scenes"]]
CENA = {sc["id"]: sc for sc in CENAS}


def test_20_cena_propria_predio_em_codigo_sem_sorteio():
    assert ROT["cena3d"] == "video:redes20" and "window.VIDEO3D.redes20 = M3" in JS
    pecas = set(re.findall(r"'([a-z_]+)'", re.search(r"M3\.PECAS = \[([^\]]+)\]", JS).group(1)))
    assert {sc["params"]["peca"] for sc in CENAS} <= pecas
    assert "Math.random" not in JS and not re.search(r"['\"][^'\"]*\.(glb|gltf|obj)['\"]", JS, re.I)
    for f in ("function predio()", "function radar()", "function celular()", "function chiado(", "function emite("):
        assert f in JS, f


def test_20_cada_cena_tem_plano_de_camera_e_diagrama_no_motor():
    for cena in CENAS:
        assert f"case '{cena['id']}'" in JS, f"cena {cena['id']} sem plano de câmera"
    tipos = {sc["params"]["tipo"] for sc in CENAS if sc["template"] == "diagrama"}
    assert tipos == {"canal_faixa_24", "canal_1_6_11", "canal_sobreposto", "canal_largura_24", "canal_largura_5", "canal_dfs", "canal_escolha", "canal_resumo"}
    for t in tipos:
        assert f"'{t}'" in ENG, t


def test_20_gancho_dramatico_e_a_escolha_cumpre():
    g = CENA["gancho"]
    assert g["text"].startswith("Sinal cheio e Wi-Fi lento?! E agora?!") and "fica até o final" in g["text"].lower()
    assert len(g["text"].split()) <= 22 and g["pausa_max"] <= 0.2 and "canal certo" in g["text"]
    assert "espantado" in g["emocao"] and "animado" in g["emocao"]
    assert CENA["escolha"]["text"].startswith("A resposta prometida")
    assert "Corporate" in ROT["trilha"]["titulo"]


def test_20_canais_do_predio_mostram_1_6_11_e_um_vizinho_sobreposto_no_3():
    """O nosso apartamento fica no canal 1; o vizinho do lado está no 3 (o sobreposto da fala) e o de cima também no 1
    (o mesmo canal que reveza)."""
    canais = json.loads(re.search(r"const CANAIS = (\[\[.*?\]\]);", JS).group(1))
    assert canais[1][1] == 1 and canais[1][0] == 3 and canais[2][1] == 1
    assert {c for lin in canais for c in lin} == {1, 3, 6, 11}
    assert "canal três" in CENA["vizinho"]["text"] and "emite(1, 0, t, true); chiado(" in JS
    assert "const vez = Math.floor(t / 1.2) % 2; emite(1, 1, t, vez === 0); emite(2, 1, t, vez === 1);" in JS


def test_20_diagrama_sobreposto_com_argumentos_na_ordem_certa():
    """Prints 1 (10/12): os argumentos do bloco estavam fora de ordem e o diagrama escrevia a cor ('#3dff9a') no lugar
    do texto."""
    bloco = ENG.split("tipo === 'canal_sobreposto'")[1].split("} else if")[0]
    assert "bloco(120, 'canal 1', ACCc, OK, 'mesmo canal', 'se enxergam e dividem a vez', 0.3, false);" in bloco
    assert "bloco(540, 'canal 3', RUIM, RUIM, 'canal sobreposto', 'um vira ruído: os dois perdem', 2.0, true);" in bloco


def test_20_radar_baixo_feixe_curto_e_sem_numero_no_titulo():
    """Prints 1 a 3 (10/12): o radar ficava fora do quadro ou atrás do painel e o feixe longo tapava a tela; os números
    dos canais batiam no título do vizinho e do próximo episódio."""
    assert "const RADARP = V(5.4, 0, -6.5);" in JS and "RADAR.position.set(0, H1 + 0.55, 0)" in JS
    assert "new THREE.ConeGeometry(0.6, 7, 24, 1, true)" in JS
    assert "if (['proximo_ep', 'vizinho', 'dfs'].includes(id)) badges = false;" in JS


def test_20_legenda_e_titulo_com_prefixo_da_serie():
    assert ROT["publicacao"]["tiktok"]["legenda"].startswith("Redes na Prática #20 | Sinal cheio e Wi-Fi lento?!")
    assert ROT["publicacao"]["youtube"]["titulo"] == "Redes na Prática #20 | Canal de Wi-Fi congestionado"
    assert len(ROT["publicacao"]["youtube"]["tags"]) >= 15


def test_20_analisador_acima_da_legenda_e_etiqueta_do_auto_no_quadro():
    """Prints 4 (10/12): a legenda cobria o 'mais livre: 11' do analisador e a etiqueta do canal automático ficava
    abaixo do roteador, fora do quadro."""
    assert "case 'analisador': return OMBRO(s);" in JS   # 10/12: celular na mão da moradora, visto por cima do ombro
    assert "ET.rt.position.copy(rtPos(1, 1).add(V(0.05, 0.3, 0.1)));" in JS


def test_20_apartamentos_com_vida_e_radar_de_verdade():
    """Pedido do usuário (10/12: dá pra melhorar): moradores com celular, tapete, quadro, planta, luminária e a cidade
    na janela em cada apartamento; radar meteorológico com torre e cúpula; o feixe deita (antes um comentário no meio da
    linha engolia o giro e o cone ficava em pé)."""
    assert "function pessoa(o)" in JS and "nome: 'morador' + k + c" in JS and "p.scale.setScalar(0.55)" in JS
    assert "map: JANELA" in JS and "QUADROS[" in JS
    assert "IcosahedronGeometry(0.55, 2)" in JS and "membro(canto(k, H0), canto(k, H1)" in JS
    linha = next(l for l in JS.splitlines() if "FEIXE.rotation.x" in l)
    assert linha.strip().startswith("FEIXE.rotation.x = -Math.PI / 2;")


def test_20_roteador_apoiado_celular_na_mao_e_predio_na_cidade():
    """Pedido do usuário (10/12): o roteador flutuava (ficava 10 cm acima da estante de 0,75 m); o celular ficava num
    suporte; o prédio ficava num vazio escuro. Agora o roteador encosta no tampo, o celular está na mão da moradora
    (tela virada para ela) e o prédio está numa cidade à noite com vizinhos."""
    assert "const rtPos = (k, c) => V(COLX[c] - 0.6, yAndar(k) + 0.75, -0.5);" in JS
    assert "m(RB(0.5, 0.75, 0.3, 0.02), std(0x5a4636), x - 0.6, y + 0.375," in JS   # estante: topo em y + 0,75
    assert "M3._celTela = p.userData.tela;" in JS and "p.userData.tela.parent.rotation.set(0.95, Math.PI, 0);" in JS
    assert "CylinderGeometry(0.05, 0.06, 0.015, 20)" not in JS   # sem o suporte do celular
    assert "MU.bairro({" in JS and "MU.ceu('noite')" in JS and "S.background" not in JS
