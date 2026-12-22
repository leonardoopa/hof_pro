"""Testes da cena montada, dos renders e do manifest.

A cena é montada e renderizada uma vez só (na primeira chamada de `_estado`), numa
pasta temporária com o `reference-demo`; os testes leem o resultado guardado.
"""
import json
import os
import subprocess
import sys
import tempfile

import bpy

import hof3d
from hof3d import scene

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEMO = os.path.join(RAIZ, "plans", "reference-demo.json")
BUILD = os.path.join(RAIZ, "scripts", "build.py")
AVISO = "Ilustração gerada a partir do plano. Não é previsão de resultado."
FORA_DO_ROSTO = {"platisma", "mandibula", "masseter", "temporas"}

_CACHE = {}


def _estado():
    """Monta e renderiza uma vez; devolve {"pasta", "manifest", "marcadores"}."""
    if not _CACHE:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        pasta = tempfile.mkdtemp(prefix="hof3d_build_")
        hof3d.build_scene(DEMO)
        caminho = hof3d.render_all(pasta, DEMO, video=True)
        with open(caminho, encoding="utf-8") as f:
            manifest = json.load(f)
        colecao = bpy.data.collections[scene.COLECAO_MARCADORES]
        _CACHE.update(pasta=pasta, manifest=manifest, marcadores=len(colecao.objects))
    return _CACHE


def _tela(manifest, arquivo):
    return [(p, p["screen"][arquivo]) for p in manifest["points"]]


def test_arquivos_do_manifest_existem():
    est = _estado()
    m = est["manifest"]
    assert len(m["images"]) == 12
    assert len(m["videos"]) == 2
    for item in m["images"] + m["videos"]:
        caminho = os.path.join(est["pasta"], item["file"])
        assert os.path.getsize(caminho) > 0, caminho
    assert m["blend"] == "cena.blend"
    assert os.path.getsize(os.path.join(est["pasta"], "cena.blend")) > 0


def test_manifest_campos():
    m = _estado()["manifest"]
    assert m["version"] == 1
    assert m["disclaimer"] == AVISO
    assert len(m["points"]) == 75
    assert m["warnings"] == []
    assert m["videos"][0]["frames"] == 174
    assert m["plan"] == {"source": "plans/reference-demo.json", "id": 1, "title": "Demonstração"}
    assert m["generated_at"].endswith("Z")
    neutras = {i["file"] for i in m["images"] if i["kind"] == "neutro"}
    assert len(neutras) == 6
    for p in m["points"]:
        assert set(p["screen"]) == neutras, p["id"]
        assert p["id"].startswith("%s.%s.%s." % (p["region"], p["side"], p["point_key"]))


def test_lado_d_na_esquerda():
    m = _estado()["manifest"]
    for p, s in _tela(m, "antes_frente.png"):
        if p["side"] == "D" or (p["side"] == "C" and p["point_key"].endswith("_d")):
            assert s["x"] < 0.5, (p["id"], s)


def test_perfil_esconde_lado_e():
    m = _estado()["manifest"]
    visiveis = [p["id"] for p, s in _tela(m, "antes_perfil_d.png") if p["side"] == "E" and s["visible"]]
    assert visiveis == [], visiveis


def test_frente_mostra_tudo_do_rosto():
    m = _estado()["manifest"]
    escondidos = [p["id"] for p, s in _tela(m, "antes_frente.png") if p["region"] not in FORA_DO_ROSTO and not s["visible"]]
    assert escondidos == [], escondidos


def test_amount_zero_tem_marcador():
    est = _estado()
    assert est["marcadores"] == len(est["manifest"]["points"]) == 75


def _cinza(pasta, arquivo):
    """Imagem em níveis de cinza (0 a 255), linha 0 no topo."""
    import numpy as np

    img = bpy.data.images.load(os.path.join(pasta, arquivo))
    try:
        w, h = img.size
        px = np.empty(w * h * 4, dtype=np.float32)
        img.pixels.foreach_get(px)
    finally:
        bpy.data.images.remove(img)
    return px.reshape(h, w, 4)[::-1, :, :3].mean(axis=2) * 255.0


