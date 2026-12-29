"""Teste de fumaça do pacote puro: confirma que ele importa e informa a versão."""
import hof3d


def test_versao():
    assert hof3d.__version__ == "0.1.0"
