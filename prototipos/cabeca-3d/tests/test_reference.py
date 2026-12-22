"""Testes da triangulação e da interpolação dos pontos livres (rosto de referência -> template 2D)."""
import math

import pytest

from hof3d.reference import (
    Pairs,
    _baricentricas,
    _fecho_convexo,
    _no_circulo,
    delaunay,
    load_pairs,
    model_template,
    to_canonical,
)


@pytest.fixture(scope="module")
def pares():
    return load_pairs()


@pytest.fixture(scope="module")
def triangulos(pares):
    return delaunay(pares.src)


def _area(a, b, c):
    return abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2


def test_model_template_75():
    linhas = model_template()
    assert len(linhas) == 75
    assert set(linhas[0]) == {"region", "side", "point_key", "x", "y"}
    procero = [t for t in linhas if t["point_key"] == "procero"]
    assert len(procero) == 1
    assert (procero[0]["region"], procero[0]["side"]) == ("glabela", "C")
    assert (procero[0]["x"], procero[0]["y"]) == (0.4966, 0.455)


def test_pares_75(pares):
    assert len(pares.src) == len(pares.dst) == 75
    # A imagem de referência e o template canônico 2D têm enquadramentos diferentes.
    assert pares.src != pares.dst


def test_delaunay_quadrado():
    pontos = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
    tris = delaunay(pontos)
    assert len(tris) == 2
    assert sum(_area(*(pontos[i] for i in t)) for t in tris) == pytest.approx(1.0)


def test_delaunay_pares_cobre(pares, triangulos):
    vertices = {i for t in triangulos for i in t}
    assert vertices == set(range(len(pares.src)))
    for t in triangulos:
        assert _area(*(pares.src[i] for i in t)) > 1e-9


def test_delaunay_circulo_vazio(pares, triangulos):
    # Propriedade de Delaunay: nenhum ponto cai dentro do círculo de um triângulo.
    for t in triangulos:
        a, b, c = (pares.src[i] for i in t)
        for i, p in enumerate(pares.src):
            if i not in t:
                assert not _no_circulo(a, b, c, p), f"ponto {i} dentro do triângulo {t}"


def test_delaunay_casos_pequenos():
    assert delaunay([]) == []
    assert delaunay([(0.0, 0.0), (1.0, 1.0)]) == []
    # Ponto repetido entra uma vez só e não gera triângulo degenerado.
    tris = delaunay([(0.0, 0.0), (1.0, 0.0), (0.0, 1.0), (1.0, 0.0)])
    assert len(tris) == 1
    assert 3 not in tris[0]


def test_interpola_identidade_nos_pares(pares, triangulos):
    for (sx, sy), (dx, dy) in zip(pares.src, pares.dst):
        x, y = to_canonical(sx, sy, pares, triangulos)
        assert abs(x - dx) < 1e-6
        assert abs(y - dy) < 1e-6


def test_ponto_em_aresta(pares, triangulos):
    i, j, _ = triangulos[0]
    meio_src = ((pares.src[i][0] + pares.src[j][0]) / 2, (pares.src[i][1] + pares.src[j][1]) / 2)
    meio_dst = ((pares.dst[i][0] + pares.dst[j][0]) / 2, (pares.dst[i][1] + pares.dst[j][1]) / 2)
    x, y = to_canonical(*meio_src, pares, triangulos)
    assert x == pytest.approx(meio_dst[0], abs=1e-9)
    assert y == pytest.approx(meio_dst[1], abs=1e-9)


def test_todas_as_arestas_sem_erro(pares, triangulos):
    # Ponto sobre qualquer aresta ou vértice não pode dividir por zero nem sair do lugar.
    for i, j, k in triangulos:
        for a, b in ((i, j), (j, k), (k, i)):
            for t in (0.0, 0.25, 0.5, 1.0):
                sx = pares.src[a][0] * (1 - t) + pares.src[b][0] * t
                sy = pares.src[a][1] * (1 - t) + pares.src[b][1] * t
                dx = pares.dst[a][0] * (1 - t) + pares.dst[b][0] * t
                dy = pares.dst[a][1] * (1 - t) + pares.dst[b][1] * t
                x, y = to_canonical(sx, sy, pares, triangulos)
                assert abs(x - dx) < 1e-6 and abs(y - dy) < 1e-6


