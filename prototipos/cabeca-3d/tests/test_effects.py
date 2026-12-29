"""Testes das fórmulas ilustrativas dos efeitos (cm)."""
import pytest

from hof3d import effects
from hof3d.effects import (
    MAX_TOTAL_DISPLACEMENT,
    falloff,
    toxin_attenuation,
    toxin_radius,
    volume_amplitude,
    volume_radius,
)


def test_falloff():
    assert falloff(0, 1) == 1
    assert falloff(1, 1) == 0
    assert falloff(2, 1) == 0
    assert 0 < falloff(0.5, 1) < 1


def test_falloff_raio_invalido():
    assert falloff(0, 0) == 0
    assert falloff(0.1, -1) == 0


def test_volume_cresce_e_tem_teto():
    a_pouco = volume_amplitude("malar", "preenchimento", 0.1, 1.0)
    a_mais = volume_amplitude("malar", "preenchimento", 0.5, 1.0)
    assert 0 < a_pouco < a_mais
    assert volume_amplitude("malar", "preenchimento", 200, 1.0) == 0.45
    assert volume_amplitude("boca", "preenchimento", 200, 1.0) == 0.55
    assert volume_amplitude("malar", "preenchimento", 0, 1.0) == 0
    assert volume_amplitude("malar", "preenchimento", -1, 1.0) == 0


def test_teto_vale_para_qualquer_ganho():
    for gain in (0.3, 0.6, 0.8, 1.0):
        assert volume_amplitude("mento", "outro", 200, gain) <= 0.45


def test_ganho_por_produto():
    cheio = volume_amplitude("malar", "preenchimento", 0.5, 1.0)
    booster = volume_amplitude("malar", "skinbooster", 0.5, 0.3)
    assert booster < cheio


def test_raio_do_volume():
    # Fora da boca: 1,6 + 0,9 * sqrt(ml), largo o bastante para ler como plenitude.
    assert volume_radius("malar", 0) == pytest.approx(1.6)
    assert volume_radius("malar", 1) == pytest.approx(2.5)
    assert volume_radius("mento", 4) == pytest.approx(3.4)
    assert volume_radius("zigomatico", 0.25) == pytest.approx(2.05)
    # Boca: mais contida, 0,8 * (0,9 + 0,6 * sqrt(ml)).
    assert volume_radius("boca", 0) == pytest.approx(0.72)
    assert volume_radius("boca", 1) == pytest.approx(1.2)
    assert volume_radius("boca", 4) == pytest.approx(1.68)
    assert volume_radius("malar", 0.5) > volume_radius("malar", 0.1)
    assert volume_radius("malar", -1) == pytest.approx(1.6)


def test_toxina():
    assert toxin_attenuation(0) == 0
    # min(0,85, 0,35 + 0,08 * U): 2 U -> 0,51; 4 U -> 0,67.
    assert toxin_attenuation(2) == pytest.approx(0.51)
    assert toxin_attenuation(4) == pytest.approx(0.67)
    assert toxin_attenuation(100) == 0.85
    assert toxin_attenuation(-3) == 0


def test_raio_da_toxina():
    assert toxin_radius(0) == pytest.approx(1.2)
    assert toxin_radius(4) == pytest.approx(1.5)
    assert toxin_radius(16) > toxin_radius(4)


def test_teto_total():
    assert MAX_TOTAL_DISPLACEMENT == 0.6
    assert effects.MAX_TOTAL_DISPLACEMENT == 0.6
