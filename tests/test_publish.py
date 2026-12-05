

def test_legenda_social_tem_no_maximo_5_hashtags_contando_cabecalho_e_texto():
    """05/12: Instagram e TikTok recusam mais de 5 hashtags. Conta o "#09" do cabeçalho da série e as hashtags que o
    modelo deixou soltas no texto da legenda (sem repetir as da lista)."""
    import re
    from videobot.publish import legenda_social
    cab = "Redes na Prática #09 | Emenda por fusão\n"
    s = legenda_social(cab, "Clivou torto? #fibra #FTTH Comente!", ["#gpon", "#ftth", "fibraoptica", "#redes", "#telecom", "#isp"])
    tags = re.findall(r"#\w+", s)
    assert len(tags) == 5 and tags[0] == "#09"
    assert len({t.lower() for t in tags}) == 5, "sem hashtag repetida (#FTTH e #ftth)"
    assert "Clivou torto? Comente!" in s and "#fibraoptica" in s
    assert re.findall(r"#\w+", legenda_social("", "Oi Comente!", ["#a", "#b"])) == ["#a", "#b"]
