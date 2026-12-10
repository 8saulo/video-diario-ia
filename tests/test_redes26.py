"""Episódio #26 (Rota estática ou dinâmica?): bairro à noite em 3D (matriz, filial, provedor, links de fibra nos postes,
obra que rompe o link 1; o painel da praça é a tabela de rotas) e os diagramas rota_* (10/12; refeito no mesmo dia)."""
from __future__ import annotations

import ipaddress
import json
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
ARQ = next(p for p in (RAIZ / "roteiros" / "redes_ep26.json", RAIZ / "roteiros" / "rascunhos" / "redes_ep26.json") if p.exists())
ROT = json.loads(ARQ.read_text(encoding="utf-8"))
JS = (RAIZ / "engine" / "videos" / "redes26.js").read_text(encoding="utf-8")
ENG = (RAIZ / "engine" / "engine.js").read_text(encoding="utf-8")
CENAS = [sc for ch in ROT["chapters"] for sc in ch["scenes"]]
CENA = {sc["id"]: sc for sc in CENAS}


def test_26_cena_propria_vale_em_codigo_sem_sorteio():
    assert ROT["cena3d"] == "video:redes26" and "window.VIDEO3D.redes26 = M3" in JS
    pecas = set(re.findall(r"'([a-z_]+)'", re.search(r"M3\.PECAS = \[([^\]]+)\]", JS).group(1)))
    assert {sc["params"]["peca"] for sc in CENAS} <= pecas
    assert "Math.random" not in JS and not re.search(r"['\"][^'\"]*\.(glb|gltf|obj)['\"]", JS, re.I)
    for f in ("function bairro()", "function links()", "function matriz()", "function filial()", "function provedor()", "function obra()", "function placa()", "function desenhaPlaca(", "function notebook()"):
        assert f in JS, f
    assert "M3.auditoria = function" in JS


def test_26_cada_cena_tem_plano_de_camera_e_diagrama_no_motor():
    for cena in CENAS:
        assert f"case '{cena['id']}'" in JS, f"cena {cena['id']} sem plano de câmera"
    tipos = {sc["params"]["tipo"] for sc in CENAS if sc["template"] == "diagrama"}
    assert tipos == {"rota_tabela", "rota_mais_especifica", "rota_padrao", "rota_estatica_falha", "rota_dinamica_desvio", "rota_quando", "rota_misto", "rota_resumo"}
    for t in tipos:
        assert f"'{t}'" in ENG, t


def test_26_gancho_dramatico_e_o_desvio_prometido_e_cumprido():
    g, df = CENA["gancho"], CENA["dinamica_falha"]
    assert g["text"].startswith("O link caiu e o tráfego não desviou?! E agora?!") and "fica até o final" in g["text"].lower()
    assert len(g["text"].split()) <= 22 and g["pausa_max"] <= 0.2 and "desvia sozinho" in g["text"]
    assert df["text"].startswith("O desvio prometido") and df["params"]["title"] == "O desvio prometido"
    assert "Corporate" in ROT["trilha"]["titulo"]


def test_26_tabela_da_placa_obedece_a_rota_mais_especifica():
    """Os carros da cena seguem a regra de verdade: 10.20.30.5 casa /24 e /16 e vai pela /24 (ponte 1); 10.20.99.7 só
    casa a /16 (ponte 2); 203.0.113.10 só casa a padrão (provedor)."""
    linhas = re.search(r"const LINHAS = (\[\[.*?\]\]);", JS).group(1)
    tabela = json.loads(linhas.replace("'", '"'))
    assert tabela == [["10.20.30.0/24", "link 1"], ["10.20.0.0/16", "link 2"], ["0.0.0.0/0", "provedor"]]

    def escolhe(ip: str) -> str:
        casam = [(ipaddress.ip_network(p).prefixlen, via) for p, via in tabela if ipaddress.ip_address(ip) in ipaddress.ip_network(p)]
        return max(casam)[1]

    assert escolhe("10.20.30.5") == "link 1" and escolhe("10.20.99.7") == "link 2" and escolhe("203.0.113.10") == "provedor"
    assert "anda(CAM.p1, f, AZ, '10.20.30.5'" in JS and "anda(CAM.p2, mod(f + 0.5, 1), VD, '10.20.99.7'" in JS and "anda(CAM.prov, f, AM, '203.0.113.10'" in JS


