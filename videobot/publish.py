"""Etapas 7 e 8: publicacao.md (YouTube + TikTok) e relatório da execução."""
from __future__ import annotations

import re
from pathlib import Path

from .util import NOTAS, nota


def _mmss(t: float) -> str:
    t = int(round(t))
    return f"{t // 60:02d}:{t % 60:02d}"


def capitulos(data: dict, roteiro: dict) -> list[tuple[str, str]]:
    """Capítulos da descrição: só em timeline antiga com cartelas. O longo de 05/12 em diante é contínuo (sem capítulos)."""
    cards = [s for s in data["segments"] if s["kind"] == "chapter"]
    if not cards:
        return []
    return [("00:00", roteiro["chapters"][0]["title"])] + [(_mmss(s["start"]), s["title"]) for s in cards]


def corte_tiktok(data: dict, roteiro: dict) -> dict | None:
    """Capítulo (sem a intro) com duração mais próxima de 75 s, limitado a 60–90 s."""
    segs = data["segments"]
    blocos = []
    atual = None
    for s in segs:
        if s["kind"] == "chapter":
            atual = {"titulo": s["title"], "ini": s["start"] + s["dur"], "fim": s["start"] + s["dur"], "primeira": None}
            blocos.append(atual)
        elif s.get("bloco") and (not atual or atual.get("bloco") != s["bloco"]) and s["kind"] == "scene":
            atual = {"titulo": s.get("blocoTitulo", ""), "ini": s["start"], "fim": s["start"] + s["dur"], "primeira": s["text"], "bloco": s["bloco"]}
            blocos.append(atual)
        elif atual:
            atual["fim"] = s["start"] + s["dur"]
            atual["primeira"] = atual["primeira"] or s["text"]
    if not blocos:
        return None
    b = min(blocos, key=lambda x: abs((x["fim"] - x["ini"]) - 75))
    fim = min(b["fim"], b["ini"] + 90)
    if fim - b["ini"] < 60:
        fim = min(data["duration"], b["ini"] + 60)
    frase = (b["primeira"] or "").split(". ")[0].rstrip(".") + "."
    return {"titulo": b["titulo"], "ini": _mmss(b["ini"]), "fim": _mmss(fim), "frase": frase}


def _tags_ok(tags: list[str]) -> list[str]:
    out, tot = [], 0
    soltas = []
    for t in tags:  # "IA energia consumo data center ..." (lista colada com espaços) vira uma tag por palavra
        t = str(t)
        soltas += t.split() if len(t) > 40 and len(t.split()) >= 5 and "," not in t else [t]
    for t in soltas:
        t = t.strip().strip("#")
        if not t or t.lower() in (x.lower() for x in out):
            continue
        if tot + len(t) + (2 if out else 0) > 500 or len(out) >= 25:
            break
        out.append(t)
        tot += len(t) + (2 if len(out) > 1 else 0)
    if len(out) < 15:
        nota(f"Tags: só {len(out)} tags válidas (o alvo é 15 a 25).")
    return out


def _pub_padrao(roteiro: dict) -> dict:
    tema = roteiro.get("tema", "Vídeo")
    return {"youtube": {"titulo": f"{tema}: entenda em minutos", "alternativos": [], "abertura": tema, "topicos": [], "cta": "Comenta aí o que você acha!",
                        "aviso": "", "hashtags": ["#ia", "#tecnologia"], "tags": [], "comentario_fixado": "Vai dar certo ou é miragem?",
                        "sintetico": {"resposta": "Não", "motivo": "animação claramente não realista; voz sintética genérica."},
                        "categoria": "Ciência e tecnologia", "horario": "18h–20h"},
            "tiktok": {"legenda": tema, "hashtags": ["#ia", "#tecnologia"], "capa": tema[:30], "primeira_frase": roteiro["chapters"][0]["scenes"][0]["text"],
                       "rotulo_ia": {"resposta": "Sim", "motivo": "narração com voz sintética."}, "som": "Manter a narração; música em alta só baixinha.",
                       "horario": "19h–21h"}}


