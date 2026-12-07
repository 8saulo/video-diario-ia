"""Reel de teste de OTDR (07/12), fora da série: só para não seguidores. v1 (mundo do #07 com desafio) recusada; v2/v3
corrigidas (colisões); v4 = roteiro de 30 s aprovado pelo usuário: estalo com ponta exposta, START no OTDR azul em
cima da mesa, traço sincronizado com o pulso, conta, macete com a distância de cada poste até o rompimento e final
"segue pra aprender redes na prática". Protege o combinado, a coerência dos números e as folgas de colisão."""
from __future__ import annotations

import json
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
ROT = json.loads((RAIZ / "roteiros" / "reel_otdr_teste.json").read_text(encoding="utf-8"))
JS = (RAIZ / "engine" / "videos" / "reel_otdr.js").read_text(encoding="utf-8")
CENAS = [sc for ch in ROT["chapters"] for sc in ch["scenes"]]
TXT = " ".join(sc["text"] for sc in CENAS)


def raio_poste(y):
    return 0.2 - 0.09 * y / 11


def test_reel_fora_da_serie_sem_desafio_e_sem_mandar_pra_fora_do_instagram():
    assert "serie" not in ROT and ROT["aprovado"] is False
    assert "Redes na Prática #" not in TXT and "youtube" not in json.dumps(ROT, ensure_ascii=False).lower()
    assert "desafio" not in JS and "A, B ou C" not in TXT


def test_roteiro_de_30s_na_estrutura_aprovada():
    """6 cenas, uma ideia por cena; o usuário pediu o final com "siga para aprender redes na prática"."""
    assert [sc["id"] for sc in CENAS] == ["gancho", "start", "mapa", "conta", "macete", "final"]
    assert len(TXT.split()) <= 105, "≈ 35 s na voz padrão (era 69 s na v3)"
    assert CENAS[0]["params"]["text"] == "Rompeu. Qual dos 75 postes?" and 3000 // 40 == 75
    assert "aprender redes na prática" in CENAS[-1]["text"]


def test_modulo_proprio_e_cada_cena_tem_camera():
    assert ROT["cena3d"] == "video:reel_otdr" and "window.VIDEO3D.reel_otdr = M3" in JS
    pecas = set(re.findall(r"'([a-z_]+)'", re.search(r"M3\.PECAS = \[([^\]]+)\]", JS).group(1)))
    assert {sc["params"]["peca"] for sc in CENAS} <= pecas
    for sc in CENAS:
        assert f"case '{sc['id']}'" in JS, sc["id"]
    assert "Math.random" not in JS and not re.search(r"\.(glb|gltf|obj)\b", JS, re.I)


def test_numeros_batem_na_fala_na_tela_e_na_rota():
    """Fibra até o rompimento = 1.500 m = 15 m de descida + 1.445 m de rota + 2 sobras de 20 m; poste 37 a 5 m."""
    assert "const DESCIDA = 15, SOBRA = 20, POSTES_SOBRA = [8, 22]" in JS and "const X_ROMPE = 1445, P_ROMPE = 36" in JS
    assert 15 + 1445 + 2 * 20 == 1500 and 200_000 * 15e-6 / 2 == 1.5 and 1445 - 36 * 40 == 5
    for fala in ("mil e quinhentos metros", "quinze microssegundos", "um quilômetro e meio", "trinta e sete", "cinco metros"):
        assert fala in TXT, fala
    assert "'1.500,0 m'" in JS and "'1.445 m'" in JS and "'= 1,5 km'" in JS


def test_placas_mostram_a_distancia_de_cada_poste_ate_o_rompimento():
    """Pedido do usuário: no voo pelos postes, cada poste mostra a distância até o rompimento (X_ROMPE - x do poste)."""
    assert "dist = X_ROMPE - i * VAO" in JS and "'POSTE ' + n" in JS
    assert "desenhaPainel('poste', { n: i + 1, dist: X_ROMPE - i * VAO })" in JS