def _diferenca_na_caixa(est, a, b, regioes, margem):
    """Média de |a - b| (níveis de cinza) na caixa dos pontos das regiões em antes_frente.png."""
    import numpy as np

    telas = [p["screen"]["antes_frente.png"] for p in est["manifest"]["points"] if p["region"] in regioes]
    x0, x1 = min(t["x"] for t in telas) - margem, max(t["x"] for t in telas) + margem
    y0, y1 = min(t["y"] for t in telas) - margem, max(t["y"] for t in telas) + margem
    ia, ib = _cinza(est["pasta"], a), _cinza(est["pasta"], b)
    h, w = ia.shape
    caixa = (slice(int(y0 * h), int(y1 * h)), slice(int(x0 * w), int(x1 * w)))
    return float(np.abs(ia[caixa] - ib[caixa]).mean())


def test_toxina_visivel_nas_expressoes():
    """A toxina muda a imagem da expressão: >= 3 níveis de cinza em média na caixa tratada."""
    est = _estado()
    franzir = _diferenca_na_caixa(est, "antes_franzir.png", "depois_franzir.png", {"glabela"}, 0.02)
    surpresa = _diferenca_na_caixa(est, "antes_surpresa.png", "depois_surpresa.png", {"testa"}, 0.03)
    print("diferença antes/depois: franzir %.2f, surpresa %.2f" % (franzir, surpresa))
    assert franzir >= 3.0, franzir
    assert surpresa >= 3.0, surpresa


def test_plano_inexistente():
    pasta = tempfile.mkdtemp(prefix="hof3d_sem_plano_")
    r = subprocess.run(
        [bpy.app.binary_path, "-b", "--factory-startup", "--python-exit-code", "1", "-P", BUILD, "--",
         "--plan", "nao_existe.json", "--out", pasta],
        capture_output=True, text=True, timeout=120,
    )
    assert r.returncode == 1, (r.returncode, r.stdout[-2000:], r.stderr[-2000:])
    assert "não existe" in (r.stdout + r.stderr)


def test_reset_nao_apaga_do_usuario():
    _estado()
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(30.0, 0.0, 0.0))
    bpy.context.active_object.name = "MeuCubo"
    resultado = hof3d.build_scene(DEMO, reset=True)
    assert "MeuCubo" in bpy.data.objects
    assert bpy.data.objects["MeuCubo"].name in bpy.context.scene.objects
    assert resultado["points"] == 75 and resultado["warnings"] == []
    # O reset não deixa cópias da cabeça nem dos marcadores.
    assert len(bpy.data.collections[scene.COLECAO_MARCADORES].objects) == 75
    assert [o.name for o in bpy.data.objects if o.name.startswith("Cabeca")] == ["Cabeca"]


def test_render_reconstroi_quando_o_plano_muda():
    """Plano editado no mesmo caminho: render_all remonta a cena em vez de usar a antiga."""
    import numpy as np

    from hof3d import geometry, shapes

    bpy.ops.wm.read_factory_settings(use_empty=True)
    pasta = tempfile.mkdtemp(prefix="hof3d_plano_editado_")
    caminho = os.path.join(pasta, "plano.json")
    with open(DEMO, encoding="utf-8") as f:
        plano = json.load(f)
    with open(caminho, "w", encoding="utf-8") as f:
        json.dump(plano, f, ensure_ascii=False)
    hof3d.build_scene(caminho)

    labio = geometry.load_points3d()[("boca", "C", "vermelhao_superior")]["position"]
    cabeca = bpy.data.objects["Cabeca"]

    def volume_no_labio():
        base = np.array([v.co for v in cabeca.data.shape_keys.key_blocks["Basis"].data])
        perto = np.linalg.norm(base - np.asarray(labio), axis=1) < 0.3
        return float(np.linalg.norm(shapes.vertex_displacement(cabeca, "volume"), axis=1)[perto].max())

    antes = volume_no_labio()
    assert antes > 0.1, antes
    for p in plano["points"]:
        if p["region"] == "boca":
            p["amount"] = 0.0
    with open(caminho, "w", encoding="utf-8") as f:
        json.dump(plano, f, ensure_ascii=False)

    hof3d.render_all(os.path.join(pasta, "out"), caminho, video=False)
    cabeca = bpy.data.objects["Cabeca"]
    depois = volume_no_labio()
    assert depois < 0.005, (antes, depois)
