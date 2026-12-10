"""Episódio #22 (NAT e CGNAT): bairro em maquete em 3D, a etiqueta do IP que troca a cada NAT e os diagramas nat_*
(10/12)."""
from __future__ import annotations

import json
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
ARQ = next(p for p in (RAIZ / "roteiros" / "redes_ep22.json", RAIZ / "roteiros" / "rascunhos" / "redes_ep22.json") if p.exists())
ROT = json.loads(ARQ.read_text(encoding="utf-8"))
JS = (RAIZ / "engine" / "videos" / "redes22.js").read_text(encoding="utf-8")
ENG = (RAIZ / "engine" / "engine.js").read_text(encoding="utf-8")
CENAS = [sc for ch in ROT["chapters"] for sc in ch["scenes"]]
CENA = {sc["id"]: sc for sc in CENAS}


def test_22_cena_propria_bairro_em_codigo_sem_sorteio():
    assert ROT["cena3d"] == "video:redes22" and "window.VIDEO3D.redes22 = M3" in JS
    pecas = set(re.findall(r"'([a-z_]+)'", re.search(r"M3\.PECAS = \[([^\]]+)\]", JS).group(1)))
    assert {sc["params"]["peca"] for sc in CENAS} <= pecas
    assert "Math.random" not in JS and not re.search(r"['\"][^'\"]*\.(glb|gltf|obj)['\"]", JS, re.I)
    for f in ("function casa()", "function vizinha(p, i)", "function provedor()", "function portal()", "function fone()", "function ruas()"):
        assert f in JS, f
    assert "M3.auditoria = function" in JS


def test_22_cada_cena_tem_plano_de_camera_e_diagrama_no_motor():
    for cena in CENAS:
        assert f"case '{cena['id']}'" in JS, f"cena {cena['id']} sem plano de câmera"
    tipos = {sc["params"]["tipo"] for sc in CENAS if sc["template"] == "diagrama"}
    assert tipos == {"nat_privado", "nat_traducao", "nat_porta", "nat_cgnat", "nat_faixa_100", "nat_comparar", "nat_porta_falha", "nat_solucoes", "nat_resumo"}
    for t in tipos:
        assert f"'{t}'" in ENG, t


def test_22_gancho_dramatico_e_o_teste_prometido_e_cumprido():
    g, c = CENA["gancho"], CENA["como_ver"]
    assert g["text"].startswith("A câmera não abre fora de casa?! E agora?!") and "fica até o final" in g["text"].lower()
    assert len(g["text"].split()) <= 22 and g["pausa_max"] <= 0.2 and "CGNAT" in g["text"]
    assert c["text"].startswith("O teste prometido") and c["params"]["eyebrow"] == "O teste prometido"
    assert "Corporate" in ROT["trilha"]["titulo"]


def test_22_ips_de_documentacao_e_faixa_100_64_coerentes():
    """IP público só de faixas de documentação (198.51.100.x, 203.0.113.x); WAN com CGNAT em 100.64; câmera em 192.168."""
    assert "wanPublico: '198.51.100.23'" in JS and "pub: '203.0.113.7'" in JS and "wanCg: '100.64.12.34'" in JS and "cam: '192.168.1.20'" in JS
    for ip in re.findall(r"\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b", JS + "".join(re.findall(r"tipo === 'nat_.*?(?=\} else if|\n    \}\n)", ENG, re.S))):
        assert ip.startswith(("192.168.", "198.51.100.", "203.0.113.", "100.6", "100.127.")), ip
    assert "Tx('até 100.127.255.255'" in ENG


def test_22_etiqueta_do_ip_troca_no_roteador_e_no_provedor():
    """O pacote sai da câmera com 192.168, vira o IP da WAN no roteador e, com CGNAT, o IP público no provedor."""
    assert "const tagCasa = (u) => u < CAM.uRt ? [IP.cam, '#3dff9a'] : (!cg || u < CAM.uProv) ? [wan, cg ? '#ffb020' : '#19c3ff'] : [IP.pub, '#19c3ff'];" in JS
    assert "const cg = ORDEM.indexOf(id) >= ORDEM.indexOf('cgnat') || id === 'gancho';" in JS
    assert "XIS.position.copy(CAM.foraCasa.getPointAt(CAM.uForaProv))" in JS   # com CGNAT o pedido de fora para no provedor


