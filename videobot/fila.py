"""10/12: fila dos episódios aprovados da série (config.yml → serie.fila; .github/workflows/fila-serie.yml).

Cada episódio vai ao ar no seu dia (inicio + posição na fila) no horário da fila. Imprime, em JSON, o que falta:
  acao "render"  → sem Release: gera o vídeo, cria o Release e agenda no YouTube;
  acao "youtube" → Release pronto mas sem youtube.txt (ex.: cota de envio do YouTube no dia): só agenda.
Episódio cujo horário já passou fica fora (vai no aviso) para não publicar fora de ordem.
Só PyYAML e o gh aqui: o job "plano" roda antes de instalar o projeto.
"""
from __future__ import annotations

import datetime as dt
import json
import subprocess
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
BRT = dt.timezone(dt.timedelta(hours=-3))


def agenda(cfg: dict) -> list[dict]:
    """Episódios da fila com o dia, a hora e a tag do Release (a mesma que o pipeline cria com VIDEO_DATA)."""
    f = (cfg.get("serie") or {}).get("fila") or {}
    if not f.get("episodios"):
        return []
    ini = dt.date.fromisoformat(str(f["inicio"]))
    hora = str(f.get("hora") or "18:00")
    passo = max(1, int((cfg.get("serie") or {}).get("intervalo_dias", 1)))
    itens = []
    for i, n in enumerate(f["episodios"]):
        arq = RAIZ / "roteiros" / f"redes_ep{int(n):02d}.json"
        slug = json.loads(arq.read_text(encoding="utf-8"))["slug"] if arq.exists() else ""
        data = ini + dt.timedelta(days=i * passo)
        itens.append({"ep": int(n), "data": data.isoformat(), "hora": hora, "slug": slug,
                      "tag": f"video-{data.isoformat()}-{slug}-curto"[:90]})
    return itens


def pendentes(itens: list[dict], assets_do_release, agora: dt.datetime | None = None) -> tuple[list[dict], list[str]]:
    """assets_do_release(tag) -> lista de nomes dos anexos, ou None se o Release não existe."""
    agora = agora or dt.datetime.now(BRT)
    fila, avisos = [], []
    for it in itens:
        if not it["slug"]:
            avisos.append(f"#{it['ep']}: sem roteiros/redes_ep{it['ep']:02d}.json")
            continue
        h, m = (it["hora"].split(":") + ["0"])[:2]
        quando = dt.datetime.fromisoformat(it["data"]).replace(hour=int(h), minute=int(m), tzinfo=BRT)
        nomes = assets_do_release(it["tag"])
        if nomes is not None and "youtube.txt" in nomes:
            continue  # pronto e agendado
        if quando < agora + dt.timedelta(minutes=30):
            avisos.append(f"#{it['ep']}: o horário ({it['data']} {it['hora']}) já passou sem o vídeo agendado")
            continue
        fila.append({**it, "acao": "render" if nomes is None else "youtube"})
    return fila, avisos


def _assets_gh(tag: str):
    r = subprocess.run(["gh", "release", "view", tag, "--json", "assets", "-q", "[.assets[].name]"],
                       capture_output=True, text=True, cwd=RAIZ)
    return json.loads(r.stdout) if r.returncode == 0 and r.stdout.strip() else None


def crivo(n: int) -> list:
    """CRIVO 3D do episódio com a narração estimada, antes de narrar: episódio com defeito de câmera/cena falha em
    minutos, sem gastar a cota da voz nem horas de render (o #15 foi barrado no YouTube só depois do render)."""
    import datetime as dt2
    from . import render, util
    from .pipeline import escolher_paleta
    from .prints_cena import narracao_estimada
    cfg = util.carregar_config(); cfg["formato"] = "curto"; cfg["visual"]["paleta"] = "redes"
    escolher_paleta(cfg, [], dt2.date.today())
    r = json.loads((RAIZ / "roteiros" / f"redes_ep{n:02d}.json").read_text(encoding="utf-8"))
    return render.crivo_3d(render.montar_timeline(r, narracao_estimada(r), cfg))


def reagendar_youtube(cfg: dict, link_do_release=None, reagendar=None, agora: dt.datetime | None = None) -> list[str]:
    """11/12: horário da fila mudou (18h -> 11h): leva os vídeos já agendados no YouTube para o horário do config."""
    from . import youtube
    link_do_release = link_do_release or _youtube_do_release
    agora = agora or dt.datetime.now(BRT)
    tok = None
    feitos = []
    for it in agenda(cfg):
        h, m = (it["hora"].split(":") + ["0"])[:2]
        quando = dt.datetime.fromisoformat(it["data"]).replace(hour=int(h), minute=int(m), tzinfo=BRT)
        link = link_do_release(it["tag"])
        if quando <= agora or not link:
            continue
        vid = link.strip().rsplit("/", 1)[-1]
        if reagendar is None:
            tok = tok or youtube._token()
            antes = youtube.reagendar(vid, quando, tok)
        else:
            antes = reagendar(vid, quando)
        feitos.append(f"#{it['ep']} {vid}: {antes or '(já público)'} -> {quando.isoformat()}")
    return feitos


def _youtube_do_release(tag: str) -> str:
    r = subprocess.run(["gh", "release", "download", tag, "-p", "youtube.txt", "-O", "-"], capture_output=True,
                       text=True, cwd=RAIZ)
    return r.stdout.strip() if r.returncode == 0 else ""


def main() -> int:
    if "--reagendar-youtube" in sys.argv:
        import yaml
        cfg = yaml.safe_load((RAIZ / "config.yml").read_text(encoding="utf-8"))
        for f in reagendar_youtube(cfg):
            print(f)
        return 0
    if len(sys.argv) > 2 and sys.argv[1] == "--crivo":
        al = crivo(int(sys.argv[2]))
        for a in al:
            print(f"::error::CRIVO 3D #{sys.argv[2]}: {a['seg']} {a['de']:.1f}–{a['ate']:.1f}s: {a['tipo'][4:]}")
        return 1 if al else 0
    import yaml
    cfg = yaml.safe_load((RAIZ / "config.yml").read_text(encoding="utf-8"))
    fila, avisos = pendentes(agenda(cfg), _assets_gh)
    for a in avisos:
        print(f"::warning::{a}", file=sys.stderr)
    print(json.dumps(fila, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
