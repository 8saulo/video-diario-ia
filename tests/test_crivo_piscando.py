"""10/12: o #15 foi barrado no YouTube pelo CRIVO 3D (superfícies piscando) e o CRIVO acusou o mesmo em 13 dos
episódios da fila. Estes testes protegem as correções: decalques com polygonOffset, CRIVO que respeita o offset e
peças sólidas sem faces divididas."""
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
ENG = (RAIZ / "engine" / "engine.js").read_text(encoding="utf-8")
JS = lambda n: (RAIZ / "engine" / "videos" / f"{n}.js").read_text(encoding="utf-8")


def test_engine_poe_offset_nos_decalques_e_crivo_respeita():
    """Plano pequeno (tela, placa, etiqueta) ganha polygonOffset depois do init; o CRIVO não conta como 'piscando'
    um par em que uma das superfícies tem offset (a placa de vídeo resolve a profundidade)."""
    assert "await modulo3d().init(STAGE, ST); decalques(modulo3d()); }" in ENG
    assert "function decalques(m3)" in ENG and "['PlaneGeometry', 'CircleGeometry']" in ENG and "> 4) return;" in ENG
    assert "!comOffset(h.object) && !comOffset(hs[1].object)" in ENG
    assert "decalques(m3);   // peças criadas depois do init também" in ENG


def test_mundo_sem_faces_divididas_em_casa_rodape_e_meio_fio():
    m = JS("mundo")
    assert "par(-w / 2 + E / 2, 0, E, d - 2 * E); par(w / 2 - E / 2, 0, E, d - 2 * E);" in m
    assert "BoxGeometry)(w + 0.16, 0.35, d + 0.16)" in m
    assert "BoxGeometry)(comp, 0.16, 2.06)" in m and "sd * (larg / 2 + 0.14 + 1.03)" in m


def test_episodios_sem_pecas_duplicadas_ou_rentes():
    assert JS("redes30").count("mv(1.4, 0.05, 0.7, 0xc8a27a, -2.0, 0.76, -1.75)") == 1   # tampo duplicado
    assert "BoxGeometry(P.w - 0.24, P.h - 2.32, 0.12)" in JS("redes16") and "BoxGeometry(0.12, P.h - 0.12, P.d)" in JS("redes16")
    assert "d = vert ? Math.max(ESP, L - ESP - 0.002) : ESP" in JS("redes19")
    assert "M3._moveis.push(g);   // só móvel" in JS("redes19") and "M3._solidos.push(g); M3._moveis.push(g);\n    return g;" not in JS("redes19")
    assert "BoxGeometry(larg - 0.02, BASE - LAJE, CD + 0.18)" in JS("redes20")
    assert "BoxGeometry(RACK.w + 0.02, 0.06, RACK.d + 0.02)" in JS("redes21") and "k * 0.006" in JS("redes21")
    assert "-0.2915, 0.8, 0, g)" in JS("redes27")
    assert "Math.max(0.12, L - 0.122)" in JS("redes29")
    r17 = JS("redes17")
    assert "p.rotation.x = -Math.PI / 2; M3._grade = p;   // sobre o chão da cidade" in r17


def test_17_cidade_some_antes_de_ficar_achatada():
    assert "CID.visible = kc < 0.6; CID.scale.y" in JS("redes17")
