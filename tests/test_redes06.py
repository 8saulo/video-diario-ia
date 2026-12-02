"""Episódio #06 (power meter, 02/12): cena 3D própria, diagramas novos e roteiro tecnicamente correto.
Feito depois que o 02/12 ficou sem episódio: a série é diária e o roteiro precisa existir antes do render."""
from __future__ import annotations

import json
import re
from pathlib import Path

import yaml

RAIZ = Path(__file__).resolve().parents[1]
CFG = yaml.safe_load((RAIZ / "config.yml").read_text(encoding="utf-8"))
ROT = json.loads((RAIZ / "roteiros" / "redes_ep06.json").read_text(encoding="utf-8"))
JS = (RAIZ / "engine" / "videos" / "redes06.js").read_text(encoding="utf-8")
ENG = (RAIZ / "engine" / "engine.js").read_text(encoding="utf-8")
CENAS = [sc for ch in ROT["chapters"] for sc in ch["scenes"]]
TXT = " ".join(sc["text"] for sc in CENAS)


def test_episodio_06_tem_cena_propria_sem_reaproveitar_os_anteriores():
    """Casa do cliente, power meter, inspeção, CTO no poste e power meter PON: nada dos cenários #02–#05."""
    assert ROT["cena3d"] == "video:redes06" and "window.VIDEO3D.redes06 = M3" in JS
    for ant in ("redes02", "redes03", "redes04", "redes05"):
        js = (RAIZ / "engine" / "videos" / f"{ant}.js").read_text(encoding="utf-8")
        for f in ("tecnico", "powerMeter", "escada", "casaCliente", "bairro", "postes", "inspetor", "powerMeterPon"):
            r = rf"function {f}\("
            assert re.search(r, JS) and not re.search(r, js), (f, ant)
    pecas = set(re.findall(r"'([a-z_]+)'", re.search(r"M3\.PECAS = \[([^\]]+)\]", JS).group(1)))
    assert {sc["params"]["peca"] for sc in CENAS} <= pecas
    assert "Math.random" not in JS, "quadros fora de ordem: tudo é função do tempo"


def test_leitura_do_medidor_vem_dos_params_da_cena():
    """O LCD mostra o valor dito na cena (atenção −26,1; saturação −6,2), não um número fixo."""
    por_txt = {sc["text"][:20]: sc["params"] for sc in CENAS}
    leit = [float(p.get("leitura")) for p in por_txt.values() if p.get("alerta")]
    assert -26.1 in leit and -6.2 in leit
    assert "params.leitura" in JS and "params.alerta" in JS and "params.lambda" in JS


def test_diagramas_novos_do_06_existem_no_motor():
    tipos = {sc["params"]["tipo"] for sc in CENAS if sc["template"] == "diagrama"}
    assert tipos == {"lambda_certo", "regua_dbm", "dbm_db", "power_meter_resumo"}
    for t in tipos:
        assert f"tipo === '{t}'" in ENG


def test_roteiro_06_tecnicamente_correto_e_cabe_no_shorts():
    assert not re.search(r"\d", TXT), "números por extenso para a voz"
    assert len(TXT.split()) <= 360
    t = TXT.lower()
    assert "mil quatrocentos e noventa" in t, "download do GPON em 1490 nm"
    assert "entre menos oito e menos vinte e cinco dbm, está bom" in t
    # 02/12: a faixa aceita depende de cada ONU/ONT (ficha técnica); os números são referência típica
    assert "depende de cada onu ou ont" in t and "ficha técnica" in t and "como referência" in t
    assert "ficha da ONU/ONT" in ENG
    assert "abaixo de menos vinte e sete" in t and "acima de menos oito" in t and "satura" in t
    assert "dbm é a potência" in t and "db é perda" in t
    assert "power meter pon" in t and "rajadas" in t, "upload em rajada pede power meter PON"
    assert "vídeo em" not in t
    assert CENAS[-1]["text"] == "No próximo vídeo, vamos aprender a ler o gráfico do OTDR."
    assert CFG["serie"]["episodios"][5]["titulo"] == ROT["serie"]["titulo"]
    assert ROT["thumb"]["serie"]["ep"] == 6 and ROT["publicacao"]["youtube"]["titulo"].startswith("Redes na Prática #06 |")


def test_fotos_do_06_existem_com_credito():
    fotos = [f for sc in CENAS for f in sc["params"].get("fotos", [])]
    assert fotos
    for f in fotos:
        assert (RAIZ / "roteiros" / f["src"].replace("../roteiros/", "")).exists()
    commons = [f for f in fotos if "credito" in f]
    for f in commons:
        assert "Wikimedia Commons" in f["credito"]
    assert {Path(f["src"]).stem for f in commons} <= {c["cena"] for c in ROT["creditos_fotos"]}


