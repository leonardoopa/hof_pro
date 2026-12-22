"""Pontos livres do rosto de referência: da imagem para o template canônico 2D (módulo puro, sem bpy).

O profissional clica livremente na foto de referência e o ponto chega sem `point_key`. Para
saber onde ele cai na cabeça, usamos os 75 pontos nomeados como âncoras: cada um tem uma
posição na imagem de referência (`MODEL_TEMPLATE` do `modelFace.js`) e outra no template
canônico 2D (`templates/canonical-2d.json`). Triangulamos as âncoras da imagem (Delaunay) e
levamos o ponto livre para o template com as mesmas coordenadas baricêntricas do triângulo
que o contém. O resultado fica no espaço do template, o mesmo dos pontos nomeados.
"""
from __future__ import annotations

import math
import re
from dataclasses import dataclass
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
    template canônico 2D.
    """

    src: list[tuple[float, float]]
    dst: list[tuple[float, float]]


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


def to_canonical(x: float, y: float, pairs: Pairs, triangles) -> tuple[float, float]:
    """Leva (x, y) da imagem de referência para o template canônico 2D.

    Usa as coordenadas baricêntricas no triângulo da triangulação que contém o ponto (sobre
    aresta ou vértice vale o mesmo, a interpolação é contínua). Fora de todos os triângulos
    escolhe o de centroide mais próximo e extrapola com as mesmas coordenadas baricêntricas.
    Levanta ValueError se (x, y) não for finito ou se não houver triângulo utilizável.
    """
    if not (math.isfinite(x) and math.isfinite(y)):
        raise ValueError(f"Coordenada não finita: ({x}, {y}).")
    candidatos = []
    for t in triangles:
        a, b, c = (pairs.src[i] for i in t)
        bary = _baricentricas(x, y, a, b, c)
        if bary is not None:
            candidatos.append((t, bary))
    if not candidatos:
        raise ValueError("Triangulação sem triângulo utilizável.")
    escolhido = next((cb for cb in candidatos if min(cb[1]) >= -_TOL_BARICENTRICA), None)
    if escolhido is None:
        def distancia(cb):
            xs, ys = zip(*(pairs.src[i] for i in cb[0]))
            return (x - sum(xs) / 3) ** 2 + (y - sum(ys) / 3) ** 2

        escolhido = min(candidatos, key=distancia)
    t, (la, lb, lc) = escolhido
    a, b, c = (pairs.dst[i] for i in t)
    return (la * a[0] + lb * b[0] + lc * c[0], la * a[1] + lb * b[1] + lc * c[1])