def _texto(v) -> str:
    if isinstance(v, (list, tuple)):
        return " ".join(_texto(x) for x in v if x)
    return "" if v is None else str(v)


# vírgula que separa itens; a vírgula decimal ("0,05 a 0,1 dB") fica no item
_SEP_LISTA = re.compile(r"(?<!\d),|,(?!\d)")


def _lista(v) -> list:
    if v is None or v == "":
        return []
    if isinstance(v, (list, tuple)):
        out = []
        for x in v:  # ["IA, energia, data center"] também vira 3 itens
            out += [p.strip() for p in _SEP_LISTA.split(str(x)) if p.strip()]
        return out
    # alguns modelos mandam a lista como texto: "IA, OpenAI, ..." ou "#ia #tecnologia"
    s = str(v)
    partes = _SEP_LISTA.split(s) if _SEP_LISTA.search(s) else (s.split() if s.count("#") > 1 else [s])
    return [p.strip() for p in partes if p.strip()]


# chamada de comentário binária ("Comente sim ou não!", "Responda: sim ou não?") na legenda do TikTok/Instagram
_CTA_BINARIO = re.compile(r"\b(?:comente|comenta|responda|responde|diga|conta|me diz)\b[^.!?\n]{0,30}?\bsim\b\s*(?:ou|/)\s*n[ãa]o\b[^.!?\n]*[.!?]*"
                          r"|\bsim\s*(?:ou|/)\s*n[ãa]o\s*\?\s*comente\b[^.!?\n]*[.!?]*", re.I)


def cta_legenda(legenda: str) -> str:
    """Legenda do TikTok/Instagram sempre fecha com "Comente!" (aberto, a pessoa comenta o que quiser), nunca "sim ou não"."""
    s = _CTA_BINARIO.sub("", legenda or "")
    s = re.sub(r"\s+([.!?,])", r"\1", re.sub(r"\s{2,}", " ", s)).strip()
    if not re.search(r"\bcomente!\s*$", s, re.I):
        # 05/12: "Comente!" no meio + outro no fim saía repetido; fica um só, sempre no fim
        s = re.sub(r"\s*\bcomente!\s*", " ", s, flags=re.I).strip()
        s = (s.rstrip() + " Comente!").strip()
    return s


MAX_HASHTAGS_SOCIAL = 5  # 05/12: Instagram e TikTok não aceitam mais que 5 hashtags por legenda


def legenda_social(cab: str, legenda: str, hashtags: list, maximo: int = MAX_HASHTAGS_SOCIAL) -> str:
    """Legenda pronta para TikTok/Instagram com no máximo `maximo` hashtags NO TOTAL: conta as do cabeçalho
    ("Redes na Prática #09"), tira as que vieram soltas no texto da legenda (voltam para a lista, sem repetir) e corta o resto."""
    achar = re.compile(r"(?<![\w&])#\w+", re.U)
    fixas = achar.findall(cab or "")
    soltas = achar.findall(legenda or "")
    texto = re.sub(r"\s{2,}", " ", achar.sub("", legenda or "")).strip()
    texto = re.sub(r"\s+([.!?,])", r"", texto)
    vistas = {h.lower() for h in fixas}
    lista = []
    for h in list(hashtags or []) + soltas:
        h = "#" + str(h).strip().lstrip("#")
        if len(h) > 1 and h.lower() not in vistas:
            vistas.add(h.lower()); lista.append(h)
    lista = lista[:max(0, maximo - len(fixas))]
    return (cab + (texto + " " + " ".join(lista)).strip()).strip()


def _sim_nao(v, padrao_resp: str, padrao_motivo: str) -> dict:
    if isinstance(v, dict):
        return {"resposta": _texto(v.get("resposta")) or padrao_resp, "motivo": _texto(v.get("motivo")) or padrao_motivo}
    return {"resposta": _texto(v) or padrao_resp, "motivo": padrao_motivo}


