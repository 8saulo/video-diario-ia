"""Episódio #04 (conector APC x UPC, 28/11): cena 3D própria, diagramas novos e roteiro tecnicamente correto."""
from __future__ import annotations

import json
import re
from pathlib import Path

import yaml

RAIZ = Path(__file__).resolve().parents[1]
CFG = yaml.safe_load((RAIZ / "config.yml").read_text(encoding="utf-8"))
ROT = json.loads((RAIZ / "roteiros" / "redes_ep04.json").read_text(encoding="utf-8"))
JS = (RAIZ / "engine" / "videos" / "redes04.js").read_text(encoding="utf-8")
ENG = (RAIZ / "engine" / "engine.js").read_text(encoding="utf-8")
CENAS = [sc for ch in ROT["chapters"] for sc in ch["scenes"]]
TXT = " ".join(sc["text"] for sc in CENAS)


def test_episodio_04_tem_cena_propria_sem_reaproveitar_os_anteriores():
    """Cada vídeo tem seus próprios modelos e cenário: nada do rack do #02 nem da bancada do #03."""
    assert ROT["cena3d"] == "video:redes04" and "window.VIDEO3D.redes04 = M3" in JS
    for ant in ("redes02", "redes03"):
        js = (RAIZ / "engine" / "videos" / f"{ant}.js").read_text(encoding="utf-8")
        for f in ("function geoFerrolho", "function conectorHeroi", "function estudio", "function mistura"):
            assert f in JS and f not in js
    pecas = set(re.findall(r"'([a-z_]+)'", re.search(r"M3\.PECAS = \[([^\]]+)\]", JS).group(1)))
    assert {sc["params"]["peca"] for sc in CENAS} <= pecas
    assert "transmission" not in JS, "sem vidro de transmissão real: o render fica rápido"
    assert "8 * Math.PI / 180" in JS, "o APC é polido a 8°"


def test_diagramas_novos_do_04_existem_no_motor():
    tipos = {sc["params"]["tipo"] for sc in CENAS if sc["template"] == "diagrama"}
    assert tipos == {"polimento", "reflexao", "mistura", "apc_upc"}
    for t in tipos:
        assert f"tipo === '{t}'" in ENG


def test_roteiro_04_tecnicamente_correto_e_cabe_no_shorts():
    assert not re.search(r"\d", TXT), "números por extenso para a voz"
    assert len(TXT.split()) <= 360
    assert "oito graus" in TXT and "cinquenta dB" in TXT and "sessenta" in TXT
    assert "corpo verde é APC, corpo azul é UPC" in TXT
    assert "na rede GPON, o padrão é o APC" in TXT
    assert "meio dB por conexão" in TXT, "mesmo valor de projeto usado no #02"
    kp = next(sc for sc in CENAS if sc["id"] == "numeros")["params"]["items"]
    assert [(i["value"], i["label"]) for i in kp] == [(50, "UPC (azul)"), (60, "APC (verde)")]
    assert CENAS[0]["text"] == "Você sabe qual a diferença do verde pro azul? Não? Fique até o final que eu te explico.", "gancho pedido em 28/11"
    assert CENAS[-1]["text"] == "No próximo vídeo, vamos ver o que a curvatura faz com a fibra."
    assert CFG["serie"]["episodios"][3]["titulo"] == "Conector APC x UPC" and "curvatura" in CFG["serie"]["episodios"][3]["proximo"]
    assert ROT["thumb"]["serie"]["ep"] == 4 and "#04" in ROT["publicacao"]["youtube"]["titulo"]


def test_fotos_do_04_existem_com_credito_e_sem_marca():
    fotos = [f for sc in CENAS for f in sc["params"].get("fotos", [])]
    assert len(fotos) >= 3
    for f in fotos:
        assert (RAIZ / "roteiros" / f["src"].replace("../roteiros/", "")).exists()
        assert "Wikimedia Commons" in f["credito"]
    cred = {c["cena"] for c in ROT["creditos_fotos"]}
    assert {Path(f["src"]).stem for f in fotos} <= cred


def test_04_so_renderiza_cedo_depois_da_aprovacao():
    """Prints e roteiro vão para o usuário antes; o render das 00h só roda com aprovado=true."""
    assert ROT["render_cedo"] is True
    assert isinstance(ROT["aprovado"], bool)