@pytest.mark.parametrize("ponto", [(0.5, 0.05), (0.5, 0.98), (-0.2, 1.4), (0.0, 0.0), (5.0, -3.0)])
def test_fora_da_area_finito(pares, triangulos, ponto):
    x, y = to_canonical(*ponto, pares, triangulos)
    assert math.isfinite(x) and math.isfinite(y)


def _dentro_da_triangulacao(x, y, pares, triangulos):
    for t in triangulos:
        bary = _baricentricas(x, y, *(pares.src[i] for i in t))
        if bary is not None and min(bary) >= -1e-9:
            return True
    return False


def test_fora_da_area_x_no_centro(pares, triangulos):
    # Acima da testa o x continua na linha média do template (média de frontal_central e procero).
    linhas = model_template()
    centrais = [pares.dst[i][0] for i, l in enumerate(linhas) if l["point_key"] in ("frontal_central", "procero")]
    assert len(centrais) == 2
    meio = sum(centrais) / 2
    assert abs(meio - 0.5) < 0.01
    x, _ = to_canonical(0.5, 0.05, pares, triangulos)
    assert abs(x - 0.5) < 0.1
    assert abs(x - meio) < 0.1


def test_fora_da_area_monotono(pares, triangulos):
    # Os três pontos estão acima da fileira da testa (fora do fecho); subir na foto sobe no template.
    pontos = [(0.5, 0.10), (0.5, 0.20), (0.5, 0.30)]
    assert not any(_dentro_da_triangulacao(x, y, pares, triangulos) for x, y in pontos)
    ys = [to_canonical(x, y, pares, triangulos)[1] for x, y in pontos]
    assert ys[0] < ys[1] < ys[2]
    # Descendo além do queixo (pescoço), o y também cresce de forma monótona.
    pescoco = [(0.5, 0.95), (0.5, 0.98), (0.5, 1.2)]
    assert not any(_dentro_da_triangulacao(x, y, pares, triangulos) for x, y in pescoco)
    ys = [to_canonical(x, y, pares, triangulos)[1] for x, y in pescoco]
    assert ys[0] < ys[1] < ys[2]


def test_fora_da_area_continuo(pares, triangulos):
    # Um ponto logo dentro e outro logo fora do fecho, a 1e-4 um do outro, caem a menos de 0,01.
    fecho = _fecho_convexo(pares.src)
    assert len(fecho) >= 3
    folga = 5e-5
    verificados = 0
    for k in range(len(fecho)):
        a, b = fecho[k], fecho[(k + 1) % len(fecho)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        norma = math.hypot(dx, dy)
        nx, ny = dy / norma, -dx / norma  # normal para fora (fecho em sentido anti-horário)
        for t in (0.1, 0.25, 0.5, 0.75, 0.9):
            mx, my = a[0] + dx * t, a[1] + dy * t
            dentro = (mx - nx * folga, my - ny * folga)
            fora = (mx + nx * folga, my + ny * folga)
            assert _dentro_da_triangulacao(*dentro, pares, triangulos)
            assert not _dentro_da_triangulacao(*fora, pares, triangulos)
            xd, yd = to_canonical(*dentro, pares, triangulos)
            xf, yf = to_canonical(*fora, pares, triangulos)
            assert math.hypot(xd - xf, yd - yf) < 0.01, (a, b, t)
            verificados += 1
    assert verificados == 5 * len(fecho)


def test_linha_media_fica_no_meio_na_area_util(pares, triangulos):
    # Da linha do cabelo ao pescoço, o centro da foto continua no centro do template.
    for y in (0.2, 0.25, 0.3, 0.5, 0.8, 0.95):
        x, _ = to_canonical(0.5, y, pares, triangulos)
        assert abs(x - 0.5) < 0.05, y


@pytest.mark.parametrize("ponto", [(float("nan"), 0.5), (0.5, float("inf"))])
def test_coordenada_nao_finita_levanta(pares, triangulos, ponto):
    with pytest.raises(ValueError):
        to_canonical(*ponto, pares, triangulos)


def test_sem_triangulos_levanta(pares):
    with pytest.raises(ValueError):
        to_canonical(0.5, 0.5, pares, [])


def test_pairs_e_dataclass():
    p = Pairs(src=[(0.0, 0.0)], dst=[(1.0, 1.0)])
    assert p.src == [(0.0, 0.0)] and p.dst == [(1.0, 1.0)]