def normalizar_publicacao(pub: dict, roteiro: dict) -> dict:
    """Os modelos às vezes devolvem campos no formato errado (ex.: 3 títulos dentro de 'titulo').
    Aqui cada campo vira o tipo esperado: o 1º título é o principal e os outros vão para 'alternativos'."""
    base = _pub_padrao(roteiro)
    pub = dict(pub) if isinstance(pub, dict) else {}
    # run #23: o modelo devolveu {"youtube": {"youtube.abertura": ...}}; desfaz o prefixo "youtube."/"tiktok."
    for rede in ("youtube", "tiktok"):
        d = pub.get(rede)
        if isinstance(d, dict):
            pub[rede] = {(k.split(".", 1)[1] if k.startswith(rede + ".") else k): v for k, v in d.items()}
    for k in list(pub):
        if "." in k and k.split(".", 1)[0] in ("youtube", "tiktok"):
            rede, campo = k.split(".", 1)
            pub.setdefault(rede, {}) if isinstance(pub.get(rede), dict) else pub.__setitem__(rede, {})
            pub[rede].setdefault(campo, pub.pop(k))
    yt = dict(base["youtube"], **(pub.get("youtube") if isinstance(pub.get("youtube"), dict) else {}))
    tk = dict(base["tiktok"], **(pub.get("tiktok") if isinstance(pub.get("tiktok"), dict) else {}))
    titulos = _lista(yt.get("titulo")) or [base["youtube"]["titulo"]]
    yt["titulo"] = titulos[0]
    yt["alternativos"] = [t for t in titulos[1:] + _lista(yt.get("alternativos")) if t != titulos[0]]
    for k in ("abertura", "cta", "aviso", "comentario_fixado", "categoria", "horario"):
        yt[k] = _texto(yt.get(k))
    for k in ("topicos", "hashtags", "tags"):
        yt[k] = _lista(yt.get(k))
    yt["sintetico"] = _sim_nao(yt.get("sintetico"), "Não", "animação claramente não realista; voz sintética genérica.")
    for k in ("legenda", "capa", "primeira_frase", "som", "horario"):
        tk[k] = _texto(tk.get(k))
    tk["legenda"] = cta_legenda(tk["legenda"])
    tk["hashtags"] = _lista(tk.get("hashtags"))
    tk["rotulo_ia"] = _sim_nao(tk.get("rotulo_ia"), "Sim", "narração com voz sintética.")
    return {"youtube": yt, "tiktok": tk}


