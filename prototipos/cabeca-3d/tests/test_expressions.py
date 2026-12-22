"""Testes das alças das expressões (módulo puro, sem bpy)."""
import os
import re

from hof3d.expressions import EXPRESSIONS, Handle

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEMPLATE_JS = os.path.join(RAIZ, "vendor", "hof_pro", "template.js")


def _pares_sides():
    """Pares (landmark D, landmark E) lidos do `SIDES` do template.js do HOF PRO."""
    with open(TEMPLATE_JS, encoding="utf-8") as f:
        texto = f.read()
    bloco = re.search(r"const SIDES = \{(.*?)\n\}", texto, re.S).group(1)
    lados = {}
    for lado in ("D", "E"):
        corpo = re.search(r"\b%s: \{(.*?)\}" % lado, bloco, re.S).group(1)
        lados[lado] = {k: int(v) for k, v in re.findall(r"(\w+): (\d+)", corpo) if k != "sign"}
    return {lados["D"][k]: lados["E"][k] for k in lados["D"]}


def test_chaves_e_alcas_minimas():
    assert set(EXPRESSIONS) == {"franzir", "surpresa", "sorriso"}
    minimas = {
        "franzir": {107, 336, 9},
        "surpresa": {70, 105, 107, 300, 334, 336, 151},
        "sorriso": {61, 291, 50, 280, 145, 374},
    }
    for nome, alcas in EXPRESSIONS.items():
        assert all(isinstance(h, Handle) for h in alcas)
        assert minimas[nome] <= {h.landmark for h in alcas}, nome
        assert all(h.radius > 0 for h in alcas)


def test_expressoes_espelhadas():
    d_para_e = _pares_sides()
    e_para_d = {e: d for d, e in d_para_e.items()}
    assert d_para_e[107] == 336 and d_para_e[61] == 291 and d_para_e[50] == 280
    for nome, alcas in EXPRESSIONS.items():
        por_landmark = {h.landmark: h for h in alcas}
        for h in alcas:
            if h.landmark in d_para_e or h.landmark in e_para_d:
                par = d_para_e.get(h.landmark, e_para_d.get(h.landmark))
                assert par in por_landmark, "%s: alça %d sem o par %d" % (nome, h.landmark, par)
                outro = por_landmark[par]
                assert outro.radius == h.radius, "%s: raio diferente em %d/%d" % (nome, h.landmark, par)
                assert outro.offset[0] == -h.offset[0], "%s: x não espelhado em %d/%d" % (nome, h.landmark, par)
                assert outro.offset[1:] == h.offset[1:], "%s: y/z diferentes em %d/%d" % (nome, h.landmark, par)
            else:
                # Alça da linha média: não pode empurrar para um dos lados.
                assert h.offset[0] == 0, "%s: alça central %d com x != 0" % (nome, h.landmark)


def test_direcoes():
    """Sentidos do brief (cena: D em -X, frente em -Y, topo em +Z)."""
    f = {h.landmark: h.offset for h in EXPRESSIONS["franzir"]}
    assert f[107][0] > 0 and f[107][2] < 0  # cabeça da sobrancelha D para dentro (+X) e para baixo
    assert f[9][2] < 0  # prócero para baixo
    s = {h.landmark: h.offset for h in EXPRESSIONS["surpresa"]}
    assert all(s[i][2] > 0 for i in (70, 105, 107, 151))
    assert s[151][2] < s[105][2]  # testa só levemente
    r = {h.landmark: h.offset for h in EXPRESSIONS["sorriso"]}
    assert r[61][0] < 0 and r[61][1] > 0 and r[61][2] > 0  # canto D: para fora, para trás, para cima
    assert r[50][2] > 0 and r[145][2] > 0