def test_06_usa_a_foto_real_da_cto_enviada_pelo_usuario():
    """02/12: o usuário pediu para reaproveitar a foto própria da CTO (do #02) na cena de medir na CTO. Foto dele: sem
    crédito de terceiros e fora dos créditos do Commons."""
    cacar = next(sc for sc in CENAS if "porta da CTO" in sc["text"])
    srcs = [f["src"] for f in cacar["params"]["fotos"]]
    assert "../roteiros/midia/redes02/cto_aberta.jpg" in srcs
    assert all("credito" not in f for f in cacar["params"]["fotos"])
    assert "cto_aberta" not in {c["cena"] for c in ROT["creditos_fotos"]}


def test_06_usa_as_fotos_de_campo_do_usuario_tratadas():
    """02/12: fotos enviadas pelo usuário (ponta suja no microscópio, CTO no poste, medição na CTO, power meter PON),
    recortadas em quadrado e com empresa/telefone/marca/data/endereço ocultos. Sem crédito de terceiros."""
    from PIL import Image
    por_cena = {sc["id"]: [Path(f["src"]).name for f in sc["params"].get("fotos", [])] for sc in CENAS}
    assert por_cena["limpeza"] == ["ponta_suja.jpg", "ponta_limpa.jpg"], "suja e depois limpa, no microscópio"
    assert {"cto_fechada_poste.jpg", "medicao_cto.jpg"} <= set(por_cena["cacar"])
    assert "pon_meter.jpg" in por_cena["upload"]
    assert all(len(v) <= 3 for v in por_cena.values()), "fotosFlash mostra no máximo 3 por cena"
    for n in ("ponta_suja", "ponta_limpa", "cto_fechada_poste", "medicao_cto"):
        im = Image.open(RAIZ / "roteiros" / "midia" / "redes06" / f"{n}.jpg")
        assert im.size[0] == im.size[1] >= 800, "janela da polaroide é quadrada"


def test_foto_do_power_meter_pon_aparece_inteira():
    """02/12: o medidor PON saiu cortado na polaroide quadrada. Foto alta usa inteira=true: moldura em pé e
    object-fit contain, sem corte."""
    from PIL import Image
    up = next(sc for sc in CENAS if sc["id"] == "upload")
    f = up["params"]["fotos"][0]
    assert f["inteira"] is True and "rotulo" not in f, "sem carimbo cobrindo a tela do medidor"
    w, h = Image.open(RAIZ / "roteiros" / "midia" / "redes06" / "pon_meter.jpg").size
    assert h > 2 * w, "foto original inteira, sem recorte quadrado"
    assert "f.inteira ? Math.round(lado * 1.15)" in ENG and "'flash-janela' + (f.inteira ? ' inteira' : '')" in ENG
    css = (RAIZ / "engine" / "engine.css").read_text(encoding="utf-8")
    assert ".flash-janela.inteira img { object-fit: contain; }" in css


def test_06_espera_aprovacao_e_fala_download_upload():
    assert ROT["render_cedo"] is True and isinstance(ROT["aprovado"], bool)
    assert "download" in TXT and "upload" in TXT
    assert not re.search(r"\b(descida|subida)\b", TXT.lower())


def test_06_refeito_um_so_power_meter_e_camera_sempre_em_movimento():
    """02/12: o #06 ficou estático e com um medidor por cena. Refeito: bairro inteiro, técnico articulado que anda e sobe
    a escada, UM power meter que viaja da mão para o rack, para a cintura e para a porta da CTO, e cada cena tem um
    plano de câmera próprio que muda com o tempo da cena (nada de câmera parada)."""
    assert JS.count("MED = powerMeter()") == 1 and JS.count("powerMeter()") == 2, "um único power meter no vídeo (definição + uma chamada)"
    for f in ("function andar(", "function subir(", "function pose(", "CatmullRomCurve3", "casaGen(", "arvore(", "van()"):
        assert f in JS
    for cena in CENAS:
        assert f"case '{cena['id']}'" in JS, f"cena {cena['id']} sem plano de câmera próprio"
    planos = JS[JS.index("function plano("):JS.index("// ---------------------------------------------------------------- render")]
    for bloco in re.split(r"\n      case ", planos)[1:]:
        assert re.search(r"\b(s|u|k|lt)\b", bloco), "todo plano depende do tempo da cena"
    cacar = next(sc for sc in CENAS if sc["id"] == "cacar")["params"]
    assert cacar["peca"] == "rua" and cacar["leitura_antes"] == "-27.8" and cacar["leitura"] == "-21.5"
