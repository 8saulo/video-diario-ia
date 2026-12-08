"""#13 "Como nasce um datacenter?" (08/12): estilo construtivo, cada peça surge quando a narração fala dela, e os dois
testes de redundância pedidos pelo usuário (um link cai e a internet continua; a energia cai e nada desliga).
Protege o roteiro, a ligação roteiro <-> cena 3D (palavras que disparam as peças) e os efeitos sonoros novos."""
import json
import re
import unicodedata
from pathlib import Path

import numpy as np

from videobot import audio

RAIZ = Path(__file__).resolve().parents[1]
ROT = json.loads(next(p for p in (RAIZ / "roteiros" / "redes_ep13.json", RAIZ / "roteiros" / "rascunhos" / "redes_ep13.json") if p.exists()).read_text(encoding="utf-8"))
CENAS = ROT["chapters"][0]["scenes"]
JS = (RAIZ / "engine" / "videos" / "redes13dc.js").read_text(encoding="utf-8")


def _n(s):
    s = unicodedata.normalize("NFD", str(s).lower())
    return re.sub(r"[^a-z0-9 ]", " ", "".join(c for c in s if unicodedata.category(c) != "Mn"))


def test_roteiro_e_episodio_13_da_serie_com_cena_propria():
    """Episódio 13 da série, cena 3D própria, render cedo, e ainda NÃO aprovado (prints antes de voz e render)."""
    assert ROT["serie"]["n"] == 13 and ROT["cena3d"] == "video:redes13dc" and ROT["render_cedo"] is True
    assert ROT["aprovado"] is False
    assert ROT["publicacao"]["youtube"]["titulo"].startswith("Redes na Prática #13 | ")
    assert ROT["publicacao"]["tiktok"]["legenda"].startswith("Redes na Prática #13 | ")   # prefixo pedido em 08/12


def test_ordem_das_cenas_segue_o_roteiro_do_usuario_com_a_redundancia():
    """Gancho, construção, infraestrutura, o 'mas espera', o cérebro, os testes de redundância, revelação e CTA."""
    ids = [c["id"] for c in CENAS]
    assert ids == ["gancho", "terreno", "predio", "gerador", "clima", "duto", "rack", "equip", "dio", "fibra", "espera",
                   "cerebro", "operadoras", "noc", "teste_link", "teste_energia", "revela", "final"]
    m = re.search(r"const ORDEM = \[([^\]]+)\]", JS)
    assert [x.strip(" '") for x in m.group(1).split(",")] == ids


def test_palavras_que_disparam_pecas_estao_na_fala():
    """Cada peça surge no instante da palavra (quando(seg, palavra)); a palavra tem de existir na fala da cena dela."""
    falas = {c["id"]: " " + _n(c["text"]) + " " for c in CENAS}
    for cena, palavra in re.findall(r"peca\([^,]+, '([a-z_]+)', '([a-z]+)'", JS):
        assert f" {palavra} " in falas[cena], (cena, palavra)
    for cena, chaves in {"gancho": ["zero"], "teste_link": ["rompe", "desvia", "continua"], "teste_energia": ["cair", "gerador", "desliga"],
                         "revela": ["precisa"], "final": ["segue"]}.items():
        for k in chaves:
            assert f" {k} " in falas[cena], (cena, k)


def test_dois_caminhos_de_fibra_e_testes_de_redundancia():
    """Redundância (pedido de 08/12): dois postes em lados opostos, dois dutos, o caminho A rompe e o B assume;
    a rua cai, o nobreak segura e o gerador liga."""
    assert "POSTE_A" in JS and "POSTE_B" in JS and "FIBRAS.dutoA" in JS and "FIBRAS.dutoB" in JS
    assert "desenhaPainel('link'" in JS and "desenhaPainel('energia'" in JS
    assert "'ASSUMIU'" in JS and "'NO AR'" in JS and "'SEGURA'" in JS and "'LIGADO'" in JS
    assert "dois caminhos" in _n(next(c["text"] for c in CENAS if c["id"] == "duto"))


def test_cena_em_codigo_sem_sorteio_e_com_auditoria():
    """3D só em código (sem GLB/GLTF/OBJ), sem Math.random, CTA escrito e auditoria de colisões para o prints_cena."""
    assert not re.search(r"['\"][^'\"]*\.(glb|gltf|obj)['\"]", JS, re.I) and "Math.random" not in JS
    assert "M3.auditoria = function" in JS and "'SIGA'" in JS and "redes na prática!" in JS
    assert "window.VIDEO3D.redes13dc = M3" in JS


def test_sons_pedidos_pelas_cenas_existem_e_soam():
    """Efeitos de construção (encaixe, energia ligando, pulso) existem, não são mudos e não estouram."""
    for c in CENAS:
        for so in c["params"].get("sons") or []:
            assert so["som"] in audio.SONS, so
            assert f" {_n(so['palavra']).strip()} " in " " + _n(c["text"]) + " ", (c["id"], so)
    for nome in ("encaixe", "liga", "pulso"):
        x = audio.SONS[nome]()
        assert x.dtype == np.float32 and 0.02 < np.abs(x).max() < 0.5, nome


