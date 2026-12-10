"""Episódio #18 (Latência, jitter e perda): quarto gamer em 3D, fluxo de pacotes e os diagramas lat_* (10/12)."""
from __future__ import annotations

import json
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
ARQ = next(p for p in (RAIZ / "roteiros" / "redes_ep18.json", RAIZ / "roteiros" / "rascunhos" / "redes_ep18.json") if p.exists())
ROT = json.loads(ARQ.read_text(encoding="utf-8"))
JS = (RAIZ / "engine" / "videos" / "redes18.js").read_text(encoding="utf-8")
ENG = (RAIZ / "engine" / "engine.js").read_text(encoding="utf-8")
CENAS = [sc for ch in ROT["chapters"] for sc in ch["scenes"]]
CENA = {sc["id"]: sc for sc in CENAS}


def test_18_cena_propria_quarto_gamer_em_codigo_sem_sorteio():
    """Cenário próprio (quarto gamer com o roteador no corredor), diferente da sala do #15 e da rota do #17."""
    assert ROT["cena3d"] == "video:redes18" and "window.VIDEO3D.redes18 = M3" in JS
    pecas = set(re.findall(r"'([a-z_]+)'", re.search(r"M3\.PECAS = \[([^\]]+)\]", JS).group(1)))
    assert {sc["params"]["peca"] for sc in CENAS} <= pecas
    assert "Math.random" not in JS and not re.search(r"['\"][^'\"]*\.(glb|gltf|obj)['\"]", JS, re.I)
    for f in ("function mesaGamer()", "function cama()", "function corredor()", "function caboAzul()"):
        assert f in JS, f
    assert "M3.colisao = { solidos: M3._solidos, moveis: M3._moveis }" in JS and "M3.auditoria = function" in JS


def test_18_cada_cena_tem_plano_de_camera_e_diagrama_no_motor():
    for cena in CENAS:
        assert f"case '{cena['id']}'" in JS, f"cena {cena['id']} sem plano de câmera"
    tipos = {sc["params"]["tipo"] for sc in CENAS if sc["template"] == "diagrama"}
    assert tipos == {"lat_latencia", "lat_valores_jogo", "lat_jitter", "lat_jitter_valor", "lat_perda", "lat_cabo_wifi", "lat_carga", "lat_onde", "lat_resumo"}
    for t in tipos:
        assert f"tipo === '{t}'" in ENG, t


def test_18_gancho_dramatico_e_o_resumo_cumpre_os_tres_numeros():
    g = CENA["gancho"]
    assert g["text"].startswith("Internet rápida e o jogo travando?! E agora?!") and "fica até o final" in g["text"].lower()
    assert len(g["text"].split()) <= 22 and g["pausa_max"] <= 0.2 and "três números" in g["text"]
    assert "espantado" in g["emocao"] and "animado" in g["emocao"]
    assert "três números prometidos" in CENA["resumo"]["text"]
    assert "Corporate" in ROT["trilha"]["titulo"]


def test_18_fluxo_mostra_jitter_e_perda_de_forma_deterministica():
    """Jitter = pacotes atrasados por hash; perda = alguns somem com estalo vermelho no meio do caminho."""
    assert "if (modo === 'jitter') u = base - 0.35 * hash(id)" in JS
    assert "if (modo === 'perda' && hash(id * 3 + 1) > 0.7 && u > 0.45)" in JS
    assert "fluxo(CABO, t, 0.35, 8, VERDE, 'firme')" in JS and "CABO.malha.visible = cabo;" in JS


def test_18_valores_de_referencia_coerentes_com_a_fala():
    assert "cinquenta" in CENA["lat_valores"]["text"] and "'abaixo de 50 ms'" in ENG
    assert "trinta" in CENA["jitter_valor"]["text"] and "'jitter < 30 ms'" in ENG
    assert "um por cento" in CENA["perda"]["text"] and "['1%', 'já picota'" in ENG


def test_18_parede_em_corte_roteador_visivel_cabo_sem_bater_e_sem_etiqueta_na_borda():
    """Prints 1 (10/12): a parede alta escondia o roteador e a câmera do Wi-Fi ficava atrás dela; o cabo azul cruzava
    gabinete, pernas da mesa e aparador; etiquetas 3D cortavam na borda nas cenas com painel."""
    assert "MURO = 1.1" in JS and "const RT_PLANO = { pos: V(-2.2, 1.55, 0.75)" in JS
    assert "const zR = FUNDO + 0.03;" in JS and "V(GAB.x, 0.12, GAB.z - 0.24)" in JS
    for cena in ("latencia", "jitter", "perda", "cabo_x_wifi", "carga", "onde"):
        bloco = JS.split(f"id === '{cena}')")[1].split("else if (id ===")[0]
        assert "ap(ET" not in bloco, cena


def test_18_legenda_e_titulo_com_prefixo_da_serie():
    assert ROT["publicacao"]["tiktok"]["legenda"].startswith("Redes na Prática #18 | Internet rápida e o jogo travando?!")
    assert ROT["publicacao"]["youtube"]["titulo"].startswith("Redes na Prática #18 | ")
    assert len(ROT["publicacao"]["youtube"]["tags"]) >= 15
