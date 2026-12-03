"""03/12: o usuário aprovou a voz do #08 como padrão ("ficou perfeita"): gemini-2.5-flash-preview-tts com a voz Charon,
a direção do config.yml e a emoção de cada cena. O modelo exato vai primeiro, para outra versão com nome parecido
não assumir a narração sem aprovação."""
from __future__ import annotations

import json
from pathlib import Path

import yaml

from videobot import tts

RAIZ = Path(__file__).resolve().parents[1]
N = yaml.safe_load((RAIZ / "config.yml").read_text(encoding="utf-8"))["narracao"]


def test_voz_padrao_aprovada_fica_fixa_no_config():
    assert N["gemini_voz"] == "Charon"
    assert N["gemini_modelos_preferidos"][0] == "gemini-2.5-flash-preview-tts"
    assert "telejornal de economia e tecnologia" in N["direcao"]
    voz08 = json.loads((RAIZ / "roteiros" / "voz" / "redes08_onu_leds" / "voz.json").read_text(encoding="utf-8"))
    assert voz08["modelo"] == N["gemini_modelos_preferidos"][0] and voz08["voz"] == N["gemini_voz"]


def test_modelo_aprovado_vem_antes_de_versao_nova_com_nome_parecido(monkeypatch):
    lista = {"models": [{"name": f"models/{n}", "supportedGenerationMethods": ["generateContent"]} for n in
                        ("gemini-3.0-flash-preview-tts", "gemini-2.5-pro-preview-tts", "gemini-2.5-flash-preview-tts")]}
    monkeypatch.setattr(tts, "_gemini", lambda *a, **k: (200, lista))
    ordem = tts.modelos_tts("chave-falsa", N["gemini_modelos_preferidos"])
    assert ordem[0] == "models/gemini-2.5-flash-preview-tts"
