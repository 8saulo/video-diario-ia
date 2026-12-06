"""Episódio #10 (OLT e a rede PON): cena 3D própria do bairro em maquete e os diagramas pon_* (05/12)."""
from __future__ import annotations

import json
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
ARQ = next(p for p in (RAIZ / "roteiros" / "redes_ep10.json", RAIZ / "roteiros" / "rascunhos" / "redes_ep10.json") if p.exists())
ROT = json.loads(ARQ.read_text(encoding="utf-8"))
JS = (RAIZ / "engine" / "videos" / "redes10.js").read_text(encoding="utf-8")
ENG = (RAIZ / "engine" / "engine.js").read_text(encoding="utf-8")
CENAS = [sc for ch in ROT["chapters"] for sc in ch["scenes"]]


def test_10_cena_propria_em_codigo_e_sem_sorteio():
    assert ROT["cena3d"] == "video:redes10" and "window.VIDEO3D.redes10 = M3" in JS
    pecas = set(re.findall(r"'([a-z_]+)'", re.search(r"M3\.PECAS = \[([^\]]+)\]", JS).group(1)))
    assert {sc["params"]["peca"] for sc in CENAS} <= pecas
    assert "Math.random" not in JS, "quadros fora de ordem: tudo é função do tempo"
    assert not re.search(r"\.(glb|gltf|obj)\b", JS, re.I), "3D só em código"
    assert "M3.colisao = " in JS, "toda cena nova declara as peças para o teste de colisão do CRIVO"


def test_10_cada_cena_tem_plano_de_camera_e_diagrama_no_motor():
    for cena in CENAS:
        assert f"case '{cena['id']}'" in JS, f"cena {cena['id']} sem plano de câmera"
    tipos = {sc["params"]["tipo"] for sc in CENAS if sc["template"] == "diagrama"}
    assert tipos == {"pon_arvore", "pon_divisao", "pon_download", "pon_upload", "pon_onu_rogue", "pon_resumo"}
    for t in tipos:
        assert f"tipo === '{t}'" in ENG, t


def test_10_arvore_tem_8_ctos_e_128_casas():
    """1 porta → CEO 1:8 → oito CTOs 1:16 = 128 casas, cada uma com o seu drop."""
    assert "const RUAS_X = [22, 47, 72, 97], CTO_Z = [-24, 24]" in JS
    assert "for (let j = 0; j < 16; j++)" in JS


def test_10_numeros_tecnicos_do_roteiro():
    """Números da série: 1:8 (10,5 dB) + 1:16 (13,8 dB) = 24,3 dB e classe C+; GPON 2,5/1,25 Gbps; 1490/1310 nm."""
    texto = " ".join(sc["text"] for sc in CENAS).lower()
    for f in ("cento e vinte e oito", "vinte e quatro vírgula três", "classe c mais", "mil quatrocentos e noventa",
              "mil trezentos e dez", "dois vírgula cinco", "um vírgula vinte e cinco", "vinte quilômetros"):
        assert f in texto, f
    assert "'10,5 dB'" in ENG and "'13,8 dB'" in ENG and "'splitters: 24,3 dB'" in ENG
    assert "descida" not in texto and "subida" not in texto, "tráfego é download/upload"


def test_10_upload_cada_onu_na_sua_vez_e_onu_com_defeito_derruba_a_porta():
    """No upload os pulsos sobem enfileirados (um por janela de tempo); a ONU com defeito fala sem parar e, na palavra
    'derrubar', a PON inteira fica vermelha e as janelas apagam."""
    assert "const slot = 0.11" in JS and "subidaEm(h, s, LARANJA" in JS
    assert "tQueda = quando(seg, 'derrubar')" in JS and "corArv = VERMELHO" in JS
    assert "derrubar" in next(sc for sc in CENAS if sc["id"] == "onu_rogue")["text"]


def test_10_rotulos_3d_dos_closes_nao_cobrem_a_tela():
    """Na primeira prévia os rótulos dos closes (OLT e CTO) ocupavam a tela inteira: no close ficam com poucos cm."""
    for nome in ("onde a PON começa", "SFP classe C+", "splitter: só vidro", "sem energia: 0 W"):
        alt = float(re.search(rf"etiqueta\('{re.escape(nome)}', '[^']+', ([\d.]+)", JS).group(1))
        assert alt <= 0.03, (nome, alt)


def test_10_luz_do_diagrama_se_divide_nos_splitters():
    """Aprovação: no pon_arvore só uma bolinha andava; agora 1 pulso no tronco, 8 saindo da CEO e 128 das CTOs,
    cada nível entrando quando o anterior chega no splitter (atraso 0,9 s e 1,8 s = 2 trechos de 0,45 s)."""
    bloco = ENG.split("tipo === 'pon_arvore'")[1].split("} else if (tipo ===")[0]
    assert bloco.count("Luz(") == 3 and ", 9, 0.9)" in bloco and ", 5, 1.8)" in bloco
    assert "atraso: atraso || 0" in ENG and "o.t0 * vel + o.atraso" in ENG
    assert "ap(ETQ.ceo" not in JS, "rótulo 3D da CEO aparecia cortado atrás do diagrama"


def test_10_termos_rede_pon_e_ramos_sem_arvore_nem_galho():
    """Aprovação: 'árvore PON' e 'cai todo o galho' saíram; fala do provedor: rede PON, ramos, 'a PON inteira'."""
    texto = json.dumps(ROT, ensure_ascii=False).lower()
    assert "árvore" not in texto and "galho" not in texto
    assert "rede pon" in texto and "ramos" in texto and "a pon inteira caindo junto" in texto
    assert "quando(seg, 'ramos')" in JS, "a luz dos ramos acende na palavra nova da fala"
    bloco = ENG.split("tipo === 'pon_arvore'")[1].split("tipo === 'pon_resumo'")[0] + ENG.split("tipo === 'pon_resumo'")[1].split("} else if")[0]
    assert "galho" not in bloco and "árvore'" not in bloco and "porta → ramos → clientes" in ENG


def test_10_diagnostico_mostra_quantos_clientes_cairam():
    """Quem assiste sem som lê o tamanho do problema: 1, 16 e 128 clientes, preso na frente da câmera."""
    for n in ("'1 cliente · drop e ONU'", "'16 clientes · splitter da CTO'", "'128 clientes · OLT ou tronco'"):
        assert n in JS
    assert "[ETQ.n1, ETQ.n16, ETQ.n128][fase - 1]" in JS and "C.localToWorld(V(0, 0.08 * hv, -dist))" in JS


def test_10_luz_do_diagrama_espera_as_casas():
    """A primeira onda chegava nas casas antes de elas serem desenhadas: começa em 1,5."""
    bloco = ENG.split("tipo === 'pon_arvore'")[1].split("} else if (tipo ===")[0]
    assert bloco.count("]], 1.5, ACC2c,") == 3
