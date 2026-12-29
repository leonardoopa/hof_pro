"""Pontos livres do rosto de referência: da imagem para o template canônico 2D (módulo puro, sem bpy).

O profissional clica livremente na foto de referência e o ponto chega sem `point_key`. Para
saber onde ele cai na cabeça, usamos os 75 pontos nomeados como âncoras: cada um tem uma
posição na imagem de referência (`MODEL_TEMPLATE` do `modelFace.js`) e outra no template
canônico 2D (`templates/canonical-2d.json`). Triangulamos as âncoras da imagem (Delaunay) e
levamos o ponto livre para o template com as mesmas coordenadas baricêntricas do triângulo
que o contém. Fora da triangulação (acima da testa, no pescoço) o ponto é levado ao ponto mais
próximo do contorno, interpolado ali, e o resto do deslocamento usa a parte linear de um ajuste
afim global dos 75 pares. O resultado fica no espaço do template, o mesmo dos pontos nomeados.
"""
from __future__ import annotations

import math
import re
from dataclasses import dataclass, field
from pathlib import Path

from .geometry import load_points2d

# src/hof3d/reference.py -> raiz do repositório
MODEL_FACE_PADRAO = Path(__file__).resolve().parents[2] / "vendor" / "hof_pro" / "modelFace.js"

# Linha do MODEL_TEMPLATE: ['região', 'lado', 'ponto', x, y]
_LINHA = re.compile(r"\['([a-z_]+)',\s*'([CDE])',\s*'([a-z0-9_]+)',\s*([\d.]+),\s*([\d.]+)\]")

# Tolerância das coordenadas baricêntricas para aceitar ponto sobre aresta ou vértice.
_TOL_BARICENTRICA = 1e-9
# Área (dobrada) abaixo da qual o triângulo conta como degenerado.
_DET_MINIMO = 1e-14


def model_template(path=None) -> list[dict]:
    """Linhas do `MODEL_TEMPLATE` do `modelFace.js` como dicts `{region, side, point_key, x, y}`."""
    arquivo = Path(path) if path is not None else MODEL_FACE_PADRAO
    texto = arquivo.read_text(encoding="utf-8")
    return [
        {"region": r, "side": s, "point_key": k, "x": float(x), "y": float(y)}
        for r, s, k, x, y in _LINHA.findall(texto)
    ]


@dataclass
class Pairs:
    """Âncoras casadas por `(region, side, point_key)`.

    `src[i]` é a posição na imagem de referência e `dst[i]` a posição do mesmo ponto no
    template canônico 2D. Trate como imutável depois de criado: o contorno e o ajuste afim
    usados fora da triangulação são calculados uma vez e guardados em `_extrapolacao`.
    """

    src: list[tuple[float, float]]
    dst: list[tuple[float, float]]
    _extrapolacao: tuple | None = field(default=None, init=False, repr=False, compare=False)


def load_pairs() -> Pairs:
    """Casa as 75 linhas do `MODEL_TEMPLATE` com o template canônico 2D."""
    canonico = {(t["region"], t["side"], t["point_key"]): (t["x"], t["y"]) for t in load_points2d()}
    src: list[tuple[float, float]] = []
    dst: list[tuple[float, float]] = []
    for linha in model_template():
        chave = (linha["region"], linha["side"], linha["point_key"])
        if chave not in canonico:
            raise ValueError(f"Ponto {chave} do modelFace.js não existe no template canônico 2D.")
        src.append((linha["x"], linha["y"]))
        dst.append(canonico[chave])
    return Pairs(src=src, dst=dst)


def _orientacao(a, b, c) -> float:
    """Dobro da área com sinal: positivo se a, b, c estão em sentido anti-horário."""
    return (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])


def _no_circulo(a, b, c, p) -> bool:
    """True se `p` está estritamente dentro do círculo que passa por a, b, c (anti-horário)."""
    ax, ay = a[0] - p[0], a[1] - p[1]
    bx, by = b[0] - p[0], b[1] - p[1]
    cx, cy = c[0] - p[0], c[1] - p[1]
    det = (
        (ax * ax + ay * ay) * (bx * cy - cx * by)
        - (bx * bx + by * by) * (ax * cy - cx * ay)
        + (cx * cx + cy * cy) * (ax * by - bx * ay)
    )
    return det > 0.0


