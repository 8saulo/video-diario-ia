"""Episódio #07 (OTDR: lendo o gráfico, 03/12): cena 3D própria, diagramas novos e roteiro tecnicamente correto.
O usuário pediu qualidade acima de uma referência de OTDR em 2D: aqui o pulso corre pelo cabo real e o traço se desenha
num holograma alinhado com a rota (o gráfico é o mapa da fibra), com corte da fibra mostrando o retroespalhamento."""
from __future__ import annotations

import json
import re
from pathlib import Path

import yaml

RAIZ = Path(__file__).resolve().parents[1]
CFG = yaml.safe_load((RAIZ / "config.yml").read_text(encoding="utf-8"))
ROT = json.loads((RAIZ / "roteiros" / "redes_ep07.json").read_text(encoding="utf-8"))
JS = (RAIZ / "engine" / "videos" / "redes07.js").read_text(encoding="utf-8")
ENG = (RAIZ / "engine" / "engine.js").read_text(encoding="utf-8")
CENAS = [sc for ch in ROT["chapters"] for sc in ch["scenes"]]
TXT = " ".join(sc["text"] for sc in CENAS)


def test_episodio_07_tem_cena_propria_sem_reaproveitar_os_anteriores():
    assert ROT["cena3d"] == "video:redes07" and "window.VIDEO3D.redes07 = M3" in JS
    proprias = ("aparelhoOtdr", "bobinaLancamento", "hologramaTraco", "nucleoFibra", "pulsoNaRota", "arvoreCaida", "posteMadeira", "abrigoPop")
    for ant in ("redes02", "redes03", "redes04", "redes05", "redes06"):
        js = (RAIZ / "engine" / "videos" / f"{ant}.js").read_text(encoding="utf-8")
        for f in proprias:
            r = rf"function {f}\("
            assert re.search(r, JS) and not re.search(r, js), (f, ant)
    pecas = set(re.findall(r"'([a-z_]+)'", re.search(r"M3\.PECAS = \[([^\]]+)\]", JS).group(1)))
    assert {sc["params"]["peca"] for sc in CENAS} <= pecas
    assert "Math.random" not in JS, "quadros fora de ordem: tudo é função do tempo"
    assert not re.search(r"\.(glb|gltf|obj)\b", JS, re.I), "3D só em código"


def test_07_cada_cena_tem_plano_de_camera_que_se_move():
    for cena in CENAS:
        assert f"case '{cena['id']}'" in JS, f"cena {cena['id']} sem plano de câmera próprio"
    planos = JS[JS.index("function plano("):JS.index("// ---------------------------------------------------------------- render")]
    for bloco in re.split(r"\n      case ", planos)[1:]:
        assert re.search(r"\b(s|u|k|lt|xp)\b", bloco) or "_camEventos" in bloco, "todo plano depende do tempo da cena"
    assert "M3._camEventos = c" in JS and "(lt - tn + 0.5) / 0.9" in JS, "eventos: câmera calculada no render a partir de lt"


def test_traco_do_holograma_e_da_tela_batem_com_a_rota():
    """O rompimento do traço (nivel) fica no mesmo X do rompimento no mundo, e a fala diz o mesmo quilômetro."""
    assert "const X_CEO = 105, X_ROMPE = 150" in JS and "const KM = 100" in JS
    assert "const kr = X_ROMPE / KM" in JS, "o traço despenca no quilômetro do rompimento"
    assert "um quilômetro e meio" in TXT and next(sc for sc in CENAS if sc["id"] == "rompeu")["params"]["km"] == "1.5"
    assert "'1,5 km'" in JS


def test_diagramas_novos_do_07_existem_no_motor():
    tipos = {sc["params"]["tipo"] for sc in CENAS if sc["template"] == "diagrama"}
    assert tipos == {"otdr_conta", "otdr_curva", "otdr_media", "otdr_resumo"}
    for t in tipos:
        assert f"tipo === '{t}'" in ENG


