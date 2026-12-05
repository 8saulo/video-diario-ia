"""Pauta de um formato só (29/11): o longo de domingo usa o roteiro revisado pelo usuário e o curto do dia segue automático."""
from __future__ import annotations

import copy
import datetime as dt
import json
import re
from pathlib import Path

import yaml

from videobot import pauta

RAIZ = Path(__file__).resolve().parents[1]
CFG = yaml.safe_load((RAIZ / "config.yml").read_text(encoding="utf-8"))
DOM = dt.date(2026, 11, 29)


def _cfg(formato):
    c = copy.deepcopy(CFG)
    c["formato"] = formato
    # 04/12: a pauta real da Voyager saiu do config (canal só de telecom); a regra é testada com uma pauta igual
    c.setdefault("pautas", {})["2026-11-29"] = {"tema": "Voyager 1 a um dia-luz da Terra", "formato": "longo",
                                                 "roteiro_fixo": "roteiros/2026-11-29_voyager1_longo.json"}
    return c


def test_pauta_so_do_longo_nao_mexe_no_curto():
    c = _cfg("curto")
    assert pauta.aplicar(c, DOM) is None, "o curto do dia não recebe o tema nem o roteiro do longo"
    assert not (c.get("tema") or {}).get("roteiro_fixo")
    l = _cfg("longo")
    p = pauta.aplicar(l, DOM)
    assert p and l["tema"]["roteiro_fixo"] == "roteiros/2026-11-29_voyager1_longo.json"


def test_dia_com_pauta_de_um_formato_faz_os_dois():
    assert pauta.formatos(CFG, DOM, "schedule") == ["curto", "longo"]
    c = copy.deepcopy(CFG)
    c["pautas"] = {"2026-11-25": {"tema": "x", "formato": "longo", "roteiro_fixo": "r.json"}}
    assert pauta.formatos(c, dt.date(2026, 11, 25), "schedule") == ["curto", "longo"], "quarta: o longo da pauta entra junto do curto"


def test_cli_aplica_o_formato_antes_da_pauta():
    src = (RAIZ / "videobot" / "__main__.py").read_text(encoding="utf-8")
    assert src.index('cfg["formato"] = a.formato') < src.index("pauta.aplicar(cfg")


def test_roteiro_do_longo_29_11_corrigido():
    r = json.loads((RAIZ / "roteiros" / "2026-11-29_voyager1_longo.json").read_text(encoding="utf-8"))
    cenas = [s for ch in r["chapters"] for s in ch["scenes"]]
    txt = " ".join(s["text"] for s in cenas)
    assert r["formato"] == "longo"
    assert "milhas" not in txt and "quilômetros" in txt, "unidades brasileiras"
    assert "sessenta e um mil quilômetros por hora" in txt, "61 mil km/h, não 61 km/h"
    assert "vinte e quatro horas para chegar e voltar" not in txt, "24 h para cada lado"
    assert "duzentos e trinta e seis" not in txt and "quatro milênios" not in txt
    assert "dezessete de abril" in txt, "data da fonte da NASA para o LECP"
    assert not re.search(r"\d", txt.replace("Voyager 1", "Voyager"))
    assert 900 <= len(txt.split()) <= 1300