def test_otdr_azul_em_cima_da_mesa_sem_marca():
    """Pedido: OTDR azul (estilo de campo) em cima de uma mesa, não no chão. Marca só aparece se for dita na cena."""
    assert "const MESA = { x: 2.7, z: -4.4, y: 0.76" in JS and "g.position.y += MESA.y + 0.001 - cx.min.y" in JS
    assert "color: 0x1b58ad" in JS and "ExtrudeGeometry(forma" in JS and "bevelEnabled: true" in JS
    assert not re.search(r"exfo|viavi|yokogawa|anritsu", JS + json.dumps(ROT, ensure_ascii=False), re.I)
    assert "otdr_dentro_do_tampo" in JS


def test_sem_colisao_cabo_poste_bobina_galho_escada():
    """Folgas por geometria (o mesmo que M3.auditoria mede no navegador)."""
    assert "const CABO_Z = POSTE_Z + 0.21;" in JS and 0.21 - 0.03 > raio_poste(6.35)
    assert "rAbr = raioPoste(yAbr) + 0.012" in JS and "const zFora = (y, folga) => POSTE_Z + raioPoste(y) + folga" in JS
    # OTDR (cantoneiras até x = -0,11 - 0,166) x bobina (x = -0,4 + 0,075)
    assert (-0.11 - 0.166) - (-0.4 + 0.075) > 0.03
    # galho: pivô abaixo dos fios e encosta no cabo
    assert "const GALHO_PIV = V(X_ROMPE + 1, 8.5, -12), GALHO_ENCOSTA = 0.32" in JS and 8.5 < 9.75
    # escada: topo por fora do poste
    assert "zTop = POSTE_Z + raioPoste(yTop) + 0.06" in JS
    assert "M3.auditoria = function" in JS


def test_hud_entre_o_titulo_e_a_marca_dagua():
    """A faixa fica com centro a 47% da altura: abaixo do título e ACIMA da marca d'água, que no 3D vertical
    desce para y≈1170 px (61%); a 60% a marca caía em cima do painel (visto nos prints da v4)."""
    assert "alt * (0.5 - 0.47)" in JS and "larg * 0.9" in JS


def test_final_escreve_siga_para_aprender_redes_na_pratica():
    """O usuário pediu o CTA escrito no final: faixa 'SIGA / para aprender / redes na prática!' quando a fala diz "segue"."""
    assert "modo === 'cta'" in JS and "'SIGA'" in JS and "redes na prática!" in JS
    assert "quando(seg, 'segue')" in JS


def test_cena_noturna_sem_luz_estourada():
    """Prints da v4: o ambiente de sala clara lavava a cena, a luz da ponta pintava o chão de ciano e a lanterna
    estourava o tampo. Ambiente contido, luz da ponta curta, lanterna fraca e tampo cinza fosco."""
    assert "envMapIntensity: ENV_K" in JS and "const ENV_K = 0.3" in JS
    assert "new THREE.PointLight(0x5fdcff, 0, 0.45, 2)" in JS
    assert "glow(0x7fe8ff, 0.06, 0)" in JS   # brilho da ponta pequeno: na v4 virava uma bola ciano no close
    assert "new THREE.PointLight(0xffd7a8, 0.35, 1.6, 2)" in JS and "std(0x6f757c" in JS
    # chão sem os riscos paralelos (fillRect fino e comprido) e capim em tufos de lâminas
    assert "g.fillRect(x, y, 1.2, 3 + 5 * hash(i + 0.9))" not in JS and "7 lâminas por tufo" in JS


def test_tela_do_otdr_nao_briga_com_a_moldura():
    """CRIVO 3D do render (07/12) acusou 'superfícies sobrepostas piscando' no START: a tela ficava 0,2 mm à frente
    da moldura preta (frente em fz+0,003) e os rótulos a 0,5 mm da carcaça. Agora tela a +1,5 mm e rótulos a 1,2 mm."""
    assert "-0.032, 0.006, fz + 0.0045, g)" in JS and "-0.032, 0.006, fz + 0.0052, g)" in JS
    assert "-0.032, 0.006, fz + 0.0032, g)" not in JS
    assert JS.count("fz + 0.0012, g)") == 2 and "fz + 0.0005, g)" not in JS
