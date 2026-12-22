"""Fórmulas dos efeitos ilustrativos (módulo puro, sem bpy).

Todas as medidas estão em centímetros, a unidade da cena. Os valores são ilustrativos,
escolhidos no espírito do `simulate.js` do HOF PRO: mostram o sentido do efeito, não
preveem resultado clínico.
"""
from __future__ import annotations

from math import sqrt

# Teto da soma dos deslocamentos num mesmo vértice (cm). Impede a malha de dobrar
# para dentro quando há dose extrema ou dois tratamentos no mesmo ponto.
MAX_TOTAL_DISPLACEMENT = 0.6

# Teto da amplitude de um único volume (cm): a boca aceita um pouco mais.
_TETO_BOCA = 0.55
_TETO_PADRAO = 0.45


def falloff(d: float, r: float) -> float:
    """Queda suave de 1 (no centro) a 0 (na borda): (1 - (d/r)^2)^2 para d < r, senão 0."""
    if r <= 0 or d >= r:
        return 0.0
    t = (d / r) ** 2
    return (1.0 - t) ** 2


def volume_radius(region: str, ml: float) -> float:
    """Raio de influência do preenchimento, em cm. A boca é mais contida (x 0,8)."""
    raio = 0.9 + 0.6 * sqrt(max(ml, 0.0))
    return raio * (0.8 if region == "boca" else 1.0)


def volume_amplitude(region: str, treatment: str, ml: float, gain: float) -> float:
    """Deslocamento máximo do volume, em cm, com teto de 0,55 na boca e 0,45 nas demais regiões.

    `gain` já traz a diferença entre os produtos (catalog.volume_gain); `treatment` fica
    na assinatura para o registro e para ajustes futuros por produto.
    """
    if ml <= 0:
        return 0.0
    teto = _TETO_BOCA if region == "boca" else _TETO_PADRAO
    return max(0.0, min(teto, (0.12 + 0.35 * sqrt(ml)) * gain))


def toxin_radius(units: float) -> float:
    """Raio de influência da toxina, em cm."""
    return 1.2 + 0.15 * sqrt(max(units, 0.0))


def toxin_attenuation(units: float) -> float:
    """Fração (0 a 0,85) em que a toxina atenua a expressão; 0 sem dose."""
    if units <= 0:
        return 0.0
    return min(0.85, 0.25 + 0.06 * units)
