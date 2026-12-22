"""HOF PRO 3D: cabeça cinza em 3D montada a partir do plano facial do HOF PRO.

Os módulos puros (catalog, plan, effects, geometry, expressions) não importam bpy
e rodam com o pytest. Os módulos com bpy (head, shapes, scene, render) só rodam
dentro do Blender.
"""

__version__ = "0.1.0"


def build_scene(plan_path, reset=True):
    """Monta a cena do plano no Blender (ver `hof3d.scene.build_scene`)."""
    from hof3d import scene

    return scene.build_scene(plan_path, reset=reset)


def render_all(out_dir, plan_path, still_samples=8, video=True):
    """Renderiza imagens, vídeos, `cena.blend` e `manifest.json` (ver `hof3d.render.render_all`)."""
    from hof3d import render

    return render.render_all(out_dir, plan_path, still_samples=still_samples, video=video)
