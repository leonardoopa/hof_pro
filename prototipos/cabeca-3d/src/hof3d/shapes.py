"""Efeitos do plano em shape keys da cabeça (bpy + numpy).

Chaves criadas, todas relativas a `Basis`:
- `volume`: produtos em ml empurram a pele ao longo da normal do vértice (normal da
  Basis alisada, ver `SUAVIZACAO_NORMAIS`), com teto `effects.MAX_TOTAL_DISPLACEMENT`;
- `franzir`, `surpresa`, `sorriso`: expressões feitas com as alças de `expressions`;
- `<expr>_depois`: a mesma expressão atenuada pelos pontos de toxina.

As fórmulas (raio, amplitude, atenuação) ficam em `effects`. Aqui elas são aplicadas
em todos os vértices de uma vez com numpy (`foreach_get` / `foreach_set`).
"""
from __future__ import annotations

import numpy as np

from hof3d import effects, head, plan
from hof3d.expressions import EXPRESSIONS

NOMES_EXPRESSOES = ("franzir", "surpresa", "sorriso")
CHAVES = ("Basis", "volume") + tuple(n for e in NOMES_EXPRESSOES for n in (e, e + "_depois"))

# Passadas de suavização das normais usadas como direção do volume. A normal crua
# vira muito nos vincos côncavos (entre os lábios, base do nariz) e, com 0,6 cm de
# deslocamento, a malha dobra ali. Com 384 passadas (cerca de 1,4 cm de alcance nesta
# malha) o teste com 200 ml não inverte nenhum triângulo; com 256 já não inverte e
# com 128 ainda inverte 96, então há folga.
SUAVIZACAO_NORMAIS = 384

UNIDADE_VOLUME = "ml"
UNIDADE_TOXINA = "U"


def _falloff(d: np.ndarray, r: float) -> np.ndarray:
    """Versão vetorizada de `effects.falloff`: (1 - (d/r)^2)^2 para d < r, senão 0."""
    if r <= 0:
        return np.zeros_like(d)
    t = (d / r) ** 2
    return np.where(d < r, (1.0 - t) ** 2, 0.0)


def _ler(colecao, atributo: str, n: int) -> np.ndarray:
    dados = np.empty(n * 3, dtype=np.float64)
    colecao.foreach_get(atributo, dados)
    return dados.reshape(n, 3)


def _normais_suaves(malha, normais, passadas=SUAVIZACAO_NORMAIS):
    """Normais dos vértices alisadas: cada passada mistura metade com a média dos vizinhos."""
    n = len(normais)
    arestas = np.empty(len(malha.edges) * 2, dtype=np.int64)
    malha.edges.foreach_get("vertices", arestas)
    a, b = arestas[0::2], arestas[1::2]
    grau = np.maximum(np.bincount(arestas, minlength=n), 1).astype(np.float64)
    atual = normais.copy()
    for _ in range(passadas):
        media = np.empty_like(atual)
        for k in range(3):
            media[:, k] = np.bincount(a, weights=atual[b, k], minlength=n) + np.bincount(b, weights=atual[a, k], minlength=n)
        atual = 0.5 * atual + 0.5 * media / grau[:, None]
        atual /= np.maximum(np.linalg.norm(atual, axis=1), 1e-12)[:, None]
    return atual


def _posicao(points3d, p):
    info = points3d.get(plan.key3d(p))
    return None if info is None else np.asarray(info["position"], dtype=np.float64)


def _volume(co, points, points3d, catalog):
    """Deslocamento escalar (cm) ao longo da normal em cada vértice, com teto."""
    soma = np.zeros(len(co))
    usados = 0
    for p in points:
        if p.unit != UNIDADE_VOLUME or p.amount <= 0:
            continue
        centro = _posicao(points3d, p)
        if centro is None:
            continue
        ganho = catalog.volume_gain(p.treatment)
        amplitude = effects.volume_amplitude(p.region, p.treatment, p.amount, ganho)
        if amplitude <= 0:
            continue
        raio = effects.volume_radius(p.region, p.amount)
        soma += amplitude * _falloff(np.linalg.norm(co - centro, axis=1), raio)
        usados += 1
    return np.minimum(soma, effects.MAX_TOTAL_DISPLACEMENT), usados


def _expressao(obj, co, nome):
    """Deslocamento (n, 3) da expressão: soma das alças."""
    desl = np.zeros_like(co)
    for alca in EXPRESSIONS[nome]:
        centro = np.asarray(head.landmark(obj, alca.landmark), dtype=np.float64) + np.asarray(alca.shift, dtype=np.float64)
        peso = _falloff(np.linalg.norm(co - centro, axis=1), alca.radius)
        desl += peso[:, None] * np.asarray(alca.offset, dtype=np.float64)
    return desl


def _atenuacao(co, points, points3d):
    """Fração atenuada em cada vértice: o maior efeito entre os pontos de toxina."""
    maior = np.zeros(len(co))
    usados = 0
    for p in points:
        if p.unit != UNIDADE_TOXINA or p.amount <= 0:
            continue
        centro = _posicao(points3d, p)
        if centro is None:
            continue
        forca = effects.toxin_attenuation(p.amount)
        raio = effects.toxin_radius(p.amount)
        maior = np.maximum(maior, forca * _falloff(np.linalg.norm(co - centro, axis=1), raio))
        usados += 1
    return maior, usados


def _gravar(obj, nome, coords):
    chave = obj.shape_key_add(name=nome, from_mix=False)
    chave.data.foreach_set("co", np.ascontiguousarray(coords, dtype=np.float32).ravel())
    chave.value = 0.0
    return chave


def apply_plan(obj, points, points3d, catalog) -> dict:
    """Cria (ou recria) as shape keys do plano na cabeça. Devolve um resumo.

    `points` são os `PlanPoint` casados; `points3d` vem de `geometry.load_points3d()` (mais os
    pontos livres de `scene.locate_free_points`), por `plan.key3d`.
    Ponto sem `unit` (tratamento desconhecido) ou com `amount` 0 não tem efeito.
    """
    malha = obj.data
    if malha.shape_keys is not None:
        # Volta para a Basis antes de recriar as chaves.
        basis = malha.shape_keys.reference_key
        n = len(malha.vertices)
        co = np.empty(n * 3, dtype=np.float32)
        basis.data.foreach_get("co", co)
        obj.shape_key_clear()
        malha.vertices.foreach_set("co", co)
        malha.update()

    n = len(malha.vertices)
    co = _ler(malha.vertices, "co", n)
    normais = _normais_suaves(malha, _ler(malha.vertex_normals, "vector", n))

    obj.shape_key_add(name="Basis", from_mix=False)

    volume, pontos_volume = _volume(co, points, points3d, catalog)
    _gravar(obj, "volume", co + normais * volume[:, None])

    atenuacao, pontos_toxina = _atenuacao(co, points, points3d)
    resta = (1.0 - atenuacao)[:, None]
    for nome in NOMES_EXPRESSOES:
        desl = _expressao(obj, co, nome)
        _gravar(obj, nome, co + desl)
        _gravar(obj, nome + "_depois", co + desl * resta)

    return {
        "volume_max": float(volume.max()) if n else 0.0,
        "toxin_points": pontos_toxina,
        "volume_points": pontos_volume,
    }


def vertex_displacement(obj, key_name: str) -> np.ndarray:
    """Deslocamento (n, 3), em cm, de cada vértice da chave em relação a `Basis`."""
    blocos = obj.data.shape_keys.key_blocks
    n = len(obj.data.vertices)
    return _ler(blocos[key_name].data, "co", n) - _ler(blocos["Basis"].data, "co", n)