def test_26_estatica_aponta_para_o_link_rompido_e_dinamica_troca_para_o_link_2():
    assert "caiu = ease(clamp((lt - d * 0.2) / 0.8)); morta = caiu > 0.5; real = 0;" in JS
    assert "novo = lt > d * 0.2 + 1.2;" in JS and "if (i === 0 && novo) { v = 'link 2'; cor = '#3dff9a'; }" in JS
    assert "let caiu = 0, real = -1, din = ['dinamica', 'dinamica_falha', 'misto'].includes(id)" in JS
    assert "'S  10.20.30.0/24 via link 1'" in JS and "'O  10.20.0.0/16 via link 2'" in JS


def test_26_bairro_com_links_de_fibra_e_obra_que_rompe_o_link_1():
    """Pedido do usuário (10/12): cenário novo no lugar do vale com pontes. Bairro com ruas, prédios e postes; os links
    são cabos de fibra; a obra (retroescavadeira) rompe o link 1; a matriz em corte tem gente, o rack do R1 e o
    notebook; nada de 'ponte' na cena nem nos diagramas."""
    assert "ponte" not in JS.split("(function () {", 1)[1]
    seg = ENG[ENG.index("tipo === 'rota_tabela'"):ENG.index("tipo === 'ospf_custo_soma'")]
    assert "ponte" not in seg and "'link 1'" in seg and "→ link 2" in seg
    assert "MEIO1.visible = caiu < 0.5; QUEBRA.visible = caiu >= 0.5;" in JS and "BRACO.userData.b1.rotation.z" in JS
    assert "function postes(pts)" in JS and "function barriga(top, i0, i1)" in JS
    assert "pessoa({ pose: 'sentado', teclado: true" in JS and "const r1 = placaTxt('R1'" in JS
    assert CENA["gancho"]["params"]["eyebrow"] == "O link caiu"
    # o quadro largo pega matriz, os dois links e a filial (prints 3: a matriz saía embaixo)
    assert "const DIAG = { pos: V(0.4, 22.5, 12.0), alvo: V(0.3, 3.2, -1.6) };" in JS


def test_26_legenda_e_titulo_com_prefixo_da_serie():
    assert ROT["publicacao"]["tiktok"]["legenda"].startswith("Redes na Prática #26 | O link caiu e o tráfego não desviou?!")
    assert ROT["publicacao"]["youtube"]["titulo"] == "Redes na Prática #26 | Rota estática ou dinâmica?"
    assert len(ROT["publicacao"]["youtube"]["tags"]) >= 15


def test_26_maquete_numa_cidade_viva_com_postes_de_concreto_e_fiacao():
    """Pedido do usuário (10/12): postes palito, fio sem desenho de fio e a cidade cinza e vazia. Agora a cidade da
    biblioteca MUNDO (noite, casas, prédios, árvores, carros) em escala; postes de concreto com rede de energia e
    cordoalha; o cabo de cada link na altura real da fibra."""
    assert "MU.bairro({" in JS and "MU.ceu('noite')" in JS and "MUN.scale.setScalar(K)" in JS
    assert "g = MU.poste({ acesa: true, ladoLuz: 1 })" in JS and "window.MUNDO.rede(bases, { fibra: false })" in JS
    assert "const K = 0.062, FIB = 6.85 * K;" in JS and "return top.map(p => V(p.x, FIB, p.z));" in JS
    assert "S.background = new THREE.Color(0x182236)" not in JS
