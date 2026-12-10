"""Pauta do dia: tema escolhido com antecedência para uma data (config.yml → pautas).

  pautas:
    "2026-11-22":
      tema: "O IPO da Anthropic"
      formatos: [curto, longo]          # a rotina do dia faz os dois (um job do GitHub para cada)
      buscas_fatos: [...]               # buscas web garantidas na checagem de fatos
      angulo: "..."                     # ângulo do vídeo (vai para o roteiro)
      financas: true                    # roteiro inclui "não é recomendação de investimento"
      formato: longo                    # pauta só deste formato; o outro formato do dia segue automático
      config: {...}                     # qualquer trecho do config.yml só para esse dia (voz, paleta, estilo do roteiro...)

Vale quando a execução não traz tema próprio (agendada, disparada pelo PC ou manual sem tema).
Este módulo só depende de PyYAML: o job "checar" do GitHub o usa antes de instalar o projeto.
"""
from __future__ import annotations

import argparse
import copy
import datetime as dt
import json
import os
import sys
from pathlib import Path


def _merge(a: dict, b: dict) -> dict:
    out = copy.deepcopy(a)
    for k, v in (b or {}).items():
        out[k] = _merge(out[k], v) if isinstance(v, dict) and isinstance(out.get(k), dict) else copy.deepcopy(v)
    return out


def do_dia(cfg: dict, data: dt.date, formato: str | None = None) -> dict | None:
    """Pauta da data. Com 'formato' na pauta, ela só vale para esse formato (o outro segue automático)."""
    p = (cfg.get("pautas") or {}).get(data.isoformat())
    if not (isinstance(p, dict) and str(p.get("tema") or "").strip()):
        return None
    if formato is not None and p.get("formato") and p["formato"] != formato:
        return None
    return p


def aplicar(cfg: dict, data: dt.date) -> dict | None:
    """Põe a pauta da data em cfg (tema fixo, buscas, ângulo e os ajustes do dia). Devolve a pauta ou None."""
    p = do_dia(cfg, data, cfg.get("formato") or "curto")
    if not p:
        return None
    novo = _merge(cfg, p.get("config") or {})
    cfg.clear(); cfg.update(novo)
    t = cfg.setdefault("tema", {})
    t["tema_fixo"] = str(p["tema"]).strip()
    if p.get("buscas_fatos"):
        t["buscas_fatos"] = [str(b) for b in p["buscas_fatos"] if str(b).strip()]
    if p.get("angulo"):
        t["angulo"] = str(p["angulo"]).strip()
    if p.get("roteiro_fixo"):  # roteiro pronto (storyboard do usuário): sem pesquisa, checagem nem IA escrevendo
        t["roteiro_fixo"] = str(p["roteiro_fixo"]).strip()
    if p.get("financas") is not None:
        t["financas"] = bool(p["financas"])
    return p


DIAS_SEMANA = {"segunda": 0, "terca": 1, "terça": 1, "quarta": 2, "quinta": 3, "sexta": 4, "sabado": 5, "sábado": 5, "domingo": 6}


def dia_do_longo(cfg: dict, data: dt.date) -> bool:
    """config.yml → longo_semanal: dia da semana em que a rotina também faz um vídeo longo ("" desliga)."""
    d = str(cfg.get("longo_semanal") or "").strip().lower().split("-")[0]
    return d in DIAS_SEMANA and data.weekday() == DIAS_SEMANA[d]


def formatos(cfg: dict, data: dt.date, evento: str = "schedule", formato_in: str = "", tema_in: str = "", refazer: str = "",
             raiz: Path | None = None) -> list[str]:
    """Formatos que a rotina do dia gera. Com pauta (e sem tema/refazer pedidos na execução): os da pauta. Dia da série
    com o episódio sem roteiro: sem curto (nada de tema sorteado no lugar do episódio)."""
    fs = _formatos(cfg, data, evento, formato_in, tema_in, refazer)
    if not (refazer.strip() or tema_in.strip()) and (episodio_sem_roteiro(cfg, data, raiz) or episodio_na_fila(cfg, data, raiz)):
        fs = [f for f in fs if f != "curto"]
    return fs


