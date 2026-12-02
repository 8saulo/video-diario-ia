"""02/12: a voz do narrador mudou de um vídeo para outro mesmo com a mesma voz (Charon) e a mesma direção, porque o Gemini
varia o timbre a cada geração. O áudio aprovado pelo usuário fica em roteiros/voz/<slug>/ e o render reusa exatamente
ele; se o texto ou a direção mudarem, o hash não bate e a voz é gerada de novo."""
from __future__ import annotations

import subprocess
import wave

from videobot import tts


def _wav(p, seg=1.0):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"sine=frequency=220:duration={seg}", "-ac", "1", "-ar", "24000", str(p)], check=True)


def test_voz_aprovada_e_reusada_sem_chamar_o_gemini(tmp_path):
    rot = {"slug": "ep_teste"}
    aud = tmp_path / "a"; aud.mkdir()
    _wav(aud / "raw_0.wav", 1.5)
    pedidos = ["[curioso] Olá, mundo."]
    tts.salvar_voz(rot, pedidos, "Charon", "modelo-x", aud, raiz=tmp_path)
    assert (tmp_path / "roteiros" / "voz" / "ep_teste" / "trecho_0.flac").exists()
    novo = tmp_path / "b"; novo.mkdir()
    usado = tts.voz_aprovada(rot, pedidos, "Charon", novo, raiz=tmp_path)
    assert usado["aprovada"] is True and usado["voz"] == "Charon"
    with wave.open(str(novo / "raw_0.wav")) as w:
        assert abs(w.getnframes() / w.getframerate() - 1.5) < 0.05


def test_voz_aprovada_nao_vale_se_texto_ou_voz_mudaram(tmp_path):
    rot = {"slug": "ep_teste"}
    aud = tmp_path / "a"; aud.mkdir(); _wav(aud / "raw_0.wav")
    tts.salvar_voz(rot, ["texto antigo"], "Charon", "m", aud, raiz=tmp_path)
    assert tts.voz_aprovada(rot, ["texto novo"], "Charon", aud, raiz=tmp_path) is None
    assert tts.voz_aprovada(rot, ["texto antigo"], "Kore", aud, raiz=tmp_path) is None
    assert tts.voz_aprovada({"slug": "outro"}, ["texto antigo"], "Charon", aud, raiz=tmp_path) is None


def test_narrar_usa_a_voz_aprovada_antes_do_gemini(tmp_path, monkeypatch):
    chamou = []
    monkeypatch.setattr(tts, "voz_aprovada", lambda *a, **k: chamou.append(1) or {"provedor": "gemini", "modelo": "m", "voz": "Charon", "aprovada": True})
    monkeypatch.setattr(tts, "gemini_trecho", lambda *a, **k: (_ for _ in ()).throw(AssertionError("não devia gerar de novo")))
    src = open(tts.__file__, encoding="utf-8").read()
    assert 'usado = voz_aprovada(roteiro, pedidos, ncfg["gemini_voz"], aud)' in src
    assert "if provedor in (\"auto\", \"gemini\") and not usado:" in src
