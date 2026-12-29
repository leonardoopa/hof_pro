"""CLI do Blender: plano do HOF PRO -> imagens, vídeos, cena.blend e manifest.json.

Uso:
    blender -b --factory-startup --python-exit-code 1 -P scripts/build.py -- \
        --plan plans/reference-demo.json --out out/reference-demo [--no-video] [--samples N]
"""
import argparse
import os
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(RAIZ, "src")
if SRC not in sys.path:
    sys.path.insert(0, SRC)


def _argumentos():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser(prog="build.py", description="Monta e renderiza a cena de um plano.")
    p.add_argument("--plan", required=True, help="arquivo JSON do plano (PlanOut do HOF PRO)")
    p.add_argument("--out", required=True, help="pasta de saída")
    p.add_argument("--no-video", action="store_true", help="não renderiza os vídeos")
    p.add_argument("--samples", type=int, default=8, help="amostras de AA das imagens (padrão 8)")
    return p.parse_args(argv)


def main():
    args = _argumentos()
    if not os.path.isfile(args.plan):
        print("Erro: o plano %s não existe." % args.plan, file=sys.stderr)
        sys.stderr.flush()
        sys.exit(1)

    import bpy

    import hof3d

    bpy.ops.wm.read_factory_settings(use_empty=True)
    resultado = hof3d.build_scene(args.plan)
    for aviso in resultado["warnings"]:
        print("Aviso: %s" % aviso["message"])
    manifest = hof3d.render_all(args.out, args.plan, still_samples=args.samples, video=not args.no_video)
    print(manifest)


main()
