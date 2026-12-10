"""Episódio #16 (Sem DNS, sem internet): maquete em camadas (quarto, provedor, globo) e os diagramas dns_* (10/12)."""
from __future__ import annotations

import json
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
ARQ = next(p for p in (RAIZ / "roteiros" / "redes_ep16.json", RAIZ / "roteiros" / "rascunhos" / "redes_ep16.json") if p.exists())
ROT = json.loads(ARQ.read_text(encoding="utf-8"))
JS = (RAIZ / "engine" / "videos" / "redes16.js").read_text(encoding="utf-8")
ENG = (RAIZ / "engine" / "engine.js").read_text(encoding="utf-8")
CENAS = [sc for ch in ROT["chapters"] for sc in ch["scenes"]]
CENA = {sc["id"]: sc for sc in CENAS}


def test_16_cena_propria_em_codigo_sem_sorteio_e_cenario_novo():
    """Cenário próprio (maquete: quarto do cliente, poste, provedor com o servidor DNS e o globo com raiz, .br e o
    domínio), sem modelo pronto e sem Math.random."""
    assert ROT["cena3d"] == "video:redes16" and "window.VIDEO3D.redes16 = M3" in JS
    pecas = set(re.findall(r"'([a-z_]+)'", re.search(r"M3\.PECAS = \[([^\]]+)\]", JS).group(1)))
    assert {sc["params"]["peca"] for sc in CENAS} <= pecas
    assert "Math.random" not in JS and not re.search(r"['\"][^'\"]*\.(glb|gltf|obj)['\"]", JS, re.I)
    for f in ("function quarto()", "function provedor()", "function globo()", "function poste()"):
        assert f in JS, f
    assert "M3.colisao = { solidos: M3._solidos, moveis: M3._moveis }" in JS and "M3.auditoria = function" in JS


def test_16_cada_cena_tem_plano_de_camera_e_diagrama_no_motor():
    for cena in CENAS:
        assert f"case '{cena['id']}'" in JS, f"cena {cena['id']} sem plano de câmera"
    tipos = {sc["params"]["tipo"] for sc in CENAS if sc["template"] == "diagrama"}
    assert tipos == {"dns_consulta", "dns_mais_perto", "dns_hierarquia", "dns_cache", "dns_teste_ping", "dns_nslookup", "dns_flush", "dns_resumo"}
    for t in tipos:
        assert f"tipo === '{t}'" in ENG, t


def test_16_gancho_dramatico_curto_e_o_teste_prometido_cumpre():
    """Padrão do #14/#15: problema + "E agora?!", até 22 palavras, pausas cortadas, emoção forte; a promessa (o teste
    em dois comandos) é cumprida na cena do teste (ping num IP e depois num nome)."""
    g, t = CENA["gancho"], CENA["teste"]
    assert g["text"].startswith("A internet está funcionando mas nenhum site abre?! E agora?!") and "fica até o final" in g["text"].lower()
    assert len(g["text"].split()) <= 22 and g["pausa_max"] <= 0.2 and "dois comandos" in g["text"]
    assert "espantado" in g["emocao"] and "animado" in g["emocao"]
    assert t["text"].startswith("O teste prometido, em dois comandos")
    assert "Corporate" in ROT["trilha"]["titulo"]


def test_16_tela_mostra_o_sintoma_e_o_teste_coerentes_com_a_fala():
    """No gancho a tela mostra o site que não abre E o ping respondendo; no teste o ping no IP responde e no nome
    não encontra o host; o IP da resposta (203.0.113.10) é o mesmo no 3D e nos diagramas."""
    assert "Não é possível acessar esse site" in JS and "Resposta de 8.8.8.8: tempo=14ms" in JS
    assert "encontrar o host exemplo.com.br" in JS and "IP responde, nome não: é DNS" in JS
    assert "203.0.113.10" in JS and "Tx('203.0.113.10'" in ENG and "'IP responde, nome não = DNS'" in ENG
    assert "oito ponto oito ponto oito ponto oito" in CENA["teste"]["text"]


