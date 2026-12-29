"""Executor dos testes dentro do Blender (sem pytest).

Uso:
    blender -b --factory-startup --python-exit-code 1 -P tests_blender/run.py -- [filtro]

Descobre tests_blender/test_*.py, importa cada arquivo e roda as funções test_*.
Imprime uma linha por teste com `ok` ou `FALHOU`. Sai com código 1 se algum falhar.
O filtro opcional (depois do `--`) seleciona testes cujo nome "arquivo.função"
contenha o texto, por exemplo `smoke` ou `test_saida_video`.
"""
import importlib.util
import os
import sys
import traceback

PASTA_TESTES = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(PASTA_TESTES)

# Os módulos do projeto ficam em src/ (import hof3d).
SRC = os.path.join(RAIZ, "src")
if SRC not in sys.path:
    sys.path.insert(0, SRC)
# Os testes podem importar utilitários dos vizinhos em tests_blender/.
if PASTA_TESTES not in sys.path:
    sys.path.insert(0, PASTA_TESTES)


def _filtro():
    """Texto depois do `--` na linha de comando do Blender (vazio se não houver)."""
    if "--" in sys.argv:
        return " ".join(sys.argv[sys.argv.index("--") + 1:]).strip()
    return ""


def _importar(caminho):
    nome = os.path.splitext(os.path.basename(caminho))[0]
    spec = importlib.util.spec_from_file_location(nome, caminho)
    modulo = importlib.util.module_from_spec(spec)
    sys.modules[nome] = modulo
    spec.loader.exec_module(modulo)
    return nome, modulo


def main():
    filtro = _filtro()
    arquivos = sorted(
        os.path.join(PASTA_TESTES, f)
        for f in os.listdir(PASTA_TESTES)
        if f.startswith("test_") and f.endswith(".py")
    )

    total = 0
    falhas = 0
    for caminho in arquivos:
        try:
            nome_modulo, modulo = _importar(caminho)
        except Exception:
            # Arquivo que nem importa conta como falha, com o motivo na saída.
            total += 1
            falhas += 1
            print("%s (importação) ... FALHOU" % os.path.basename(caminho))
            traceback.print_exc()
            continue

        funcoes = sorted(n for n in dir(modulo) if n.startswith("test_") and callable(getattr(modulo, n)))
        for nome in funcoes:
            completo = "%s.%s" % (nome_modulo, nome)
            if filtro and filtro not in completo:
                continue
            total += 1
            try:
                getattr(modulo, nome)()
            except Exception:
                falhas += 1
                print("%s ... FALHOU" % completo)
                traceback.print_exc()
            else:
                print("%s ... ok" % completo)

    if total == 0:
        print("Nenhum teste encontrado%s." % (" para o filtro '%s'" % filtro if filtro else ""))
        sys.exit(1)

    print("\n%d testes, %d falharam" % (total, falhas))
    sys.stdout.flush()
    sys.exit(1 if falhas else 0)


main()
