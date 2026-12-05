"""05/12: o longo virou conversa contínua (canal de telecom), inspirado nos explicativos que mais retêm no YouTube:
sem cartela "Capítulo N" nem "Cap N ·" na tela, sem capítulos na descrição, fotos/vídeos em tela cheia trocando a cada
cena em vez do cenário 3D único com objetos passando, e roteiro em linguagem simples, com laços abertos."""
import copy

from videobot import pipeline, publish, render, script_longo, util

CFG = util.carregar_config()


def _rot():
    return {"formato": "longo", "tema": "t", "chapters": [
        {"title": "Gancho", "scenes": [{"id": "a", "text": "um dois", "template": "headline", "params": {}}]},
        {"title": "Meio", "scenes": [{"id": "b", "text": "tres quatro", "template": "headline", "params": {}},
                                     {"id": "c", "text": "cinco seis", "template": "headline", "params": {}}]}]}


def _narr():
    w = [{"w": "x", "s": 0.0, "e": 0.5}]
    return {"cenas": {k: {"dur": 40.0, "wav": "", "words": w} for k in "abc"}}


def _cfg_longo():
    cfg = copy.deepcopy(CFG); cfg["formato"] = "longo"; cfg["visual"]["cena3d"] = ""
    return cfg


def test_longo_nao_tem_cartela_nem_rotulo_de_capitulo():
    data = render.montar_timeline(_rot(), _narr(), _cfg_longo())
    assert not [s for s in data["segments"] if s["kind"] == "chapter"]
    assert all(not s.get("chapterTitle") for s in data["segments"] if s["kind"] == "scene")
    assert [s["bloco"] for s in data["segments"] if s["kind"] == "scene"] == [0, 1, 1]


def test_descricao_do_longo_nao_lista_capitulos_e_corte_do_tiktok_continua():
    rot = _rot()
    data = render.montar_timeline(rot, _narr(), _cfg_longo())
    assert publish.capitulos(data, rot) == []
    corte = publish.corte_tiktok(data, rot)
    assert corte and corte["titulo"] == "Meio" and corte["frase"].startswith("tres")


def test_timeline_antiga_com_cartelas_ainda_lista_capitulos():
    data = {"segments": [{"kind": "scene", "start": 0}, {"kind": "chapter", "start": 65, "title": "B"}]}
    assert publish.capitulos(data, {"chapters": [{"title": "A"}]}) == [("00:00", "A"), ("01:05", "B")]


def test_longo_usa_visual_proprio_sem_cenario_3d_unico_nem_dossie():
    assert CFG["longo_visual"] == {"cena3d": "", "quadro": False}
    cfg = copy.deepcopy(CFG); cfg["formato"] = "longo"
    pipeline.visual_do_formato(cfg)
    assert cfg["visual"]["cena3d"] == "" and cfg["visual"]["quadro"] is False
    cur = copy.deepcopy(CFG); cur["formato"] = "curto"
    pipeline.visual_do_formato(cur)
    assert cur["visual"]["cena3d"] == CFG["visual"]["cena3d"], "o curto não muda"


def test_roteiro_longo_pede_conversa_continua_simples_e_lacos_abertos():
    r = script_longo.regras_estrutura(CFG)
    for frase in ("CONVERSA CONTÍNUA", "analogia", "LAÇOS ABERTOS", "telejornal"):
        assert frase in r, frase
    import datetime as dt
    fatos = {"tema": "Wi-Fi", "fatos": [{"id": 1, "afirmacao": "x", "fonte": "f", "url": "u"}]}
    p = script_longo.prompt_estrutura({}, fatos, CFG, dt.date(2026, 12, 6), {"caps": (5, 8), "seg": 420})
    assert "NÃO aparecem na tela" in p and "cartela" not in p
    est = {"capitulos": [{"title": "A"}, {"title": "B"}, {"title": "C"}], "promessa": "p"}
    pc = script_longo.prompt_capitulo({}, fatos, CFG, dt.date(2026, 12, 6), est, 1, 300, "fala")
    assert "nunca diga \"capítulo\"" in pc and "14 a 28 palavras" in pc
