"""Biblioteca MUNDO (engine/videos/mundo.js, 10/12): cidade, casas, prédios, postes, fiação e CTO em código, compartilhados
pelos episódios (pedido do usuário: voltar à qualidade do #13 para trás e melhorar de forma progressiva)."""
from __future__ import annotations

import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
JS = (RAIZ / "engine" / "videos" / "mundo.js").read_text(encoding="utf-8")
ENG = (RAIZ / "engine" / "engine.js").read_text(encoding="utf-8")


def test_mundo_so_geometria_em_codigo_sem_sorteio():
    assert "Math.random" not in JS and not re.search(r"GLTFLoader|OBJLoader|['\"][^'\"]*\.(glb|gltf|obj)['\"]", JS, re.I)


def test_mundo_exporta_as_pecas_da_cidade():
    exp = re.search(r"window\.MUNDO = \{([^}]+)\}", JS).group(1)
    nomes = {n.strip() for n in exp.split(",")}
    for n in ("ceu", "luzes", "chao", "rua", "casa", "casca", "abre", "telhado", "predio", "arvore", "carro", "poste", "rede", "cto", "bairro"):
        assert n in nomes, n
        assert f"function {n}(" in JS, n


def test_motor_carrega_mundo_antes_do_modulo_do_video():
    i, j = ENG.index("if (!window.MUNDO) await carrega('mundo');"), ENG.index("await carrega(ST.scene3d.slice(6));")
    assert i < j


def test_mundo_poste_na_altura_real_e_abre_casca_em_duas_fases():
    """Postes de 10 m com energia a 9,45 m, cordoalha a 7 m e fibra a 6,85 m; abrir a casa: primeiro o telhado sobe e
    some, depois as paredes descem."""
    assert "energia: 9.45, cordoalha: 7.0, fibra: 6.85" in JS
    corpo = JS[JS.index("function abre("):]
    corpo = corpo[:corpo.index("\n  }")]
    assert "0.55" in corpo and "0.45" in corpo and "scale.y" in corpo


def test_episodios_refeitos_usam_o_mundo():
    for ep in ("17", "20", "25", "26", "27", "29", "30"):
        js = (RAIZ / "engine" / "videos" / f"redes{ep}.js").read_text(encoding="utf-8")
        assert "MUNDO" in js and "bairro(" in js, ep