def episodio_na_fila(cfg: dict, data: dt.date, raiz: Path | None = None) -> bool:
    """10/12: episódio aprovado que está na fila do GitHub (roteiro com "fila": true, fila-serie.yml). A fila renderiza,
    agenda no YouTube e grava o histórico; a rotina diária não gera o mesmo episódio de novo."""
    if str(os.environ.get("SERIE_EPISODIO") or "").strip():
        return False
    r = roteiro_do_episodio(cfg, data, raiz)
    return bool(r and r.get("fila"))


def _formatos(cfg: dict, data: dt.date, evento: str, formato_in: str, tema_in: str, refazer: str) -> list[str]:
    padrao = [formato_in or cfg.get("formato") or "curto"]
    if refazer.strip() or tema_in.strip():
        return padrao
    if evento != "schedule" and formato_in:  # disparo manual escolhendo o formato: só ele (ex.: refazer o longo que falhou)
        return padrao
    p = do_dia(cfg, data)
    if not p or p.get("formato"):  # sem pauta, ou pauta de um formato só: o dia segue a rotina automática
        base = [cfg.get("formato") or "curto"] if evento == "schedule" else padrao
        if not formato_in and dia_do_longo(cfg, data) and "longo" not in base:
            base.append("longo")  # um longo por semana, além do curto de todo dia
        if p and evento == "schedule" and p["formato"] in ("curto", "longo") and p["formato"] not in base:
            base.append(p["formato"])
        return base
    fs = [f for f in (p.get("formatos") or []) if f in ("curto", "longo")]
    return list(dict.fromkeys(fs)) or padrao


def _arquivo_do_episodio(cfg: dict, data: dt.date, raiz: Path | None = None) -> Path | None:
    """Caminho do roteiro próprio (roteiros/redes_epNN.json) do episódio que sai em `data` (exista ou não), ou None se
    não é dia da série. Só PyYAML aqui (o job "checar" usa antes de instalar o projeto): repete a conta do número do
    episódio de serie.py."""
    s = cfg.get("serie") or {}
    if not s.get("ativo") or not s.get("roteiro_fixo") or not s.get("episodios"):
        return None
    try:
        ini = dt.date.fromisoformat(str(s.get("inicio")))
    except ValueError:
        return None
    if data < ini or (data - ini).days % max(1, int(s.get("intervalo_dias", 2))):
        return None
    raiz = raiz or Path(__file__).resolve().parents[1]
    hist = json.loads((raiz / "historico" / "temas.json").read_text(encoding="utf-8")) if (raiz / "historico" / "temas.json").exists() else []
    de_hoje = [int(h["episodio"]) for h in hist if h.get("serie") == s.get("id") and h.get("episodio") and h.get("data") == data.isoformat()]
    feitos = [int(h["episodio"]) for h in hist if h.get("serie") == s.get("id") and h.get("episodio") and h.get("data", "") < data.isoformat()]
    n = de_hoje[-1] if de_hoje else (max(feitos) if feitos else 0) + 1
    if str(os.environ.get("SERIE_EPISODIO") or "").strip():  # 10/12: fila de episódios aprovados (fila-serie.yml)
        n = int(os.environ["SERIE_EPISODIO"])
    if n > len(s["episodios"]):
        return None  # série acabou: volta o curto normal
    return raiz / str(s["roteiro_fixo"]).format(n=n)


def roteiro_do_episodio(cfg: dict, data: dt.date, raiz: Path | None = None) -> dict | None:
    """Roteiro próprio do episódio que sai em `data`, ou None se não é dia da série ou o episódio ainda não tem roteiro."""
    arq = _arquivo_do_episodio(cfg, data, raiz)
    if not arq or not arq.exists():
        return None
    return json.loads(arq.read_text(encoding="utf-8"))


def episodio_sem_roteiro(cfg: dict, data: dt.date, raiz: Path | None = None) -> bool:
    """03/12: dia da série cujo episódio ainda não tem roteiro próprio. Antes saía um curto de tema sorteado no lugar
    do episódio, quebrando a sequência; agora o dia fica sem curto até o episódio ficar pronto."""
    arq = _arquivo_do_episodio(cfg, data, raiz)
    return bool(arq and not arq.exists())


def render_cedo(cfg: dict, data: dt.date, raiz: Path | None = None) -> bool:
    """Episódio da série com cena pesada (render longo) e já aprovado: roda às 00h de Brasília em vez do horário normal."""
    r = roteiro_do_episodio(cfg, data, raiz)
    return bool(r and r.get("render_cedo") and r.get("aprovado"))