def test_conta_do_otdr_fecha():
    """distância = velocidade × tempo ÷ 2: 200.000 km/s × 15 µs ÷ 2 = 1,5 km (a mesma conta na fala e no diagrama)."""
    assert abs(200_000 * 15e-6 / 2 - 1.5) < 1e-9
    assert "200.000 km/s × 15 µs ÷ 2" in ENG and "= 1,5 km" in ENG and "÷ 2: o tempo é de ida e volta" in ENG
    t = TXT.lower()
    assert "duzentos mil quilômetros por segundo" in t and "quinze microssegundos" in t and "divide por dois" in t


def test_media_bidirecional_fecha():
    assert abs((-0.06 + 0.20) / 2 - 0.07) < 1e-9
    assert "(−0,06 + 0,20) ÷ 2" in ENG and "0,07 dB de perda real" in ENG


def test_roteiro_07_tecnicamente_correto_e_cabe_no_shorts():
    assert not re.search(r"\d", TXT), "números por extenso para a voz"
    assert len(TXT.split()) <= 360
    t = TXT.lower()
    assert "retroespalhamento" in t and "reflexo forte" in t
    assert "emenda por fusão ou curva" in t and "pico com degrau é conector" in t and "fim da fibra, ou o rompimento" in t
    assert "mil quinhentos e cinquenta" in t and "curva, não emenda" in t, "curva cresce em 1550"
    assert "meça dos dois lados e faça a média" in t, "ganho falso de emenda"
    assert "bobina de lançamento" in t and "cego" in t, "zona morta"
    assert "desconta as sobras de cabo" in t, "distância do OTDR é comprimento de fibra, não de rota"
    assert "mil seiscentos e vinte e cinco" in t and "upload" in t, "rede ativa: comprimento de onda de monitoramento"
    assert not re.search(r"\b(descida|subida)\b", t)
    assert CENAS[-1]["text"] == "No próximo vídeo, vamos aprender o que os LEDs da ONU estão dizendo."
    assert CFG["serie"]["episodios"][6]["titulo"] == ROT["serie"]["titulo"]
    assert ROT["thumb"]["serie"]["ep"] == 7 and ROT["publicacao"]["youtube"]["titulo"].startswith("Redes na Prática #07 |")


def test_otdr_falado_letra_por_letra():
    assert CFG["narracao"]["pronuncia"]["OTDR"] == "Ó-Tê-Dê-Érre"
    from videobot.tts import falado
    assert falado("O OTDR mede em dB e dBm", CFG["narracao"]["pronuncia"]) == "O Ó-Tê-Dê-Érre mede em dê-bê e dê-bê-ême"


def test_07_espera_aprovacao_antes_de_renderizar():
    assert ROT["render_cedo"] is True and isinstance(ROT["aprovado"], bool)


def test_07_gancho_mostra_a_arvore_rompendo_o_cabo():
    """03/12 (revisão): o gancho abre com a árvore tombando e o cabo arrebentando (faíscas), depois o drone recua."""
    assert "function quedaArvore(" in JS and "Q_ESTALO" in JS and "CABO_INTEIRO.visible = !rompido" in JS
    assert "FAISCAS" in JS and "if (id === 'gancho')" in JS


def test_07_leitura_dos_eventos_e_no_holograma_no_tempo_da_fala():
    """03/12 (revisão): a cena 'eventos' saiu do painel 2D: cada evento acende no holograma, com feixe até o objeto real
    (DIO, CEO, árvore), na hora em que a narração diz a palavra (legenda com tempo, ou posição no texto)."""
    ev = next(sc for sc in CENAS if sc["id"] == "eventos")
    assert ev["template"] == "headline" and ev["params"]["peca"] == "mapa"
    assert "function quando(" in JS and "ST.captions" in JS
    for chave in ("'linha'", "'degrau'", "'conector'", "'despenca'"):
        assert f"quando(seg, {chave})" in JS
    t = ev["text"].lower()
    assert t.index("linha descendo") < t.index("degrau para baixo") < t.index("pico com degrau") < t.index("despenca")
    assert "function destaca(" in JS and "function tabelaEventos(" in JS


def test_07_sobras_acendem_quando_a_fala_diz_sobras():
    assert "quando(seg, 'sobras')" in JS and "SOBRAS.forEach" in JS and "o.x < X_ROMPE" in JS
    assert "sobras de cabo" in next(sc for sc in CENAS if sc["id"] == "rompeu")["text"]
