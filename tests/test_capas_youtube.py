"""11/12: os vídeos do canal subiam sem capa (403: recursos intermediários só "Qualificado", falta verificar o
telefone) e o #18 foi recusado pela descrição com "< 50 ms". Sem serviços externos."""
from pathlib import Path

from videobot import capas_youtube as cy
from videobot import youtube

RAIZ = Path(__file__).resolve().parents[1]


def test_descricao_e_titulo_sem_sinal_de_menor_e_maior(tmp_path):
    """O YouTube recusa '<' e '>' na descrição (HTTP 400); vão como os sinais de largura cheia."""
    pub = tmp_path / "publicacao.md"
    pub.write_text("### Descrição\n```\nPing < 50 ms é bom; > 100 ms trava.\n```\n### Tags\n```\nping<, jitter\n```\n",
                   encoding="utf-8")
    m = youtube.metadados(pub, {"titulo": "Latência <30 ms"}, {"entrega": {"youtube": {"privacidade": "private"}}})
    sn = m["snippet"]
    assert "<" not in sn["description"] and ">" not in sn["description"] and "＜ 50 ms" in sn["description"]
    assert "<" not in sn["title"] and all("<" not in t and "＜" not in t for t in sn["tags"])


def test_capa_vai_para_cada_video_do_historico_com_release_sem_marca():
    hist = [{"slug": "redes15_dhcp", "youtube": "A"}, {"slug": "redes14_ip", "youtube": None},
            {"slug": "redes06_pm", "youtube": "B"}, {"slug": "redes06_pm", "youtube": "C"}, {"slug": "sem_release", "youtube": "D"}]
    tags = ["video-2026-12-11-redes15_dhcp-curto", "video-2026-12-02-redes06_pm-curto", "render-x"]
    marcas = {"video-2026-12-02-redes06_pm-curto": "B\n"}

    def assets(tag, arq=None):
        if arq:
            return marcas.get(tag, "")
        return ["capa_1080x1920.jpg"] + ([cy.MARCA] if tag in marcas else [])
    assert cy.pendentes(hist, tags, assets) == [("A", "video-2026-12-11-redes15_dhcp-curto"),
                                                ("C", "video-2026-12-02-redes06_pm-curto")]


def test_capa_para_no_primeiro_403_e_marca_so_o_que_entrou(tmp_path):
    def baixar(tag, d):
        f = d / ("capa_1080x1920.jpg" if tag.endswith("-curto") else "thumb_1280x720.jpg")
        f.write_bytes(b"jpg")
        return [f]
    marcados, enviados = [], []
    resp = iter([True, "403", True])

    def enviar(vid, thumb):
        enviados.append((vid, thumb.name))
        return next(resp)
    itens = [("A", "t-curto"), ("B", "t2-longo"), ("C", "t3-curto")]
    feitos, bloq = cy.aplicar(itens, baixar, enviar, lambda t, v: marcados.append(v))
    assert (feitos, bloq) == (1, True) and marcados == ["A"]
    assert enviados == [("A", "capa_1080x1920.jpg"), ("B", "thumb_1280x720.jpg")]   # vertical no curto, horizontal no longo


def test_fila_roda_as_capas_todo_dia():
    wf = (RAIZ / ".github" / "workflows" / "fila-serie.yml").read_text(encoding="utf-8")
    assert "python -m videobot.capas_youtube" in wf and "YT_REFRESH_TOKEN: ${{ secrets.YT_REFRESH_TOKEN }}" in wf