def delaunay(points: list[tuple[float, float]]) -> list[tuple[int, int, int]]:
    """Triangulação de Delaunay (Bowyer-Watson) dos pontos; devolve triângulos de índices.

    Cada triângulo vem em sentido anti-horário. Pontos repetidos entram uma vez só (o
    repetido não aparece em nenhum triângulo). Com menos de 3 pontos distintos, devolve [].
    """
    n = len(points)
    if n < 3:
        return []
    xs = [p[0] for p in points]
    ys = [p[1] for p in points]
    cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    lado = max(max(xs) - min(xs), max(ys) - min(ys)) or 1.0
    grande = 50.0 * lado
    # Super-triângulo que envolve todos os pontos; seus vértices ficam nos índices n, n+1, n+2.
    verts = list(points) + [(cx - grande, cy - lado), (cx + grande, cy - lado), (cx, cy + grande)]
    triangulos: list[tuple[int, int, int]] = [(n, n + 1, n + 2)]
    vistos: set[tuple[float, float]] = set()

    for i in range(n):
        p = verts[i]
        if p in vistos:
            continue
        vistos.add(p)
        ruins = [t for t in triangulos if _no_circulo(verts[t[0]], verts[t[1]], verts[t[2]], p)]
        # Contorno da cavidade: arestas que pertencem a um só triângulo ruim.
        contagem: dict[tuple[int, int], int] = {}
        for a, b, c in ruins:
            for aresta in ((a, b), (b, c), (c, a)):
                chave = (min(aresta), max(aresta))
                contagem[chave] = contagem.get(chave, 0) + 1
        ruins_set = set(ruins)
        triangulos = [t for t in triangulos if t not in ruins_set]
        for a, b in (e for e, qtd in contagem.items() if qtd == 1):
            if _orientacao(verts[a], verts[b], p) > 0:
                triangulos.append((a, b, i))
            else:
                triangulos.append((b, a, i))
    return [t for t in triangulos if max(t) < n]


def _baricentricas(x, y, a, b, c):
    """Coordenadas baricêntricas de (x, y) no triângulo a, b, c; None se ele for degenerado."""
    det = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
    if abs(det) < _DET_MINIMO:
        return None
    la = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / det
    lb = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / det
    return la, lb, 1.0 - la - lb