def escrever(roteiro, data, pesquisa, fatos, voz, conf, medidas, issues, pasta: Path, cfg, data_hoje, modo) -> dict:
    curto = roteiro["formato"] == "curto"
    pub = normalizar_publicacao(roteiro.get("publicacao"), roteiro)
    yt, tk = pub["youtube"], pub["tiktok"]
    titulo = yt["titulo"].strip()
    if curto and "#shorts" not in titulo.lower():
        titulo = (titulo[:61].rstrip() + " #shorts")
    if len(titulo) > 70:
        nota(f"Título com {len(titulo)} caracteres (limite 70); cortei.")
        titulo = titulo[:70].rstrip()
    usados = []
    if fatos:
        ids = {i for ch in roteiro["chapters"] for sc in ch["scenes"] for i in sc.get("fact_ids", [])}
        usados = [f for f in fatos["fatos"] if f["id"] in ids] or fatos["fatos"]
    fontes = []
    for f in usados:
        k = (f["fonte"], f["url"])
        if k not in [(a, b) for a, b, _ in fontes]:
            fontes.append((f["fonte"], f["url"], f.get("data", "")))
    caps = capitulos(data, roteiro) if not curto else []
    tags = _tags_ok(yt.get("tags", []))

    desc = [yt.get("abertura", "").strip(), ""]
    desc += [t for t in yt.get("topicos", [])]
    desc += ["", yt.get("cta", "").strip(), ""]
    aviso = (yt.get("aviso") or "").strip()
    desc.append(((aviso + " ") if aviso else "") + ("Animação em código com fotos e vídeos de licença livre" if roteiro.get("creditos_fotos") else "Animação feita 100% em código") + " e narração com voz sintética.")
    if caps:
        desc += ["", "CAPÍTULOS"] + [f"{a} {b}" for a, b in caps]
    if fontes:
        desc += ["", "FONTES"] + [f"{n} ({d}): {u}" for n, u, d in fontes]
    fotos = roteiro.get("creditos_fotos") or []
    if fotos:
        desc += ["", "FOTOS, VÍDEOS E MÚSICA (licenças livres)"] + [f"{f['credito']}: {f['pagina']}" for f in fotos]
    desc += ["", " ".join(yt.get("hashtags", [])[:5])]
    descricao = "\n".join(desc).strip()
    corte = corte_tiktok(data, roteiro) if not curto else None

    L = [f"# Pacote de publicação — {roteiro.get('tema', '')} ({'CURTO 9:16' if curto else 'LONGO 16:9'}, {_mmss(data['duration'])})", ""]
    if pesquisa and pesquisa.get("vencedor", {}).get("url"):
        v = pesquisa["vencedor"]
        L += [f"Referência de tema e formato (não usamos nada do conteúdo): {v.get('titulo', '')} — {v['url']}", ""]
    L += ["## YOUTUBE", "", f"### Título principal ({len(titulo)} caracteres)", "```", titulo, "```", "",
          "### Títulos alternativos (teste A/B)", "```"] + [a + (" #shorts" if curto and "#shorts" not in a else "") for a in yt.get("alternativos", [])[:3]] + ["```", "",
          "### Descrição", "```", descricao, "```", "", f"### Tags ({len(tags)} tags, {len(', '.join(tags))} caracteres)", "```", ", ".join(tags), "```", "",
          "### Comentário fixado", "```", yt.get("comentario_fixado", ""), "```", "",
          "### Conteúdo alterado ou sintético", f"**{yt['sintetico']['resposta']}.** {yt['sintetico']['motivo']}", "",
          "### Categoria", yt.get("categoria", "Ciência e tecnologia"), "", "### Melhor horário (Brasil)", yt.get("horario", ""), "",
          "## TIKTOK", ""]
    if corte:
        L += ["### Corte sugerido (60–90 s)", f"**{corte['ini']} → {corte['fim']}**: capítulo \"{corte['titulo']}\". Comece direto na fala: \"{corte['frase']}\"", ""]
    se = roteiro.get("serie") or {}
    # 30/11: episódio da série abre a legenda com "Redes na Prática #NN | título" (continuidade no Instagram/TikTok)
    cab = f"{se['nome']} #{int(se['n']):02d} | {se['titulo']}\n" if se.get("nome") and se.get("n") and se.get("titulo") else ""
    L += ["### Legenda (TikTok e Instagram, até 5 hashtags)", "```", legenda_social(cab, tk.get("legenda", ""), tk.get("hashtags", [])), "```", "",
          "### Texto da capa", "```", tk.get("capa", ""), "```", "", "### Primeira frase (prende em até 2 s)", f"\"{(corte or {}).get('frase') or tk.get('primeira_frase', '')}\"", "",
          "### Rótulo \"Conteúdo gerado por IA\"", f"**{tk['rotulo_ia']['resposta']}.** {tk['rotulo_ia']['motivo']}", "",
          "### Som", tk.get("som", ""), "", "### Horário sugerido", tk.get("horario", ""), "",
          "## Créditos"]
    if fotos:
        L += ["Fotos de licença livre do Wikimedia Commons (crédito na tela e na descrição; licenças CC BY/CC BY-SA exigem atribuição):", ""]
        L += [f"- {f['titulo']} — {f['credito']} — {f['pagina']}" for f in fotos] + [""]
        L += ["Cenas, ícones, trilha e efeitos gerados em código. Fontes tipográficas Figtree e Anton (SIL Open Font License)."]
    else:
        L += ["Sem mídia de terceiros. Cenas, ícones, trilha e efeitos gerados em código. Fontes tipográficas Figtree e Anton (SIL Open Font License)."]
    pub_md = pasta / "publicacao.md"
    pub_md.write_text("\n".join(L) + "\n", encoding="utf-8")

    # relatório (release + resumo da execução)
    R = [f"# 🎬 {titulo}", "", f"**{'Curto 9:16' if curto else 'Longo 16:9'} · {_mmss(data['duration'])} · {conf['largura']}×{conf['altura']} · "
         f"{conf['tamanho_mb']} MB · voz: {voz.get('provedor')} {voz.get('modelo', '')} {voz.get('voz', '')}**", ""]
    if pesquisa:
        R += [pesquisa.get("md_vencedor", ""), ""]
        (pasta / "pesquisa.md").write_text(pesquisa.get("md", ""), encoding="utf-8")
    R += ["## YouTube", "```", titulo, "```", "```", descricao, "```", "```", ", ".join(tags), "```", "", "## TikTok", "```",
          legenda_social("", tk.get("legenda", ""), tk.get("hashtags", [])), "```", f"Capa: **{tk.get('capa', '')}**"]
    if corte:
        R.append(f"Corte: **{corte['ini']} → {corte['fim']}** (\"{corte['titulo']}\")")
    if usados:
        R += ["", "## Fatos e fontes", "", "| Afirmação | Fonte | Data |", "|---|---|---|"]
        R += [f"| {f['afirmacao'].replace('|', '/')} | [{f['fonte']}]({f['url']}) | {f.get('data', '')} |" for f in usados]
        fatos_md = ["# Fatos verificados", "", "| # | Afirmação | Número conferido na página | Fonte | Data |", "|---|---|---|---|---|"]
        fatos_md += [f"| {f['id']} | {f['afirmacao']} | {', '.join(f.get('conferidos', [])) or 'texto'} | [{f['fonte']}]({f['url']}) | {f.get('data', '')} |" for f in fatos["fatos"]]
        if fatos.get("cortados"):
            fatos_md += ["", "## Cortados (não confirmados na página da fonte)", ""] + [f"- {c['afirmacao']} — {c['motivo']} ({c.get('url', '')})" for c in fatos["cortados"]]
        (pasta / "fatos.md").write_text("\n".join(fatos_md) + "\n", encoding="utf-8")
    a3d = [i for i in issues if str(i.get("tipo", "")).startswith("3D:")]
    lay = [i for i in issues if i not in a3d]
    R += ["", "## Conferências", f"- CRIVO 5 (layout): {'limpo' if not lay else str(len(lay)) + ' alerta(s)'} · ver `previa_crivo5.png`",
          f"- CRIVO 3D (câmera e luz): {'limpo' if not a3d else '; '.join(a['seg'] + ' ' + a['tipo'][4:] for a in a3d[:6])}",
          f"- CRIVO 6: {conf['largura']}×{conf['altura']}, {conf['duracao']} s, áudio {'ok' if conf['audio'] else 'ausente'}; "
          f"mean_volume {medidas.get('mean_volume')} dB, {medidas.get('lufs')} LUFS, pico {medidas.get('true_peak')} dBTP · ver `folha_crivo6.png`",
          "", "## O que foi trocado ou não foi possível"]
    R += [f"- {n}" for n in dict.fromkeys(NOTAS)] or ["- Nada."]
    rel = pasta / "relatorio.md"
    rel.write_text("\n".join(R) + "\n", encoding="utf-8")
    return {"publicacao": pub_md, "relatorio": rel, "titulo": titulo}
