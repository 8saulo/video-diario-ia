"""Episódio #05 (curvatura, 01/12): cena 3D própria, diagramas novos, roteiro tecnicamente correto, série diária
e episódio segurado para prévia (nada vai ao YouTube sem o usuário ver)."""
from __future__ import annotations

import copy
import datetime as dt
import json
import re
from pathlib import Path

import yaml

from videobot import pauta

RAIZ = Path(__file__).resolve().parents[1]
CFG = yaml.safe_load((RAIZ / "config.yml").read_text(encoding="utf-8"))
ROT = json.loads((RAIZ / "roteiros" / "redes_ep05.json").read_text(encoding="utf-8"))
JS = (RAIZ / "engine" / "videos" / "redes05.js").read_text(encoding="utf-8")
ENG = (RAIZ / "engine" / "engine.js").read_text(encoding="utf-8")
CENAS = [sc for ch in ROT["chapters"] for sc in ch["scenes"]]
TXT = " ".join(sc["text"] for sc in CENAS)


def test_episodio_05_tem_cena_propria_sem_reaproveitar_os_anteriores():
    """Cada vídeo tem seus próprios modelos e cenário: laboratório de óptica, nada do estúdio do #04 nem da bancada do #03."""
    assert ROT["cena3d"] == "video:redes05" and "window.VIDEO3D.redes05 = M3" in JS
    for ant in ("redes02", "redes03", "redes04"):
        js = (RAIZ / "engine" / "videos" / f"{ant}.js").read_text(encoding="utf-8")
        for f in ("function mesaOptica", "function curvaViva", "function microCurva", "function mandris", "function canetaVFL"):
            assert f in JS and f not in js
    pecas = set(re.findall(r"'([a-z_]+)'", re.search(r"M3\.PECAS = \[([^\]]+)\]", JS).group(1)))
    assert {sc["params"]["peca"] for sc in CENAS} <= pecas
    assert "transmission" not in JS, "sem vidro de transmissão real: o render fica rápido"
    assert "Math.random" not in JS, "quadros fora de ordem: tudo é função do tempo"


def test_diagramas_novos_do_05_existem_no_motor():
    tipos = {sc["params"]["tipo"] for sc in CENAS if sc["template"] == "diagrama"}
    assert tipos == {"reflexao_total", "macro_micro", "perda_onda", "dois_lambdas", "raio_minimo", "curvatura_resumo"}
    for t in tipos:
        assert f"tipo === '{t}'" in ENG


def test_roteiro_05_tecnicamente_correto_e_cabe_no_shorts():
    assert not re.search(r"\d", TXT), "números por extenso para a voz"
    assert len(TXT.split()) <= 360
    assert "reflexão interna total" in TXT and "ângulo limite" in TXT
    assert "macrocurvatura" in TXT and "microcurvatura" in TXT
    assert "a luz em mil quinhentos e cinquenta nanômetros perde bem mais" in TXT.lower(), "1550 sofre mais que 1310"
    assert "trinta milímetros" in TXT and "dez milímetros" in TXT, "G.652 ~30 mm; G.657.A1 10 mm"
    assert "o vídeo em" not in TXT, "a luz não é 'vídeo'"
    # raio mínimo do diagrama: G.657.A1 10 mm, A2 7,5 mm; lata de 66 mm de diâmetro = 33 mm de raio
    assert "'drop · G.657.A1', '10 mm'" in ENG and "'drop · G.657.A2', '7,5 mm'" in ENG and "lata ≈ 33 mm de raio" in ENG
    assert CENAS[-1]["text"] == "No próximo vídeo, vamos aprender a medir com o power meter."
    assert CFG["serie"]["episodios"][4]["titulo"] == ROT["serie"]["titulo"]
    assert ROT["thumb"]["serie"]["ep"] == 5 and ROT["publicacao"]["youtube"]["titulo"].startswith("Redes na Prática #05 |")