def test_enquadramento_vertical_e_sem_etiquetas_sobre_o_titulo():
    """Prints de 08/12: na tela vertical a largura útil é pequena e as câmeras cortavam o terreno e o prédio; as
    etiquetas 3D brigavam com o título. Lente 52° no vertical, planos abertos longe e só as etiquetas dos caminhos
    e das operadoras (o título já nomeia as outras peças)."""
    assert "PerspectiveCamera(PORT ? 52 : 36" in JS
    assert "const MUITO_ALTO = cam(V(3, 29, 36)" in JS and "const SALA = cam(V(0.4, 4.4, 9.8)" in JS
    assert re.findall(r"rotulo\('([^']+)'", JS) == ["CAMINHO A", "CAMINHO B"]


def test_close_do_rack_cabe_abaixo_do_titulo_e_x_do_rompimento_visivel():
    """Prints 2 (08/12): no close o rack de 2 m enchia a tela e o topo (onde ficam switches e DIO) sumia atrás do
    título; o X do rompimento ficava minúsculo no plano alto. Câmera do rack recuada (+1,3 m) e mirando acima do
    meio; X com o dobro do tamanho e o teste do link mais perto."""
    assert "RACK.zf + dist + 1.3), V(RACK.xs[i], PISO + 1.6" in JS
    assert "CORTE.scale.set(2.6, 2.6, 1)" in JS
    assert "case 'teste_link': return mist(MUITO_ALTO, cam(V(8, 21, 26), V(3.2" in JS


def test_camera_entra_na_cena_para_o_painel_hud_aparecer():
    """Prints 3 (08/12): um comentário engoliu o S.add(C) e os painéis dos testes de redundância e do CTA (filhos da
    câmera) sumiram. A câmera tem de ser adicionada à cena em código, não dentro de comentário."""
    linha = next(l for l in JS.splitlines() if "C = new THREE.PerspectiveCamera" in l)
    assert "S.add(C)" in linha.split("//")[0]


def test_tela_do_noc_e_painel_concordam_e_rompimento_fica_abaixo_do_painel():
    """Prints 4 (08/12): a tela do NOC dizia 'Rua OK' enquanto o painel já dizia 'CAIU' (estado atrasado 0,15 s), e no
    teste do link o painel tapava o X do rompimento. O estado da rua muda na mesma palavra do painel e a câmera do
    teste mira acima do bloco, que desce para baixo do painel."""
    assert "const tc = quando(seg, 'cair')," in JS
    assert "cam(V(8, 21, 26), V(3.2, 3.6, 1.4))" in JS


def test_datacenter_fica_numa_cidade_e_nao_num_terreno_flutuante():
    """Pedido de 08/12 ("quero a cidade inteira, não um terreno flutuante"): quarteirões em grade em volta do bloco,
    ruas alinhadas com a rua da frente, casas baixas perto (câmeras passam por cima) e torres ao fundo; postes
    levando os cabos das operadoras para longe; auditoria garante que nenhuma câmera fica dentro de prédio ou com
    prédio na frente do alvo e que nenhum prédio invade a quadra do datacenter."""
    assert "rua(); cidade(); postes();" in JS and "function cidade()" in JS
    assert "out.predios_x_terreno" in JS and "out.cameras_livres_da_cidade" in JS
    assert "if (anel < 1) h = 1.8 + 1.8 * k;" in JS   # vizinhas baixas
    assert "linha([V(11, 0, 6.2)" in JS and "linha([V(-12.6, 0, -6.6)" in JS


def test_cidade_escura_e_baixa_atras_do_titulo():
    """Prints 6 (08/12): torres claras e altas com janelas acesas atrás do título deixavam o texto ilegível. Fachadas
    escuras de fim de tarde, poucas janelas acesas, torres mais baixas e neblina mais perto apagando o horizonte."""
    assert "const tons = [0x5a6372, 0x48515f, 0x66707e, 0x6b665f];" in JS
    assert "else h = 7 + 11 * k * k;" in JS and "new THREE.Fog(0x070b14, 48, 125)" in JS


def test_superficies_que_piscavam_no_crivo_3d_tem_folga():
    """Render de 08/12: o CRIVO 3D pegou superfícies coplanares piscando (piso x laje, grama x terra, faixa ciano x
    parede, placas do gerador, telas do NOC, faixas da rua x chão). Cada par ganhou folga maior que 4e-4 x distância
    da câmera."""
    for trecho in ["0, PISO + 0.008, 0);", "-BLOCO.fundo / 2 - 0.025", "BoxGeometry(w + 0.05, 0.18, d + 0.05), faixa",
                   "BoxGeometry(e + 0.05, 0.18, zB - zA + 0.05), faixa", "GER.d / 2 + 0.03, g);", "0, 0.33, 0.02, mon);", "faixa, x, y + 0.03, z)", "BoxGeometry(GER.w + 0.05, 0.1, GER.d + 0.05)"]:
        assert trecho in JS, trecho
    assert "GER.d / 2 + 0.002" not in JS and "PISO + 0.001, 0)" not in JS
