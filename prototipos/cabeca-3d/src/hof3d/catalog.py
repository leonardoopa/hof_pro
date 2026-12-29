"""Catálogo de regiões e tratamentos do HOF PRO (módulo puro, sem bpy).

Lê `templates/catalog.json`, gerado por `scripts/export_catalog.mjs` a partir do
`regions.js` do HOF PRO. Serve para saber quais regiões têm lado direito e esquerdo,
qual a unidade de cada tratamento e o nome anatômico de cada ponto.
"""
from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path

# src/hof3d/catalog.py -> raiz do repositório
CATALOG_PADRAO = Path(__file__).resolve().parents[2] / "templates" / "catalog.json"


@dataclass
class Catalog:
    """Regiões, tratamentos e ganhos de volume lidos do catalog.json."""

    regions: list[dict]
    treatments: list[dict]
    gains: dict[str, float] = field(default_factory=dict)
    # Conjunto das regiões bilaterais e índices por chave, montados em __post_init__.
    bilateral: frozenset[str] = field(init=False, repr=False)
    _regions_by_key: dict[str, dict] = field(init=False, repr=False)
    _treatments_by_key: dict[str, dict] = field(init=False, repr=False)

    def __post_init__(self) -> None:
        self._regions_by_key = {r["key"]: r for r in self.regions}
        self._treatments_by_key = {t["key"]: t for t in self.treatments}
        self.bilateral = frozenset(r["key"] for r in self.regions if r.get("bilateral"))

    def region(self, key: str) -> dict | None:
        """Região pela chave, ou None se não existir."""
        return self._regions_by_key.get(key)

    def treatment(self, key: str) -> dict | None:
        """Tratamento pela chave, ou None se não existir."""
        return self._treatments_by_key.get(key)

    def point_label(self, region: str, point_key: str) -> str:
        """Nome anatômico do ponto; "" se a região, a chave ou o nome não existirem."""
        reg = self.region(region)
        if not reg or not point_key:
            return ""
        return reg.get("points", {}).get(point_key, "")

    def volume_gain(self, treatment: str) -> float:
        """Ganho de volume do produto (preenchimento = 1). Toxina e desconhecido valem 0."""
        return float(self.gains.get(treatment, 0.0))


def load_catalog(path: Path | None = None) -> Catalog:
    """Lê o catálogo. Sem argumento, usa `templates/catalog.json` do repositório."""
    arquivo = Path(path) if path is not None else CATALOG_PADRAO
    dados = json.loads(arquivo.read_text(encoding="utf-8"))
    return Catalog(
        regions=list(dados["regions"]),
        treatments=list(dados["treatments"]),
        gains={k: float(v) for k, v in dados.get("volume_gain", {}).items()},
    )