def segura_para_previa(cfg: dict, data: dt.date, formato: str, raiz: Path | None = None) -> bool:
    """01/12: episódio da série não vai direto ao YouTube. O vídeo fica pronto (artefato da execução, histórico
    gravado para a numeração seguir) e só é publicado depois que o usuário vê a prévia e dá o OK."""
    return formato == "curto" and roteiro_do_episodio(cfg, data, raiz) is not None


def mesclar_temas(remoto: list, nosso: list, limite: int = 200) -> list:
    """Dois jobs do mesmo dia (curto e longo) gravam o histórico a partir do mesmo commit: junta sem perder entrada."""
    vistos = {json.dumps(e, sort_keys=True, ensure_ascii=False) for e in remoto}
    novos = [e for e in nosso if json.dumps(e, sort_keys=True, ensure_ascii=False) not in vistos]
    return sorted(list(remoto) + novos, key=lambda e: e.get("data", ""))[-limite:]


def mesclar_arquivos(raiz: Path, temas_nosso: Path, desempenho_nosso: Path | None = None) -> None:
    """Depois de 'git reset --hard origin/main': repõe o que este job acrescentou ao histórico."""
    alvo = raiz / "historico" / "temas.json"
    remoto = json.loads(alvo.read_text(encoding="utf-8")) if alvo.exists() else []
    nosso = json.loads(temas_nosso.read_text(encoding="utf-8")) if temas_nosso.exists() else []
    alvo.write_text(json.dumps(mesclar_temas(remoto, nosso), ensure_ascii=False, indent=2), encoding="utf-8")
    if desempenho_nosso and desempenho_nosso.exists():
        d = json.loads(desempenho_nosso.read_text(encoding="utf-8") or "{}")
        if d:  # retrato mais novo do YouTube Analytics
            (raiz / "historico" / "desempenho.json").write_text(json.dumps(d, ensure_ascii=False, indent=2), encoding="utf-8")


def hoje_brasilia() -> dt.date:
    if str(os.environ.get("VIDEO_DATA") or "").strip():  # 10/12: a fila grava o episódio no dia em que ele vai ao ar
        return dt.date.fromisoformat(os.environ["VIDEO_DATA"].strip())
    from zoneinfo import ZoneInfo
    return dt.datetime.now(ZoneInfo("America/Sao_Paulo")).date()


def main(argv=None):
    import yaml
    ap = argparse.ArgumentParser(prog="videobot.pauta")
    ap.add_argument("--config", default=str(Path(__file__).resolve().parents[1] / "config.yml"))
    ap.add_argument("--data", default="")
    ap.add_argument("--evento", default="schedule")
    ap.add_argument("--formato", default="")
    ap.add_argument("--tema", default="")
    ap.add_argument("--refazer", default="")
    ap.add_argument("--cedo", action="store_true", help="imprime 1 se hoje é episódio pesado e aprovado (render às 00h)")
    ap.add_argument("--previa", action="store_true", help="imprime 1 se o vídeo deste formato hoje é episódio da série (segura para prévia)")
    ap.add_argument("--mesclar", nargs="+", metavar="ARQ", help="temas.json [desempenho.json] deste job, para juntar ao histórico atual")
    a = ap.parse_args(argv)
    if a.mesclar:
        raiz = Path(a.config).resolve().parent
        mesclar_arquivos(raiz, Path(a.mesclar[0]), Path(a.mesclar[1]) if len(a.mesclar) > 1 else None)
        return
    cfg = yaml.safe_load(Path(a.config).read_text(encoding="utf-8"))
    data = dt.date.fromisoformat(a.data) if a.data else hoje_brasilia()
    if a.cedo:
        print("1" if render_cedo(cfg, data, Path(a.config).resolve().parent) else "0")
        return
    if a.previa:
        print("1" if segura_para_previa(cfg, data, a.formato or "curto", Path(a.config).resolve().parent) else "0")
        return
    print(json.dumps(formatos(cfg, data, a.evento, a.formato, a.tema, a.refazer, Path(a.config).resolve().parent)))


if __name__ == "__main__":
    sys.exit(main())
