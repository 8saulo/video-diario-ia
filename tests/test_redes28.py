"""Episódio #28 (BGP: como o provedor anuncia): arquipélago em 3D (cada ilha é um sistema autônomo; barcos levam o
anúncio) e os diagramas bgp_* (10/12)."""
from __future__ import annotations

import ipaddress
import json
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
ARQ = next(p for p in (RAIZ / "roteiros" / "redes_ep28.json", RAIZ / "roteiros" / "rascunhos" / "redes_ep28.json") if p.exists())
ROT = json.loads(ARQ.read_text(encoding="utf-8"))
JS = (RAIZ / "engine" / "videos" / "redes28.js").read_text(encoding="utf-8")
ENG = (RAIZ / "engine" / "engine.js").read_text(encoding="utf-8")
CENAS = [sc for ch in ROT["chapters"] for sc in ch["scenes"]]
CENA = {sc["id"]: sc for sc in CENAS}


def test_28_cena_propria_mapa_do_brasil_em_codigo_sem_sorteio():
    assert ROT["cena3d"] == "video:redes28" and "window.VIDEO3D.redes28 = M3" in JS
    pecas = set(re.findall(r"'([a-z_]+)'", re.search(r"M3\.PECAS = \[([^\]]+)\]", JS).group(1)))
    assert {sc["params"]["peca"] for sc in CENAS} <= pecas
    assert "Math.random" not in JS and not re.search(r"['\"][^'\"]*\.(glb|gltf|obj)['\"]", JS, re.I)
    for f in ("function mar()", "function brasil()", "function ilha(k)", "function rotas()", "function barco()", "function navega(", "M3.auditoria = function"):
        assert f in JS, f


def test_28_diagramas_bgp_existem_no_motor():
    tipos = {sc["params"]["tipo"] for sc in CENAS if sc["template"] == "diagrama"}
    assert tipos == {"bgp_as", "bgp_asn", "bgp_anuncio", "bgp_as_path", "bgp_transito", "bgp_ptt", "bgp_prefixo_minimo", "bgp_resumo"}
    for t in tipos:
        assert f"tipo === '{t}'" in ENG, t
    for cena in ("gancho", "redundancia", "erro", "dica", "proximo_ep"):
        assert f"case '{cena}'" in JS


def test_28_gancho_dramatico_e_o_teste_prometido_e_cumprido():
    g, d = CENA["gancho"], CENA["dica"]
    assert g["text"].startswith("Rede nova invisível na internet?! E agora?!") and "fica até o final" in g["text"].lower()
    assert len(g["text"].split()) <= 22 and g["pausa_max"] <= 0.2 and "teste" in g["text"]
    assert d["text"].startswith("O teste prometido") and d["params"]["eyebrow"] == "O teste prometido"
    assert "Corporate" in ROT["trilha"]["titulo"] and not re.search(r"\d", " ".join(sc["text"] for sc in CENAS))


def test_28_so_numeros_de_documentacao():
    """ASNs da faixa de documentação (RFC 5398: 64496–64511) e prefixos de documentação (RFC 5737 / RFC 3849)."""
    for asn in re.findall(r"as: '(\d+)'", JS):
        assert 64496 <= int(asn) <= 64511, asn
    assert "const PREFIXO = '203.0.113.0/24';" in JS
    assert ipaddress.ip_network("203.0.113.0/24").subnet_of(ipaddress.ip_network("203.0.113.0/24"))
    for p in re.findall(r"'(2001:db8[0-9a-f:]*/\d+)'", ENG):
        assert ipaddress.ip_network(p).subnet_of(ipaddress.ip_network("2001:db8::/32")), p


def test_28_caminho_de_as_cresce_a_cada_ilha_e_a_b_assume():
    assert "com ? '64500' : PREFIXO" in JS and "com ? '64501 64500' : PREFIXO" in JS and "com ? '64502 64500' : null" in JS
    assert "const caiu = lt > d * 0.3;" in JS and "navega('prov', 'b', f, VD, 'assume', '#3dff9a')" in JS
    assert "'/24 ✓'" in JS and "'/25 ✕'" in JS
    assert "'  64501 64500   (melhor)'" in JS and "'origem: AS 64500  ✓'" in JS


def test_28_mapa_do_brasil_cada_as_numa_cidade_e_ptt_em_sao_paulo():
    """Pedido do usuário (10/12): no lugar do arquipélago, o mapa do Brasil; cada AS numa cidade e o PTT em São
    Paulo. As coordenadas das cidades caem dentro do contorno do país e o PTT fica em SP."""
    assert "ptt: { lat: -23.55, lon: -46.63," in JS and "cidade: 'São Paulo'" in JS
    # 10/12 (pedido do usuário: tudo amontoado no Sudeste): cidades espalhadas pelo país
    for cid in ("Brasília", "Salvador", "Manaus", "Porto Alegre", "Fortaleza"):
        assert f"cidade: '{cid}'" in JS, cid
    contorno = [tuple(map(float, p)) for p in re.findall(r"\[(-?\d+\.?\d*), (-?\d+\.?\d*)\]", re.search(r"const CONTORNO = (\[.*?\]\]);", JS).group(1))]
    assert len(contorno) > 60

    def dentro(lon, lat):
        d = False
        for i in range(len(contorno)):
            (xi, yi), (xj, yj) = contorno[i], contorno[i - 1]
            if (yi > lat) != (yj > lat) and lon < (xj - xi) * (lat - yi) / (yj - yi) + xi:
                d = not d
        return d

    for lat, lon in re.findall(r"lat: (-?[\d.]+), lon: (-?[\d.]+)", JS):
        assert dentro(float(lon), float(lat)), (lat, lon)
    assert "new THREE.ExtrudeGeometry(sh" in JS and "function ilha(k)" in JS
    # quadros: o leste (onde ficam as cidades) enche a tela; o notebook só aparece na dica
    assert "const LARGO = { pos: V(0.25, 6.6, 7.6), alvo: V(0.25, 0.2, -0.1) };" in JS
    assert "I.pl.visible = id !== 'dica'; I.haste.visible = id !== 'dica';" in JS and "M3._nbG.visible = id === 'dica';" in JS


def test_28_legenda_e_titulo_com_prefixo_da_serie():
    assert ROT["publicacao"]["tiktok"]["legenda"].startswith("Redes na Prática #28 | Rede nova invisível na internet?!")
    assert ROT["publicacao"]["youtube"]["titulo"] == "Redes na Prática #28 | BGP: como o provedor anuncia"
    assert len(ROT["publicacao"]["youtube"]["tags"]) >= 15


def test_28_mapa_em_relevo_cidades_espalhadas_e_notebook_na_mesa():
    """Pedido do usuário (10/12): mapa chapado, cidades amontoadas e notebook flutuando. Agora o país é um bloco grosso
    com serras e rios; as cidades cobrem norte, nordeste, centro, sudeste e sul; o notebook fica numa mesa da sala do
    NOC, longe do mapa."""
    assert "const TOPO = 0.32;" in JS and "depth: TOPO - 0.03" in JS and "serra([" in JS and "rio([" in JS
    lats = [float(a) for a, _ in re.findall(r"lat: (-?[\d.]+), lon: (-?[\d.]+)", JS)]
    assert max(lats) - min(lats) > 25   # de Manaus/Fortaleza a Porto Alegre
    assert "g.position.set(40, 0, 0)" in JS and "m(RB(1.6, 0.05, 0.8, 0.01)" in JS   # a mesa do NOC
    assert "g.position.set(1.9, 0.0, 1.9)" not in JS
