"""Testes das alças das expressões (módulo puro, sem bpy)."""
import os
import re

from hof3d.expressions import _PARES, EXPRESSIONS, Handle
from hof3d.geometry import OBJ_PADRAO, read_obj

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


def _pares():
    """Pares D -> E do SIDES mais os pares extras do módulo (espelhos no mesh canônico)."""
    return {**_pares_sides(), **_PARES}


def test_pares_extras_sao_espelhos_no_mesh():
    verts, _ = read_obj(OBJ_PADRAO)
    for d, e in _PARES.items():
        vd, ve = verts[d], verts[e]
        assert abs(vd[0] + ve[0]) < 0.02 and abs(vd[1] - ve[1]) < 0.02 and abs(vd[2] - ve[2]) < 0.02, (d, e, vd, ve)
        assert vd[0] < 0, "landmark %d não está no lado D (-X)" % d


def test_expressoes_espelhadas():
    d_para_e = _pares()
    e_para_d = {e: d for d, e in d_para_e.items()}
    assert d_para_e[107] == 336 and d_para_e[61] == 291 and d_para_e[50] == 280
    for nome, alcas in EXPRESSIONS.items():
        for h in alcas:
            if h.landmark in d_para_e or h.landmark in e_para_d:
                par = d_para_e.get(h.landmark, e_para_d.get(h.landmark))
                esperado = Handle(par, h.radius, (-h.offset[0], *h.offset[1:]), (-h.shift[0], *h.shift[1:]))
                assert esperado in alcas, "%s: alça %s sem o espelho %s" % (nome, h, esperado)
            else:
                # Alça da linha média: não pode empurrar nem estar deslocada para um dos lados.
                assert h.offset[0] == 0 and h.shift[0] == 0, "%s: alça central %s fora do meio" % (nome, h)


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
