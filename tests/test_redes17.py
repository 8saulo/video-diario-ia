"""Episódio #17 (Ping e traceroute): a rota salto a salto em 3D e os diagramas ping_*/trace_* (10/12)."""
from __future__ import annotations

import json
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
ARQ = next(p for p in (RAIZ / "roteiros" / "redes_ep17.json", RAIZ / "roteiros" / "rascunhos" / "redes_ep17.json") if p.exists())
ROT = json.loads(ARQ.read_text(encoding="utf-8"))
JS = (RAIZ / "engine" / "videos" / "redes17.js").read_text(encoding="utf-8")
ENG = (RAIZ / "engine" / "engine.js").read_text(encoding="utf-8")
CENAS = [sc for ch in ROT["chapters"] for sc in ch["scenes"]]
CENA = {sc["id"]: sc for sc in CENAS}


def test_17_cena_propria_em_codigo_sem_sorteio():
    """Cenário próprio: bancada do técnico e cinco estações numeradas como os saltos do traceroute."""
    assert ROT["cena3d"] == "video:redes17" and "window.VIDEO3D.redes17 = M3" in JS
    pecas = set(re.findall(r"'([a-z_]+)'", re.search(r"M3\.PECAS = \[([^\]]+)\]", JS).group(1)))
    assert {sc["params"]["peca"] for sc in CENAS} <= pecas
    assert "Math.random" not in JS and not re.search(r"['\"][^'\"]*\.(glb|gltf|obj)['\"]", JS, re.I)
    assert "function estacao(h, i)" in JS and "function bancada()" in JS and JS.count("{ p: V(") == 5
    assert "M3.colisao = { solidos: M3._solidos, moveis: M3._moveis }" in JS and "M3.auditoria = function" in JS


def test_17_cada_cena_tem_plano_de_camera_e_diagrama_no_motor():
    for cena in CENAS:
        assert f"case '{cena['id']}'" in JS, f"cena {cena['id']} sem plano de câmera"
    tipos = {sc["params"]["tipo"] for sc in CENAS if sc["template"] == "diagrama"}
    assert tipos == {"ping_eco", "ping_tempo", "ping_ttl", "trace_ttl", "trace_saida", "trace_salto", "trace_trava", "ping_trace_resumo"}
    for t in tipos:
        assert f"tipo === '{t}'" in ENG, t


def test_17_gancho_dramatico_curto_e_a_dica_cumpre():
    g, d = CENA["gancho"], CENA["dica"]
    assert g["text"].startswith("Internet lenta?! E agora?!") and "fica até o final" in g["text"].lower()
    assert len(g["text"].split()) <= 22 and g["pausa_max"] <= 0.2 and "dois comandos" in g["text"]
    assert "na casa, no provedor ou lá fora" in g["text"]
    assert "espantado" in g["emocao"] and "animado" in g["emocao"]
    assert d["text"].startswith("A resposta prometida") and "teste por partes" in d["text"]
    assert "Corporate" in ROT["trilha"]["titulo"]


def test_17_ttl_cai_um_por_roteador_e_o_truque_morre_no_salto_certo():
    """Cada roteador tira 1 do TTL (o destino não); no truque, a volta k leva TTL k+1 e morre no salto k+1."""
    assert "const passou = (u) => UH.slice(0, 4).filter(h => u > h + 0.002).length;" in JS
    assert "'TTL ' + (64 - passou(u))" in JS and "'TTL ' + Math.max(1, k + 1 - passou(u))" in JS
    assert "TTL um" in CENA["truque"]["text"] and "morre no primeiro roteador" in CENA["truque"]["text"]
    assert re.findall(r"\['(6[0-4])'", ENG.split("tipo === 'ping_ttl'")[1][:400]) or "['64', '63', '62', '61', '60']" in ENG


def test_17_tempos_e_ips_coerentes_entre_tela_e_diagramas():
    """Mesmos saltos e IPs de documentação na tela do notebook (tracert) e no diagrama trace_saida; o salto que conta
    mostra atraso que continua (85, 92, 95) contra o pico isolado (90 e volta a 12)."""
    for ip in ("192.168.1.1", "100.64.0.1", "172.16.5.1", "198.51.100.1", "203.0.113.10"):
        assert ip in JS and ip in ENG, ip
    assert "['1 ms', '4 ms', '85 ms', '92 ms', '95 ms']" in JS and "[1, 4, 85, 92, 95]" in ENG and "[1, 4, 90, 12, 14]" in ENG


def test_17_planos_abertos_do_alto_luz_nas_vitrines_e_sem_etiqueta_no_titulo():
    """Prints 1 e 2 (10/12): cena escura e estações amontoadas na perspectiva; no asterisco a etiqueta do salto 4
    batia no título. Câmeras mais altas, luz em cada vitrine e só a etiqueta do salto 3 no asterisco."""
    assert "const ESTRADA = { pos: V(0.1, 4.4, 3.6)" in JS and "luz.position.set(0.6, ALT + 1.6, 0.9); g.add(luz);" in JS
    assert "ap(ET[2], 0.3, '3  *  *  *', AM); aneis[2] = AMBAR;" in JS and "'4  12 ms'" not in JS


def test_17_legenda_e_titulo_com_prefixo_da_serie():
    assert ROT["publicacao"]["tiktok"]["legenda"].startswith("Redes na Prática #17 | Internet lenta?!")
    assert ROT["publicacao"]["youtube"]["titulo"] == "Redes na Prática #17 | Ping e traceroute"
    assert len(ROT["publicacao"]["youtube"]["tags"]) >= 15


def test_17_cidade_de_cima_e_transicao_para_a_fila_de_roteadores():
    """Pedido do usuário (10/12): ao mostrar os saltos, a cidade vista de cima com cada salto (casa, provedor,
    operadora, PTT, site) e depois os prédios somem e os roteadores se juntam como na cena da estrada."""
    ordem = [sc["id"] for sc in CENAS]
    assert ordem[ordem.index("trace") + 1] == "saltos"
    for w in ("casa", "provedor", "operadora", "ponto de troca de tráfego", "servidor do site"):
        assert w in CENA["trace"]["text"], w
    # 10/12 (pedido do usuário: a cidade estava muito abaixo da do #13): cidade de verdade da biblioteca MUNDO em
    # miniatura, com um prédio para cada salto, no lugar dos blocos escuros instanciados
    assert "function cidade()" in JS and "InstancedMesh" not in JS and "const CP = [" in JS
    assert "MU.bairro({" in JS and "mun.scale.setScalar(K)" in JS and "MU.predio({ w: 13, d: 13, h: HB[i] / K" in JS and "MU.ceu('noite')" in JS
    assert "NOMES_CID = ['casa', 'provedor', 'operadora', 'PTT', 'site']" in JS
    # a transição: prédios baixam e somem, os saltos vão do telhado para a posição da fila
    assert "e.g.position.copy(V(CP[i].x, HB[i], CP[i].z)).lerp(HOPS[i].p, kc)" in JS
    assert "CID.scale.y = Math.max(0.001, 1 - kc)" in JS
