"""Geometria pura (sem bpy): leitor de OBJ, troca de eixos e mapa imagem 2D -> cena.

Convenções da cena: centímetros, frente da cabeça olhando para -Y, topo em +Z.
O OBJ do MediaPipe usa Y para cima e Z apontando para a câmera.
"""
import json
import os
from dataclasses import dataclass

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OBJ_PADRAO = os.path.join(RAIZ, "vendor", "mediapipe", "canonical_face_model.obj")
FACE_JSON_PADRAO = os.path.join(RAIZ, "vendor", "hof_pro", "canonical-face.json")
TEMPLATE_2D_PADRAO = os.path.join(RAIZ, "templates", "canonical-2d.json")
TEMPLATE_3D_PADRAO = os.path.join(RAIZ, "templates", "canonical-3d.json")


def read_obj(path):
    """Lê só as linhas `v` e `f` do OBJ.

    Devolve (vértices, faces). Os índices das faces começam em 0 e ignoram
    `vt`/`vn` (em `f a/b/c` só o `a` conta). A ordem é a do arquivo.
    """
    verts = []
    faces = []
    with open(path, encoding="utf-8") as f:
        for linha in f:
            partes = linha.split()
            if not partes:
                continue
            if partes[0] == "v":
                verts.append(tuple(float(c) for c in partes[1:4]))
            elif partes[0] == "f":
                faces.append(tuple(int(t.split("/")[0]) - 1 for t in partes[1:]))
    return verts, faces


def to_blender(v):
    """(x, y, z) do OBJ (Y para cima, Z para a câmera) vira (x, -z, y) da cena."""
    x, y, z = v
    return (x, -z, y)


@dataclass
class ImageMap:
    """Mapa linear, separado por eixo, da imagem normalizada para o plano X-Z da cena."""

    ax: float
    bx: float
    az: float
    bz: float
    residual_max: float

    def to_scene(self, x, y):
        """(x_img, y_img) normalizados -> (X, Z) da cena em cm."""
        return (self.ax * x + self.bx, self.az * y + self.bz)


def _reta(us, vs):
    """Mínimos quadrados de v = a*u + b (forma fechada)."""
    n = len(us)
    mu = sum(us) / n
    mv = sum(vs) / n
    suu = sum((u - mu) ** 2 for u in us)
    suv = sum((u - mu) * (v - mv) for u, v in zip(us, vs))
    a = suv / suu
    return a, mv - a * mu


def fit_image_map(landmarks_xy, verts_xz):
    """Ajusta x_img -> X e y_img -> Z por mínimos quadrados, cada eixo separado."""
    xs = [p[0] for p in landmarks_xy]
    ys = [p[1] for p in landmarks_xy]
    Xs = [p[0] for p in verts_xz]
    Zs = [p[1] for p in verts_xz]
    ax, bx = _reta(xs, Xs)
    az, bz = _reta(ys, Zs)
    residuo = max(
        max(abs(ax * x + bx - X), abs(az * y + bz - Z)) for x, y, X, Z in zip(xs, ys, Xs, Zs)
    )
    return ImageMap(ax, bx, az, bz, residuo)


def canonical_image_map(obj_path=None, face_json_path=None):
    """Mapa da imagem canônica do HOF PRO para a cena, a partir dos 468 landmarks."""
    verts, _ = read_obj(obj_path or OBJ_PADRAO)
    with open(face_json_path or FACE_JSON_PADRAO, encoding="utf-8") as f:
        landmarks = json.load(f)["landmarks"]
    cena = [to_blender(v) for v in verts]
    return fit_image_map([(p["x"], p["y"]) for p in landmarks], [(v[0], v[2]) for v in cena])


def load_points2d(path=None):
    """Pontos do template 2D (lista de dicts com region, side, point_key, x, y)."""
    with open(path or TEMPLATE_2D_PADRAO, encoding="utf-8") as f:
        return json.load(f)["points"]


def load_points3d(path=None):
    """Pontos do template 3D por (region, side, point_key) -> {"position", "normal"}."""
    with open(path or TEMPLATE_3D_PADRAO, encoding="utf-8") as f:
        pontos = json.load(f)["points"]
    return {
        (p["region"], p["side"], p["point_key"]): {"position": list(p["position"]), "normal": list(p["normal"])}
        for p in pontos
    }
