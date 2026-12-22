"""Alças das expressões ilustrativas (módulo puro, sem bpy).

Cada expressão é uma lista de alças. Uma alça puxa os vértices em volta de um
landmark do mesh canônico: o deslocamento de um vértice é `offset * falloff(d, radius)`,
com `d` a distância até o landmark, e as alças de uma expressão se somam.

Eixos da cena (cm): frente em -Y, topo em +Z, lado D (direito do paciente) em -X.
"Para dentro" no lado D é +X; "para fora" é -X; "para trás" é +Y.
O lado E é sempre o espelho do D: mesmo raio e `offset.x` com sinal trocado.
Os valores são ilustrativos: mostram o movimento, não medem músculo.
"""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Handle:
    """Alça de deformação: landmark canônico, raio (cm) e deslocamento no centro (cm)."""

    landmark: int
    radius: float
    offset: tuple[float, float, float]


# Pares D -> E usados aqui (do `SIDES` do template.js do HOF PRO).
_PARES = {70: 300, 105: 334, 107: 336, 61: 291, 50: 280, 145: 374}


def _par(landmark_d: int, radius: float, offset_d: tuple[float, float, float]) -> list[Handle]:
    """Alça do lado D e o espelho dela no lado E."""
    x, y, z = offset_d
    return [Handle(landmark_d, radius, (x, y, z)), Handle(_PARES[landmark_d], radius, (-x, y, z))]


EXPRESSIONS: dict[str, list[Handle]] = {
    # Franzir (glabela): cabeças das sobrancelhas para dentro, para baixo e para a
    # frente (o corrugador "embola"); meio da sobrancelha acompanha; prócero desce e
    # afunda um pouco, o que abre o sulco vertical entre as sobrancelhas no cinza.
    "franzir": [
        *_par(107, 1.5, (0.38, -0.22, -0.42)),
        *_par(105, 1.4, (0.18, -0.06, -0.22)),
        Handle(9, 1.6, (0.0, 0.1, -0.3)),
    ],
    # Surpresa (frontal): sobrancelhas sobem, mais no meio e na cauda; a testa sobe pouco.
    "surpresa": [
        *_par(70, 1.8, (0.0, 0.0, 0.5)),
        *_par(105, 1.8, (0.0, -0.05, 0.6)),
        *_par(107, 1.5, (0.0, 0.0, 0.45)),
        Handle(151, 2.4, (0.0, 0.0, 0.2)),
    ],
    # Sorriso: cantos da boca para cima, para fora e para trás; bochechas sobem e vêm
    # um pouco à frente; pálpebra inferior sobe de leve (raio pequeno, não fecha o olho).
    "sorriso": [
        *_par(61, 1.6, (-0.45, 0.35, 0.5)),
        *_par(50, 1.9, (0.0, -0.15, 0.4)),
        *_par(145, 0.7, (0.0, -0.03, 0.14)),
    ],
}
