"""03/12: rascunhos dos roteiros da série Redes na Prática (#08 a #29) em roteiros/rascunhos/.
O rascunho só vai para roteiros/ quando a cena 3D própria do episódio existir: um roteiro em roteiros/ sem
engine/videos/redesNN.js faria a rotina do dia tentar renderizar o episódio e quebrar."""
from __future__ import annotations

import json
import re
from pathlib import Path

import pytest
import yaml

RAIZ = Path(__file__).resolve().parents[1]
CFG = yaml.safe_load((RAIZ / "config.yml").read_text(encoding="utf-8"))
EPS = CFG["serie"]["episodios"]
RASC = RAIZ / "roteiros" / "rascunhos"


def _roteiro(n: int) -> tuple[Path, dict]:
    for arq in (RAIZ / "roteiros" / f"redes_ep{n:02d}.json", RASC / f"redes_ep{n:02d}.json"):
        if arq.exists():
            return arq, json.loads(arq.read_text(encoding="utf-8"))
    raise AssertionError(f"episódio {n} sem roteiro nem rascunho")


@pytest.mark.parametrize("n", range(8, len(EPS) + 1))
def test_episodio_tem_roteiro_completo_e_falavel(n):
    arq, rot = _roteiro(n)
    cenas = [sc for ch in rot["chapters"] for sc in ch["scenes"]]
    txt = " ".join(sc["text"] for sc in cenas)
    if rot.get("estilo") == "construtivo":
        # 08/12: o #13 (datacenter) segue o roteiro do próprio usuário, em estilo construtivo: muitas cenas curtas
        # (uma peça por fala) e texto enxuto. Continua sem números na fala e com o episódio certo da série.
        assert 14 <= len(cenas) <= 22 and 120 <= len(txt.split()) <= 240, arq.name
        assert not re.search(r"\d", txt), f"{arq.name}: números por extenso para a voz"
        assert rot["serie"]["n"] == n and rot["serie"]["titulo"] == EPS[n - 1]["titulo"] and rot["serie"]["total"] == len(EPS)
        return
    assert 12 <= len(cenas) <= 16, arq
    assert not re.search(r"\d", txt), f"{arq.name}: números por extenso para a voz"
    assert 240 <= len(txt.split()) <= 360, arq.name
    assert not re.search(r"\b(descida|subida)\b", txt.lower()), "download/upload, nunca descida/subida"
    assert rot["serie"]["n"] == n and rot["serie"]["titulo"] == EPS[n - 1]["titulo"] and rot["serie"]["total"] == len(EPS)
    assert rot["cena3d"] == f"video:redes{n:02d}" and rot["slug"].startswith(f"redes{n:02d}_")
    assert rot["publicacao"]["youtube"]["titulo"] == f"Redes na Prática #{n:02d} | {EPS[n - 1]['titulo']}"
    assert rot["publicacao"]["tiktok"]["legenda"] and rot["thumb"]["serie"]["ep"] == n
    assert len({sc["id"] for sc in cenas}) == len(cenas), "ids de cena únicos (a câmera usa o id)"
    for sc in cenas:
        assert sc["params"].get("peca"), (arq.name, sc["id"])
        if sc["template"] == "diagrama":
            assert sc["params"].get("tipo") and sc["params"].get("title")
    fim = cenas[-1]["text"]
    if n < len(EPS):
        assert fim.startswith("No próximo vídeo, vamos aprender ") and fim.endswith("."), "gancho do próximo episódio"
    else:
        assert "Obrigado por acompanhar" in fim, "o último episódio fecha a série agradecendo"


def test_roteiro_so_sai_do_rascunho_com_a_cena_3d_propria():
    for arq in sorted((RAIZ / "roteiros").glob("redes_ep*.json")):
        n = int(re.search(r"ep(\d+)", arq.name).group(1))
        if n >= 7:
            assert (RAIZ / "engine" / "videos" / f"redes{n:02d}.js").exists(), f"{arq.name} sem a cena 3D própria"
    for arq in sorted(RASC.glob("redes_ep*.json")):
        rot = json.loads(arq.read_text(encoding="utf-8"))
        assert rot["aprovado"] is False, "rascunho ainda não foi aprovado pelo usuário"
        assert not (RAIZ / "roteiros" / arq.name).exists(), "rascunho duplicado com o roteiro final"


@pytest.mark.parametrize("n", range(9, len(EPS) + 1))
def test_episodio_abre_com_problema_e_fecha_com_salvar_enviar_e_seguir(n):
    """04/12 (pedido do usuário, olhando os números da conta: 159 saves em 30 dias, conteúdo de referência):
    - gancho: o problema e o resultado nos três primeiros segundos, em pergunta, antes da teoria (como o
      "Onde a fibra rompeu?" do OTDR);
    - o quadro-resumo continua no fim e, com ele na tela, a voz pede para salvar para consultar no campo
      e mandar para o colega;
    - o fim anuncia o próximo episódio e dá o motivo para seguir o canal."""
    arq, rot = _roteiro(n)
    cenas = [sc for ch in rot["chapters"] for sc in ch["scenes"]]
    if rot.get("estilo") == "construtivo":
        # roteiro do usuário (08/12): pergunta no gancho, e o fim pede para salvar e seguir o perfil (sem quadro-resumo)
        assert "?" in cenas[0]["text"] and re.search(r"\bsalva\b", cenas[-1]["text"].lower()) and "segue" in cenas[-1]["text"].lower(), arq.name
        return
    abertura = cenas[0]["text"].split()
    pergunta = next((i for i, w in enumerate(abertura) if w.rstrip("!").endswith("?")), 99)   # "?!" também é pergunta (#14)
    assert pergunta < 12, f"{arq.name}: a pergunta do problema tem que vir nas primeiras palavras (~3 s)"
    ultima = n == len(EPS)
    resumo = cenas[-2]
    assert resumo["id"] == "resumo", f"{arq.name}: o quadro-resumo é a penúltima cena"
    pedido = (cenas[-1] if ultima else resumo)["text"]
    assert re.search(r"\bSalv[ae]\b", pedido) and "colega" in pedido, f"{arq.name}: pedir para salvar e mandar para o colega"
    if not ultima:
        assert "Segue o canal" in cenas[-1]["text"], f"{arq.name}: motivo para seguir junto do próximo episódio"
    assert "Salva" in rot["publicacao"]["youtube"]["cta"] and "colega" in rot["publicacao"]["youtube"]["cta"]