def test_16_consulta_em_ordem_raiz_br_dominio_e_dns_fora_do_ar_fica_vermelho():
    assert "const tr = [['raiz', 'raiz'], ['br', 'final'], ['dom', 'dominio']]" in JS
    assert "dnsVivo = false" in JS and "(Math.floor(t * 3) % 2 ? 0x5a1010 : 0x200404)" in JS
    assert "raiz" in CENA["caminho"]["text"] and "ponto b r" in CENA["caminho"]["text"]


def test_16_closes_do_monitor_sem_fundo_brigando_com_o_titulo():
    """Prints 1-3 (10/12): no close do monitor a placa do provedor, o globo e o cabo aéreo cruzavam o título e a tela
    saía cortada dos lados. O que fica atrás do quarto some nos closes, a câmera recua (tela inteira) e o poste foi
    para a esquerda, fora da linha da câmera do provedor; na cena do DNS fora do ar a câmera fica na vitrine."""
    assert "M3._longe = CENA.children.filter(o => o.position.z < -1.5).concat([CABO.rua.malha]);" in JS
    assert "const close = ['gancho', 'teste', 'nslookup', 'dica', 'flush'].includes(id);" in JS
    assert "case 'gancho': return MON_FRENTE(1.4" in JS and "const POSTE = V(-0.9, 0, -2.4)" in JS
    assert "const tot = new THREE.Group(); g.add(tot);" in JS   # placa do provedor num totem, fora do close
    assert "0, 1.4, 0.418, rk);   // abaixo do título" in JS
    assert "PROV.c.z + PROV.d / 2 + 2.5), alvo: V(PROV.c.x, 1.3, RACK.z)" in JS


def test_16_cabo_da_rua_nao_atravessa_mesa_nem_poste():
    """Auditoria de 10/12 achou o cabo grosso dentro do tampo da mesa e atravessando o poste: ele corre 6 mm mais alto
    na mesa e é preso no poste pelo lado de fora."""
    assert "V(RT.x + 0.07, y + 0.006, RT.z - 0.081)" in JS and "V(POSTE.x + 0.12, POSTE_H - 0.4, POSTE.z + 0.3)" in JS


def test_16_legenda_e_titulo_com_prefixo_da_serie():
    assert ROT["publicacao"]["tiktok"]["legenda"].startswith("Redes na Prática #16 | A internet está funcionando mas nenhum site abre?!")
    assert ROT["publicacao"]["youtube"]["titulo"] == "Redes na Prática #16 | Sem DNS, sem internet"
    assert len(ROT["publicacao"]["youtube"]["tags"]) >= 15


def test_16_varios_dns_pelo_mundo_e_o_mais_perto_responde():
    """Pedido do usuário (10/12): mostrar que existem vários DNS e que, sem DNS fixado, o aparelho usa o que o roteador
    entrega (normalmente o do provedor, o mais perto); o DNS público responde pela cópia mais próxima (anycast)."""
    ordem = [sc["id"] for sc in CENAS]
    assert ordem[1:4] == ["o_que", "varios", "perto"]
    assert "milhares" in CENA["varios"]["text"] and "cópias" in CENA["varios"]["text"]
    assert "Sem DNS fixado" in CENA["perto"]["text"] and "mais perto" in CENA["perto"]["text"] and "cópia mais próxima" in CENA["perto"]["text"]
    nos = re.findall(r"tipo: '(prov|pub|outro)'", JS)
    assert nos.count("prov") == 1 and nos.count("pub") >= 5 and len(nos) >= 10
    assert "function nosDns()" in JS and "[P.prov, P.pub_perto].forEach" in JS
    assert "'provedor: o mais perto'" in JS and "'longe: demora mais'" in JS
    assert "Object.values(TORRES).forEach(o => { if (['varios', 'perto'].includes(id)) o.g.visible = false; });" in JS