def test_22_enquadramentos_corrigidos_nos_prints():
    """Prints 1 a 3 (10/12): a placa do provedor e o portal ficavam atrás do título dos painéis; o anel enchia a tela no
    'IPv4 acabou'; muro e placas cortados embaixo; etiquetas e '?' em cima do painel e das casas."""
    assert "M3._placaProv.visible = id === 'porque_falha';" in JS
    assert "if (DIAG.includes(id)) { M3._portal.visible = false; M3._fone.visible = false; }" in JS
    assert "{ pos: V(3.2, 2.6, 2.6), alvo: V(0, 1.4, -9.5) }" in JS
    assert "const CASA_PLANO = { pos: V(0.4, 3.2, 7.6), alvo: V(0, 0.45, 2.3) };" in JS
    assert "Tx('?', 650, (330 + y) / 2 - 14" in ENG


def test_22_legenda_e_titulo_com_prefixo_da_serie():
    assert ROT["publicacao"]["tiktok"]["legenda"].startswith("Redes na Prática #22 | A câmera não abre fora de casa?!")
    assert ROT["publicacao"]["youtube"]["titulo"] == "Redes na Prática #22 | NAT e CGNAT"
    assert len(ROT["publicacao"]["youtube"]["tags"]) >= 15


def test_22_camera_de_fora_existe_e_o_celular_mostra_a_imagem_dela():
    """Pedido do usuário (10/12): a câmera fica do lado de fora e aparece no vídeo; o celular mostra a imagem dela
    travada (sem conexão) e, no fim do vídeo, a imagem funcionando ao vivo."""
    assert "CAMERA = V(CASA.w / 2 + 0.006" in JS and "M3._camCorpo = corpo" in JS and "corpo.lookAt(" in JS
    # a imagem é renderizada do olho da câmera: uma vez (travada) no início, e a cada quadro quando está ao vivo
    assert "new THREE.WebGLRenderTarget(512, 384)" in JS and "R.setRenderTarget(RTF); R.render(S, CSEG)" in JS
    assert "R.setRenderTarget(RTV); R.render(S, CSEG)" in JS and "const vivo = id === 'proximo_ep';" in JS
    assert "'imagem parada'" in JS and "'● AO VIVO'" in JS
    # o gancho abre na câmera do portão e corta para o celular travado
    assert "CAM_FRENTE(0.75)" in JS and "closeFone = (id === 'gancho' && lt >= d * 0.4) || id === 'proximo_ep'" in JS


def test_22_camera_presa_na_parede_com_lente_livre_e_celular_na_mao():
    """Pedido do usuário (10/12): a câmera parecia voando e a aba tampava a lente; o celular ficava num pedestal.
    Agora a câmera tem placa parafusada, braço e articulação; a aba é só por cima e recuada; o celular é segurado por
    duas mãos (ponto de vista do usuário)."""
    assert "suporte de verdade, preso na parede" in JS and "parafusos" in JS and "m(new THREE.SphereGeometry(0.014, 16, 12), grafite, JUNTA.x" in JS
    assert "CylinderGeometry(0.038, 0.038, 0.16, 28, 1, true" not in JS   # a aba antiga que cobria a lente
    assert "m(RB(0.074, 0.006, 0.14, 0.003), branco, 0, 0.034, 0.0, corpo);" in JS   # aba: termina antes da lente (z 0,07 < 0,0755)
    assert "CylinderGeometry(0.28, 0.34, 0.9, 24)" not in JS and "o celular na mão do usuário" in JS and "polegar na borda da tela" in JS


def test_22_camera_na_parede_lateral_com_placa_atras_do_corpo():
    """Pedido do usuário (10/12, 2ª rodada): a câmera ainda ficava além da quina da casa (voando) e a placa aparecia
    na frente da lente. Agora fica rente à parede lateral, dentro do comprimento dela, e a lente aponta para o portão,
    com a placa atrás do corpo."""
    assert "CAMERA = V(CASA.w / 2 + 0.006, 0.98, CASA.c.z + CASA.d / 2 - 0.12)" in JS
    assert "corpo.lookAt(V(CAMERA.x - 0.45, 0.12, CASA.c.z + CASA.d / 2 + 0.95));" in JS
    assert "CASA.w / 2 + 0.03, 0.98, CASA.c.z + CASA.d / 2 + 0.05" not in JS
