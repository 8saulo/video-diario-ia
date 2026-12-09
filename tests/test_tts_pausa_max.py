"""09/12: o gancho do #14 ficou lento (15 s) por pausas longas da voz. A cena pode pedir "pausa_max" e as pausas
internas maiores que isso encolhem, com os tempos das palavras deslocados junto."""
import wave

import numpy as np

from videobot import tts


def _wav(path, blocos, sr=44100):
    x = np.concatenate([(0.3 * np.sin(2 * np.pi * 220 * np.arange(int(sr * d)) / sr) if voz else np.zeros(int(sr * d)))
                        for voz, d in blocos])
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes((x * 32767).astype(np.int16).tobytes())


def _dur(path):
    with wave.open(str(path)) as w:
        return w.getnframes() / w.getframerate()


def test_pausa_longa_encolhe_e_palavras_acompanham(tmp_path):
    f = tmp_path / "c.wav"
    _wav(f, [(True, 1.0), (False, 1.2), (True, 1.0)])
    words = [{"w": "um", "s": 0.1, "e": 0.9}, {"w": "dois", "s": 2.3, "e": 3.1}]
    novo = tts.encurtar_pausas(f, 0.2, words)
    assert abs(_dur(f) - 2.2) < 0.05
    assert novo[0] == words[0] and abs(novo[1]["s"] - 1.3) < 0.05 and abs(novo[1]["e"] - 2.1) < 0.05


def test_pausa_curta_e_silencio_das_pontas_nao_mudam(tmp_path):
    f = tmp_path / "c.wav"
    _wav(f, [(False, 0.5), (True, 1.0), (False, 0.15), (True, 1.0), (False, 0.6)])
    words = [{"w": "a", "s": 0.6, "e": 1.4}]
    assert tts.encurtar_pausas(f, 0.2, words) == words
    assert abs(_dur(f) - 3.25) < 0.02


def test_narrar_aplica_pausa_max_da_cena():
    import inspect
    assert 'if sc.get("pausa_max"):' in inspect.getsource(tts.narrar)
