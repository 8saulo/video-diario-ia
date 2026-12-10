"""Episódio #19 (Wi-Fi 2,4 GHz ou 5 GHz): planta do apartamento em corte, cúpulas de cobertura e os diagramas
wifi_* de faixas (10/12)."""
from __future__ import annotations

import json
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
ARQ = next(p for p in (RAIZ / "roteiros" / "redes_ep19.json", RAIZ / "roteiros" / "rascunhos" / "redes_ep19.json") if p.exists())
ROT = json.loads(ARQ.read_text(encoding="utf-8"))
JS = (RAIZ / "engine" / "videos" / "redes19.js").read_text(encoding="utf-8")
ENG = (RAIZ / "engine" / "engine.js").read_text(encoding="utf-8")
CENAS = [sc for ch in ROT["chapters"] for sc in ch["scenes"]]
CENA = {sc["id"]: sc for sc in CENAS}


def _cruza(a, b, p, q):
    """Segmentos a-b e p-q (no plano xz) se cruzam? Mesmo cálculo do cruzamentos() da cena."""
    d = (b[0] - a[0]) * (q[1] - p[1]) - (b[1] - a[1]) * (q[0] - p[0])
    if abs(d) < 1e-9:
        return False
    u = ((p[0] - a[0]) * (q[1] - p[1]) - (p[1] - a[1]) * (q[0] - p[0])) / d
    v = ((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / d
    return 0 < u < 1 and 0 <= v <= 1


def test_19_cena_propria_planta_em_codigo_sem_sorteio():
    assert ROT["cena3d"] == "video:redes19" and "window.VIDEO3D.redes19 = M3" in JS
    pecas = set(re.findall(r"'([a-z_]+)'", re.search(r"M3\.PECAS = \[([^\]]+)\]", JS).group(1)))
    assert {sc["params"]["peca"] for sc in CENAS} <= pecas
    assert "Math.random" not in JS and not re.search(r"['\"][^'\"]*\.(glb|gltf|obj)['\"]", JS, re.I)
    for f in ("function planta()", "function domo(r, cor)", "function vizinho()", "function celular()", "function cruzamentos(p)"):
        assert f in JS, f
    assert "DOMO24 = domo(6.2, AMBAR); DOMO5 = domo(3.3, CIANO);" in JS   # 2,4 alcança mais que o 5


def test_19_cada_cena_tem_plano_de_camera_e_diagrama_no_motor():
    for cena in CENAS:
        assert f"case '{cena['id']}'" in JS, f"cena {cena['id']} sem plano de câmera"
    tipos = {sc["params"]["tipo"] for sc in CENAS if sc["template"] == "diagrama"}
    assert tipos == {"wifi_alcance", "wifi_velocidade", "wifi_paredes", "wifi_canais_bandas", "wifi_so_24", "wifi_band_steering", "wifi_teste_bandas", "wifi_bandas_resumo"}
    for t in tipos:
        assert f"'{t}'" in ENG, t


def test_19_gancho_dramatico_e_a_regra_cumpre():
    g, r = CENA["gancho"], CENA["regra"]
    assert g["text"].startswith("Duas redes Wi-Fi no roteador?! E agora?!") and "fica até o final" in g["text"].lower()
    assert len(g["text"].split()) <= 22 and g["pausa_max"] <= 0.2 and "regra" in g["text"]
    assert "espantado" in g["emocao"] and "animado" in g["emocao"]
    assert r["text"].startswith("A regra prometida") and r["params"]["eyebrow"] == "A regra prometida"
    assert "Corporate" in ROT["trilha"]["titulo"]


def test_19_do_roteador_ao_quarto_sao_tres_paredes_como_no_diagrama():
    """Prints 1 (10/12): a linha roteador -> celular no quarto passava pelo vão da porta da cozinha e cruzava só duas
    paredes; o diagrama diz 'três paredes depois'. Portas reposicionadas: são três."""
    bloco = re.search(r"const PAREDES = \[(.*?)\n  \];", JS, re.S).group(1)
    bloco = re.sub(r"//[^\n]*", "", bloco).replace("XE", "-2.2").replace("XD", "2.2").replace("ZT", "-4.0").replace("ZF", "4.0")
    paredes = json.loads("[" + bloco.strip().rstrip(",") + "]")
    rt = (-1.85, 1.1)
    longe = (1.5, -3.2)
    assert "const RT = V(-1.85, 0.62, 1.1);" in JS and "LONGE = V(1.5, 0.62, -3.2)" in JS
    n = sum(_cruza(rt, longe, (p[0], p[1]), (p[2], p[3])) for p in paredes)
    assert n == 3 and "três paredes depois" in ENG
    assert "duas ou três paredes" in CENA["paredes"]["text"].lower()


def test_19_celular_mostra_as_duas_faixas_coerentes_com_os_diagramas():
    assert "'620 Mb/s'" in JS and "'25 Mb/s'" in JS and "'85 Mb/s'" in JS
    assert "'620 Mb/s ✓'" in ENG and "'25 Mb/s'" in ENG and "'85 Mb/s ✓'" in ENG


def test_19_close_do_celular_limpo_e_sem_etiqueta_no_titulo():
    """Prints 1 e 2 (10/12): no close, paredes brancas e a lâmpada brigavam com o título; a etiqueta 'longe' da regra
    e o nome da rede no mesmo_nome batiam no título ou na borda."""
    assert "if (!['celular', 'mesa_centro'].includes(o.userData.nome)) o.visible = !close;" in JS
    assert "LAMP.userData.base.visible = !close;" in JS
    assert "ap(ET.longe" not in JS and "ap(ET.rt, 0.3, 'CasaWiFi'" not in JS


def test_19_legenda_e_titulo_com_prefixo_da_serie():
    assert ROT["publicacao"]["tiktok"]["legenda"].startswith("Redes na Prática #19 | Duas redes Wi-Fi no roteador?!")
    assert ROT["publicacao"]["youtube"]["titulo"] == "Redes na Prática #19 | Wi-Fi 2,4 GHz ou 5 GHz?"
    assert len(ROT["publicacao"]["youtube"]["tags"]) >= 15


def test_19_barra_curta_do_teste_cabe_o_nome_e_cozinha_fora_do_titulo():
    """Prints 5 (10/12): no teste, a barra de 25 Mb/s cortava o nome da faixa; no 'lotado', paredes brancas ficavam
    atrás do título."""
    assert "width: Math.max(170, 840 * v / 700), height: 80" in ENG
    assert "const COZINHA = { pos: V(0.6, 6.2, 2.4), alvo: V(-1.1, 1.5, -1.3) };" in JS


def test_19_moradores_bonitos_com_celular_na_mao():
    """Pedido do usuário (10/12): pessoas na casa segurando o celular, bonecos bonitos (formas lisas, cabelo, roupa,
    sem rosto desenhado que fique medonho): no sofá, na cozinha e na cama."""
    assert "function pessoa(o)" in JS and "function membro(a, b, r, mat, pai)" in JS
    assert "CapsuleGeometry" in JS and "LatheGeometry" in JS
    nomes = re.findall(r"nome: '(morador[a-z_]*)'", JS)
    assert set(nomes) == {"morador_sofa", "moradora_cozinha", "moradora_quarto"}
    assert "moradores();" in JS and "g.userData.tela = scr" in JS
    assert "olho" not in JS.split("function pessoa(o)")[1].split("return g;")[0]
