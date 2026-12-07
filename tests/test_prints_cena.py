"""Prints da cena no GitHub (07/12): o PC do usuário travava; os quadros de aprovação passaram a ser renderizados pelo
workflow "Prints da cena". Protege a leitura dos quadros, a narração estimada e o workflow (inputs por env, artefato)."""
from __future__ import annotations

from pathlib import Path

from videobot import prints_cena

RAIZ = Path(__file__).resolve().parents[1]


def test_ler_quadros_por_cena():
    assert prints_cena.ler_quadros("gancho=0.3,0.9; start=0.5;") == {"gancho": [0.3, 0.9], "start": [0.5]}


def test_narracao_estimada_tem_palavras_em_ordem_e_duracao_minima():
    rot = {"chapters": [{"scenes": [{"id": "a", "text": "um dois"}, {"id": "b", "text": " ".join(["x"] * 20)}]}]}
    n = prints_cena.narracao_estimada(rot)["cenas"]
    assert n["a"]["dur"] == 3.0 and n["b"]["dur"] == 20 * 0.36
    ss = [w["s"] for w in n["b"]["words"]]
    assert ss == sorted(ss) and ss[0] == 0


def test_workflow_passa_inputs_por_env_e_sobe_os_prints():
    wf = (RAIZ / ".github" / "workflows" / "prints-cena.yml").read_text(encoding="utf-8")
    assert "python -m videobot.prints_cena \"$ROTEIRO\" saida/prints \"$QUADROS\"" in wf
    assert "ROTEIRO: ${{ inputs.roteiro }}" in wf and "name: prints" in wf and "playwright install --with-deps chromium" in wf
