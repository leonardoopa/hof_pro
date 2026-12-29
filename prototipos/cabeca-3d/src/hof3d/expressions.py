"""Alças das expressões ilustrativas (módulo puro, sem bpy).

Cada expressão é uma lista de alças. Uma alça puxa os vértices em volta de um
landmark do mesh canônico: o deslocamento de um vértice é `offset * falloff(d, radius)`,
com `d` a distância até o centro da alça (o landmark somado a `shift`), e as alças de
uma expressão se somam. O `shift` serve para as rugas da testa, onde o mesh canônico
só tem duas fileiras de landmarks.

Eixos da cena (cm): frente em -Y, topo em +Z, lado D (direito do paciente) em -X.
"Para dentro" no lado D é +X; "para fora" é -X; "para trás" é +Y.
O lado E é sempre o espelho do D: mesmo raio e `offset.x` com sinal trocado.
Os valores são ilustrativos: mostram o movimento, não medem músculo.
"""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Handle:
    """Alça de deformação: landmark canônico, raio (cm), deslocamento no centro (cm) e
    deslocamento opcional do centro em relação ao landmark (cm)."""

    landmark: int
    radius: float
    offset: tuple[float, float, float]
    shift: tuple[float, float, float] = (0.0, 0.0, 0.0)


# Pares D -> E usados aqui: os do `SIDES` do template.js do HOF PRO e, além deles, os
# espelhos no mesh canônico (66, 55, 108, 69, 104, 109, 67; conferidos em tests/test_expressions.py).
_PARES = {70: 300, 105: 334, 107: 336, 61: 291, 50: 280, 145: 374,
          66: 296, 55: 285, 108: 337, 69: 299, 104: 333, 109: 338, 67: 297}


def _par(landmark_d: int, radius: float, offset_d: tuple[float, float, float],
         shift_d: tuple[float, float, float] = (0.0, 0.0, 0.0)) -> list[Handle]:
    """Alça do lado D e o espelho dela no lado E (offset e shift com x trocado)."""
    x, y, z = offset_d
    sx, sy, sz = shift_d
    return [Handle(landmark_d, radius, (x, y, z), (sx, sy, sz)),
            Handle(_PARES[landmark_d], radius, (-x, y, z), (-sx, sy, sz))]


def _ruga(radius: float, offset: tuple[float, float, float], dz: float = 0.0) -> list[Handle]:
    """Ruga horizontal da testa: alças na fileira 151/108/69/104 e no meio delas, `dz` cm acima.

    Os `shift` em x levam do landmark ao meio do vão até o vizinho mais perto da linha média
    (no lado D, "para dentro" é +X). A ruga afunda (+Y) e sobe junto com a testa.
    """
    _, y, z = offset
    lateral = (0.0, y * 0.8, z * 0.8)
    return [
        Handle(151, radius, (0.0, y, z), (0.0, 0.0, dz)),
        *_par(108, radius, (0.0, y, z), (0.0, 0.0, dz)),
        *_par(108, radius, (0.0, y, z), (0.81, 0.0, dz)),
        *_par(69, radius, (0.0, y, z), (0.0, 0.0, dz)),
        *_par(69, radius, (0.0, y, z), (0.72, 0.0, dz)),
        *_par(104, radius, lateral, (0.0, 0.0, dz)),
        *_par(104, radius, lateral, (0.74, 0.0, dz + 0.12)),
    ]


EXPRESSIONS: dict[str, list[Handle]] = {
    # Franzir (glabela): cabeças das sobrancelhas para dentro, para baixo e para a
    # frente (o corrugador "embola"); meio da sobrancelha acompanha; no meio, a glabela
    # afunda e desce (sulco vertical entre as sobrancelhas) e o prócero faz a linha
    # horizontal na raiz do nariz.
    "franzir": [
        *_par(107, 1.5, (0.55, -0.4, -0.55)),
        *_par(66, 1.4, (0.3, -0.15, -0.4)),
        *_par(105, 1.4, (0.15, -0.05, -0.25)),
        Handle(9, 0.9, (0.0, 0.3, -0.2)),
        Handle(8, 1.0, (0.0, 0.15, -0.3)),
    ],
    # Surpresa (frontal): sobrancelhas sobem bastante, mais no meio e na cauda; a pele
    # da testa embola em rugas horizontais: a linha de 151/108/69/104 afunda e a faixa
    # logo acima das sobrancelhas vem um pouco à frente.
    "surpresa": [
        *_par(70, 1.8, (0.0, 0.0, 0.75)),
        *_par(105, 1.8, (0.0, -0.2, 0.9)),
        *_par(107, 1.5, (0.0, -0.15, 0.7)),
        Handle(151, 2.4, (0.0, 0.0, 0.25)),
        # Rugas: dobras para a frente (-Y) e sulcos para trás (+Y), alternados.
        *_ruga(0.9, (0.0, -0.5, 0.2), dz=-0.45),
        *_ruga(0.9, (0.0, 0.5, 0.2), dz=0.2),
        *_ruga(0.9, (0.0, -0.4, 0.15), dz=0.85),
        *_ruga(0.9, (0.0, 0.35, 0.1), dz=1.5),
    ],
    # Sorriso: cantos da boca para cima, para fora e para trás; bochechas sobem e vêm
    # um pouco à frente; pálpebra inferior sobe de leve (raio pequeno, não fecha o olho).
    "sorriso": [
        *_par(61, 1.6, (-0.45, 0.35, 0.5)),
        *_par(50, 1.9, (0.0, -0.15, 0.4)),
        *_par(145, 0.7, (0.0, -0.03, 0.14)),
    ],
}
