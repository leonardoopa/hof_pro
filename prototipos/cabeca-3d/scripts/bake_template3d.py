"""(Blender) Leva os 75 pontos do template 2D para a cabeça e grava templates/canonical-3d.json.

Uso: make bake
     (= blender -b --factory-startup --python-exit-code 1 -P scripts/bake_template3d.py)
"""
import json
import os
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(RAIZ, "src"))

import bpy  # noqa: E402

from hof3d import geometry, head  # noqa: E402


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    obj = head.build_head()
    pontos = head.bake_points(obj)
    destino = geometry.TEMPLATE_3D_PADRAO
    with open(destino, "w", encoding="utf-8") as f:
        json.dump({"points": pontos}, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print("gravado %s (%d pontos, cabeça com %d vértices)" % (destino, len(pontos), len(obj.data.vertices)))


main()