def test_fotos_do_05_existem_com_credito():
    fotos = [f for sc in CENAS for f in sc["params"].get("fotos", [])]
    assert len(fotos) >= 2
    for f in fotos:
        assert (RAIZ / "roteiros" / f["src"].replace("../roteiros/", "")).exists()
        assert "Wikimedia Commons" in f["credito"]
    assert {Path(f["src"]).stem for f in fotos} <= {c["cena"] for c in ROT["creditos_fotos"]}


def test_05_espera_aprovacao_para_render_cedo():
    """Prints e roteiro vão ao usuário antes: sem aprovado=true o render das 00h não dispara."""
    assert ROT["render_cedo"] is True and isinstance(ROT["aprovado"], bool)


def _raiz(tmp_path, hist, n=5):
    (tmp_path / "historico").mkdir(parents=True); (tmp_path / "roteiros").mkdir(parents=True)
    (tmp_path / "historico" / "temas.json").write_text(json.dumps(hist), encoding="utf-8")
    (tmp_path / "roteiros" / f"redes_ep{n:02d}.json").write_text(json.dumps({"aprovado": False}), encoding="utf-8")
    return tmp_path


def test_episodio_da_serie_fica_segurado_para_previa(tmp_path):
    """01/12: o usuário quer prints, roteiro e PRÉVIA antes de postar. Episódio com roteiro próprio não vai direto ao
    YouTube; o curto normal (sem roteiro de episódio) e o longo seguem publicando sozinhos."""
    hist = [{"data": "2026-11-30", "serie": "redes", "episodio": 4}]
    raiz = _raiz(tmp_path / "a", hist)
    dia = dt.date(2026, 12, 2)
    assert pauta.segura_para_previa(CFG, dia, "curto", raiz)
    assert not pauta.segura_para_previa(CFG, dia, "longo", raiz), "o longo não é episódio"
    sem = tmp_path / "b"; (sem / "historico").mkdir(parents=True); (sem / "historico" / "temas.json").write_text(json.dumps(hist), encoding="utf-8")
    assert not pauta.segura_para_previa(CFG, dia, "curto", sem), "sem roteiro do episódio sai o curto normal"
    # refeito no mesmo dia (o histórico já tem o #05 de hoje): continua sendo o #05, continua segurado
    raiz2 = _raiz(tmp_path / "c", hist + [{"data": "2026-12-02", "serie": "redes", "episodio": 5}])
    assert pauta.roteiro_do_episodio(CFG, dia, raiz2) == {"aprovado": False}


def test_workflow_segura_episodio_e_grava_historico():
    """O vídeo segurado fica no artefato e o histórico é gravado (a numeração do dia seguinte avança)."""
    wf = (RAIZ / ".github" / "workflows" / "video-diario.yml").read_text(encoding="utf-8")
    assert "python -m videobot.pauta --previa" in wf
    assert "success() && (env.PUBLICAR == '1' || env.PREVIA == '1')" in wf
    assert "if: success() && env.TEM_YOUTUBE == 'true' && env.PUBLICAR == '1'" in wf
    c = copy.deepcopy(CFG); assert c["serie"]["intervalo_dias"] == 1


def test_redes_fala_download_e_upload_nunca_descida_e_subida():
    """01/12: regra para todas as produções de redes: sentido do tráfego é download/upload, não descida/subida."""
    import glob
    for arq in sorted(glob.glob(str(RAIZ / "roteiros" / "redes_ep*.json"))):
        if int(re.search(r"ep(\d+)", arq).group(1)) < 5:
            continue  # do #05 em diante (os anteriores já estão publicados)
        txt = Path(arq).read_text(encoding="utf-8").lower()
        assert not re.search(r"\b(descida|subida)\b", txt), arq
    assert "download" in TXT and "upload" in TXT
    assert not re.search(r"\b(descida|subida)\b", CFG["serie"]["referencias"])
    assert "DOWNLOAD e UPLOAD" in (RAIZ / "videobot" / "serie.py").read_text(encoding="utf-8")
    assert "'download'" in ENG and "'descida'" not in ENG
