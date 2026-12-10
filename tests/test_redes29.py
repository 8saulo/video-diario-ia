"""Episódio #29 (Teste de velocidade correto): bancada de medição em 3D com o velocímetro gigante e os diagramas
vel_* (10/12)."""
from __future__ import annotations

import json
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
ARQ = next(p for p in (RAIZ / "roteiros" / "redes_ep29.json", RAIZ / "roteiros" / "rascunhos" / "redes_ep29.json") if p.exists())
ROT = json.loads(ARQ.read_text(encoding="utf-8"))
JS = (RAIZ / "engine" / "videos" / "redes29.js").read_text(encoding="utf-8")
ENG = (RAIZ / "engine" / "engine.js").read_text(encoding="utf-8")
CENAS = [sc for ch in ROT["chapters"] for sc in ch["scenes"]]
CENA = {sc["id"]: sc for sc in CENAS}


def test_29_cena_propria_casa_em_codigo_sem_sorteio():
    assert ROT["cena3d"] == "video:redes29" and "window.VIDEO3D.redes29 = M3" in JS
    pecas = set(re.findall(r"'([a-z_]+)'", re.search(r"M3\.PECAS = \[([^\]]+)\]", JS).group(1)))
    assert {sc["params"]["peca"] for sc in CENAS} <= pecas
    assert "Math.random" not in JS and not re.search(r"['\"][^'\"]*\.(glb|gltf|obj)['\"]", JS, re.I)
    for f in ("function velocimetro()", "function roteador()", "function pc()", "function celular()", "function paredes()", "function servidores()", "M3.auditoria = function"):
        assert f in JS, f


def test_29_toda_cena_tem_leitura_e_diagramas_no_motor():
    leit = re.search(r"const LEITURA = \{(.*?)\};", JS).group(1)
    assert set(re.findall(r"(\w+): \[", leit)) == {sc["id"] for sc in CENAS}
    tipos = {sc["params"]["tipo"] for sc in CENAS if sc["template"] == "diagrama"}
    assert tipos == {"vel_wifi", "vel_porta_100", "vel_aparelho", "vel_servidor", "vel_uso", "vel_cabecalho", "vel_cabo_wifi", "vel_latencia", "vel_resumo"}
    for t in tipos:
        assert f"tipo === '{t}'" in ENG, t


def test_29_gancho_dramatico_e_o_teste_prometido_e_cumprido():
    g, c = CENA["gancho"], CENA["comparar"]
    assert g["text"].startswith("Plano de quinhentos e o teste deu oitenta?! E agora?!") and "fica até o final" in g["text"].lower()
    assert len(g["text"].split()) <= 22 and g["pausa_max"] <= 0.2 and "gargalo" in g["text"]
    assert c["text"].startswith("O teste prometido") and c["params"]["title"] == "O teste prometido"
    assert "Corporate" in ROT["trilha"]["titulo"] and not re.search(r"\d", " ".join(sc["text"] for sc in CENAS))


def test_29_leituras_batem_com_o_roteiro():
    """O ponteiro mostra o que a narração diz: 80 no gancho, ~94 na porta de 100, ~470 no cabo com plano de 500,
    e 470 contra 180 no teste prometido."""
    leit = dict((k, int(v)) for k, v in re.findall(r"(\w+): \[(\d+), '", JS))
    assert leit["gancho"] == 80 and leit["porta"] == 94 and leit["cabo"] == leit["normal"] == 470
    assert "MAXV = 600, PLANO = 500" in JS and all(v <= 500 for v in leit.values())
    assert "cmp ? 'cabo 470' : 'PC no cabo'" in JS and "cmp ? 'Wi-Fi 180' : 'celular'" in JS   # na planta 2D do teste prometido
    assert "Tx('470', 270, 420" in ENG and "Tx('180', 730, 420" in ENG


def test_29_ponteiro_sobe_do_zero_e_repetir_mostra_tres_medidas():
    assert "let v = alvoV * ease(clamp(lt / 1.6))" in JS
    assert "vs = [465, 472, 468]" in JS
    assert "PORTA.visible = ['cabo', 'normal', 'resumo'].includes(id); PORTA100.visible = id === 'porta';" in JS