def _fecho_convexo(points) -> list[tuple[float, float]]:
    """Fecho convexo (cadeia monótona de Andrew) em sentido anti-horário, sem pontos colineares."""
    pts = sorted(set(points))
    if len(pts) < 3:
        return pts

    def lado(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

    cadeias = []
    for sequencia in (pts, pts[::-1]):
        cadeia: list[tuple[float, float]] = []
        for q in sequencia:
            while len(cadeia) >= 2 and lado(cadeia[-2], cadeia[-1], q) <= 0:
                cadeia.pop()
            cadeia.append(q)
        cadeias.append(cadeia[:-1])
    return cadeias[0] + cadeias[1]


def _parte_linear(src, dst):
    """Parte linear 2x2 do ajuste afim por mínimos quadrados de src -> dst (identidade se singular)."""
    n = len(src)
    if n < 3:
        return ((1.0, 0.0), (0.0, 1.0))
    msx = sum(p[0] for p in src) / n
    msy = sum(p[1] for p in src) / n
    mdx = sum(p[0] for p in dst) / n
    mdy = sum(p[1] for p in dst) / n
    sxx = sxy = syy = 0.0
    dxx = dxy = dyx = dyy = 0.0
    for (sx, sy), (tx, ty) in zip(src, dst):
        ux, uy, vx, vy = sx - msx, sy - msy, tx - mdx, ty - mdy
        sxx += ux * ux
        sxy += ux * uy
        syy += uy * uy
        dxx += vx * ux
        dxy += vx * uy
        dyx += vy * ux
        dyy += vy * uy
    det = sxx * syy - sxy * sxy
    if abs(det) < 1e-18:
        return ((1.0, 0.0), (0.0, 1.0))
    # A = (soma v u^T) (soma u u^T)^-1
    ixx, ixy, iyy = syy / det, -sxy / det, sxx / det
    return (
        (dxx * ixx + dxy * ixy, dxx * ixy + dxy * iyy),
        (dyx * ixx + dyy * ixy, dyx * ixy + dyy * iyy),
    )


def _extrapolacao(pairs: Pairs):
    """(fecho convexo dos src, parte linear do ajuste afim), calculados uma vez por `Pairs`."""
    if pairs._extrapolacao is None:
        pairs._extrapolacao = (_fecho_convexo(pairs.src), _parte_linear(pairs.src, pairs.dst))
    return pairs._extrapolacao


def _ponto_mais_proximo_do_fecho(x, y, fecho):
    """Ponto do contorno do fecho convexo mais próximo de (x, y)."""
    melhor, menor = fecho[0], math.inf
    for k, a in enumerate(fecho):
        b = fecho[(k + 1) % len(fecho)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        comprimento2 = dx * dx + dy * dy
        t = 0.0 if comprimento2 == 0.0 else max(0.0, min(1.0, ((x - a[0]) * dx + (y - a[1]) * dy) / comprimento2))
        q = (a[0] + dx * t, a[1] + dy * t)
        d2 = (x - q[0]) ** 2 + (y - q[1]) ** 2
        if d2 < menor:
            melhor, menor = q, d2
    return melhor


def _melhor_triangulo(x, y, pairs: Pairs, triangles):
    """Triângulo mais "dentro" para (x, y): o de maior menor coordenada baricêntrica."""
    melhor = None
    for t in triangles:
        bary = _baricentricas(x, y, *(pairs.src[i] for i in t))
        if bary is not None and (melhor is None or min(bary) > min(melhor[1])):
            melhor = (t, bary)
    if melhor is None:
        raise ValueError("Triangulação sem triângulo utilizável.")
    return melhor


def _interpolar(pairs: Pairs, escolhido) -> tuple[float, float]:
    t, (la, lb, lc) = escolhido
    a, b, c = (pairs.dst[i] for i in t)
    return (la * a[0] + lb * b[0] + lc * c[0], la * a[1] + lb * b[1] + lc * c[1])


def to_canonical(x: float, y: float, pairs: Pairs, triangles) -> tuple[float, float]:
    """Leva (x, y) da imagem de referência para o template canônico 2D.

    Dentro da triangulação usa as coordenadas baricêntricas do triângulo que contém o ponto
    (sobre aresta ou vértice vale o mesmo, a interpolação é contínua). Fora dela, acha o ponto
    `c` mais próximo do contorno (fecho convexo dos src), interpola `c` no triângulo dono da
    aresta (`C`) e devolve `C + A (p - c)`, com `A` a parte linear do ajuste afim por mínimos
    quadrados sobre todos os pares. Assim o resultado é contínuo no contorno e conserva a
    distância vertical de cliques acima da testa ou abaixo do queixo, sem depender de
    triângulos achatados da borda.
    Levanta ValueError se (x, y) não for finito ou se não houver triângulo utilizável.
    """
    if not (math.isfinite(x) and math.isfinite(y)):
        raise ValueError(f"Coordenada não finita: ({x}, {y}).")
    escolhido = _melhor_triangulo(x, y, pairs, triangles)
    if min(escolhido[1]) >= -_TOL_BARICENTRICA:
        return _interpolar(pairs, escolhido)
    fecho, ((axx, axy), (ayx, ayy)) = _extrapolacao(pairs)
    cx, cy = _ponto_mais_proximo_do_fecho(x, y, fecho)
    base_x, base_y = _interpolar(pairs, _melhor_triangulo(cx, cy, pairs, triangles))
    dx, dy = x - cx, y - cy
    return (base_x + axx * dx + axy * dy, base_y + ayx * dx + ayy * dy)
