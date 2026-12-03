"""Episódio #08 (ONU: LED PON e LOS): cena 3D própria e diagramas novos (03/12).
A sala do cliente com a ONU de verdade (POWER, PON, LOS e LAN acendendo no estado de cada cena), o drop até a CTO
no poste, a central com a OLT e o monitor de registro, e o close do conector sendo limpo."""
from __future__ import annotations

import json
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
ARQ = next(p for p in (RAIZ / "roteiros" / "redes_ep08.json", RAIZ / "roteiros" / "rascunhos" / "redes_ep08.json") if p.exists())
ROT = json.loads(ARQ.read_text(encoding="utf-8"))
JS = (RAIZ / "engine" / "videos" / "redes08.js").read_text(encoding="utf-8")
ENG = (RAIZ / "engine" / "engine.js").read_text(encoding="utf-8")
CENAS = [sc for ch in ROT["chapters"] for sc in ch["scenes"]]


def test_episodio_08_tem_cena_propria_sem_reaproveitar_os_anteriores():
    assert ROT["cena3d"] == "video:redes08" and "window.VIDEO3D.redes08 = M3" in JS
    proprias = ("onuHeroi", "roteadorCasa", "ptoParede", "posteConcreto", "ctoPoste", "dropAereo", "centralOlt", "monitorNoc", "conectorMacro", "powerMeterBancada")
    for ant in ("redes02", "redes03", "redes04", "redes05", "redes06", "redes07"):
        js = (RAIZ / "engine" / "videos" / f"{ant}.js").read_text(encoding="utf-8")
        for f in proprias:
            assert re.search(rf"function {f}\(", JS) and not re.search(rf"function {f}\(", js), (f, ant)
    pecas = set(re.findall(r"'([a-z_]+)'", re.search(r"M3\.PECAS = \[([^\]]+)\]", JS).group(1)))
    assert {sc["params"]["peca"] for sc in CENAS} <= pecas
    assert "Math.random" not in JS, "quadros fora de ordem: tudo é função do tempo"
    assert not re.search(r"\.(glb|gltf|obj)\b", JS, re.I), "3D só em código"


def test_08_cada_cena_tem_plano_de_camera():
    for cena in CENAS:
        assert f"case '{cena['id']}'" in JS, f"cena {cena['id']} sem plano de câmera próprio"


def test_08_diagramas_existem_no_motor():
    tipos = {sc["params"]["tipo"] for sc in CENAS if sc["template"] == "diagrama"}
    assert tipos == {"onu_los", "onu_los_causas", "onu_faixa_rx", "onu_registro", "onu_resumo"}
    for t in tipos:
        assert f"tipo === '{t}'" in ENG


def test_08_leds_seguem_a_fala():
    """LOS pisca nas cenas de falta de luz, PON pisca na do registro, LAN acende na palavra 'aceso',
    e na leitura dos LEDs cada um ganha destaque na hora em que a narração diz o nome."""
    assert "Object.assign(E, { pon: 0, los: 2 })" in JS and "Object.assign(E, { pon: 2, los: 0 })" in JS
    assert "quando(seg, 'aceso')" in JS
    for n in ("power", "pon", "los", "lan"):
        assert f"quando(seg, '{n}')" in JS
    t = next(sc for sc in CENAS if sc["id"] == "leds")["text"].lower()
    assert t.index("power") < t.index("pon") < t.index("los") < t.index("lan")


def test_08_valores_batem_com_a_referencia_da_serie():
    """Faixa da ONU em 1490 nm: bom de −8 a −25, crítico abaixo de −27; a leitura do cliente com LOS fica abaixo disso."""
    assert "[-8, -25, OK, 'bom']" in ENG and "[-27, -32, RUIM, 'crítico']" in ENG
    assert "−30,6: a do cliente" in ENG and "(-31.8 + (31.8 - 30.6)" in JS
    t = " ".join(sc["text"] for sc in CENAS).lower()
    assert "mil quatrocentos e noventa" in t and "menos oito e menos vinte e cinco" in t and "menos vinte e sete" in t


def test_08_conector_limpo_na_palavra_limpe():
    assert "quando(seg, 'limpe')" in JS and "MAC.sujo.forEach" in JS
    assert next(sc for sc in CENAS if sc["id"] == "dica")["params"]["peca"] == "conector"


def test_08_aprovado_e_los_falado_como_los():
    import yaml
    from videobot.tts import falado
    cfg = yaml.safe_load((RAIZ / "config.yml").read_text(encoding="utf-8"))
    assert ROT["aprovado"] is True and ARQ.parent.name == "roteiros", "aprovado: sai do rascunho para o render das 00h"
    assert falado("LOS vermelho na ONU", cfg["narracao"]["pronuncia"]) == "lós vermelho na Ó-Ene-U", "03/12: LOS se fala lós (a soletração saía LOSS)"