def test_29_casa_com_familia_barreiras_e_vizinhos():
    """Pedido do usuário (10/12): a casa com as pessoas, as barreiras e tudo o que o roteiro diz (TV no streaming, jogo
    baixando, celular no backup, PC no cabo), com vizinhos dos lados mas a casa em foco."""
    for f in ("function casa()", "function mundo()", "function moradores()", "function planta()", "function desenhaPlanta("):
        assert f in JS, f
    # 10/12: os vizinhos agora são o bairro inteiro da biblioteca MUNDO (no lugar das duas casinhas)
    assert "MU.bairro({" in JS and "casinha(" not in JS
    assert JS.count("pessoa({ pose:") >= 5 and "TELAS.cel = tela(300, 512); p.userData.tela.material" in JS
    assert "'streaming 4K'" in JS and "'baixando jogo'" in JS and "'backup'" in JS


def test_29_celular_fica_atras_de_paredes_e_a_planta_conta_quantas():
    """O roteiro diz que a parede limita: entre o roteador e o celular do quarto há paredes internas (três, contadas
    com as próprias coordenadas da planta), e a planta mostra a conta feita pelo próprio código, não um número fixo."""
    import ast
    paredes = ast.literal_eval(re.search(r"const PAREDES = (\[.*?\]\]);", JS, re.S).group(1))
    num = r"(-?[\d.]+)"
    rot = tuple(map(float, re.search(rf"const ROT = V\({num}, 0, {num}\)", JS).groups()))
    cel = tuple(map(float, re.search(rf"CEL = V\({num}, 0, {num}\)", JS).groups()))

    def cruza(a, b, w):
        (ax, az), (bx, bz), (x1, z1, x2, z2) = a, b, w
        d = (bx - ax) * (z2 - z1) - (bz - az) * (x2 - x1)
        if abs(d) < 1e-9:
            return False
        t = ((x1 - ax) * (z2 - z1) - (z1 - az) * (x2 - x1)) / d
        u = ((x1 - ax) * (bz - az) - (z1 - az) * (bx - ax)) / d
        return 0 < t < 1 and 0 <= u <= 1

    assert sum(cruza(rot, cel, w) for w in paredes[5:]) == 3
    assert "M3.paredesNoCaminho() + ' paredes no caminho'" in JS


def test_29_alterna_3d_e_planta_2d_com_ondas_bloqueadas():
    """3D e planta 2D se alternam (wifi, uso, comparar e resumo na planta); na planta, cada pedaço da onda enfraquece
    a cada parede atravessada e o mapa de sinal perde 45% por parede."""
    assert "const PLANTA = ['wifi', 'uso', 'comparar', 'resumo'];" in JS
    assert "const kp = naPlanta ? (antes ? 1 : ease(clamp(lt / 0.9))) : (antes ? 1 - ease(clamp(lt / 0.9)) : 0);" in JS
    assert "al = (1 - k) * Math.pow(0.4, n)" in JS and "Math.pow(0.55, cruza(ROT.x, ROT.z, x, z))" in JS
    ordem = re.findall(r"'([a-z_]+)'", re.search(r"const ORDEM = \[([^\]]+)\]", JS).group(1))
    assert ordem == [sc["id"] for sc in CENAS]
    assert "const TOPO = { pos: V(0, 16.7, -2.69), alvo: V(0, 2.2, -2.7) };" in JS


def test_29_legenda_e_titulo_com_prefixo_da_serie_sem_marca():
    assert ROT["publicacao"]["tiktok"]["legenda"].startswith("Redes na Prática #29 | Plano de quinhentos e o teste deu oitenta?!")
    assert ROT["publicacao"]["youtube"]["titulo"] == "Redes na Prática #29 | Teste de velocidade correto"
    tags = ROT["publicacao"]["youtube"]["tags"]
    assert len(tags) >= 15 and "speedtest" not in tags


def test_29_casa_inteira_no_bairro_e_corte_so_no_zoom():
    """Pedido do usuário (10/12): casa cortada no primeiro quadro, sozinha num campo verde. Agora o bairro denso da
    biblioteca MUNDO e a casca completa (paredes, telhado, porta, janelas): fechada no começo do gancho, abre no zoom
    e volta a fechar no próximo episódio; o velocímetro só aparece com a casa aberta."""
    assert "CASCA = MU.casca({" in JS and "porta: [0, 0.9]" in JS
    assert "const ab = id === 'gancho' ? clamp((lt / d - 0.3) / 0.3) : id === 'proximo_ep' ? 1 - clamp((lt / d - 0.25) / 0.4) : 1;" in JS
    assert "window.MUNDO.abre(CASCA, ab);" in JS and "clamp((ab - 0.6) / 0.4)" in JS
    assert "ladoPoste: 1, postesOff: 10" in JS   # poste e fios fora do quadro do gancho
