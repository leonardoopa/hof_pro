"""Leitura do plano (PlanOut do HOF PRO) e casamento dos pontos com o template (módulo puro, sem bpy)."""
from __future__ import annotations

import json
import math
from dataclasses import dataclass
from pathlib import Path

from .catalog import Catalog


@dataclass(frozen=True)
class PlanPoint:
    """Ponto do plano já casado com o template. `index` é a posição dele no plano.

    `free` marca o ponto livre: `point_key` vazio e posição só pelas coordenadas `x`, `y`.
    """

    region: str
    side: str
    point_key: str
    treatment: str
    amount: float
    unit: str
    x: float
    y: float
    index: int
    # Ponto livre: o profissional clicou na foto sem escolher um ponto nomeado (point_key vazio).
    free: bool = False


def parse_amount(valor) -> float:
    """Lê a quantidade: número, "0.3" ou "0,3". Vazio, inválido ou não finito vale 0.0."""
    if isinstance(valor, bool) or valor is None:
        return 0.0
    if isinstance(valor, (int, float)):
        numero = float(valor)
    else:
        try:
            numero = float(str(valor).strip().replace(",", "."))
        except ValueError:
            return 0.0
    return numero if math.isfinite(numero) else 0.0


def load_plan(path: Path) -> dict:
    """Lê o JSON do PlanOut. Em `points[i]["amount"]` a quantidade vira sempre float."""
    plano = json.loads(Path(path).read_text(encoding="utf-8"))
    pontos = plano.get("points") or []
    plano["points"] = [{**p, "amount": parse_amount(p.get("amount"))} for p in pontos]
    return plano


def assign_sides(points: list[dict], bilateral: frozenset[str]) -> list[dict]:
    """Define o lado (D/E/C) de cada ponto pela linha média do rosto.

    Porte fiel do `assignSides` do regions.js: o centro é a média de `x` dos pontos de
    `testa` e `mento` (0,5 se não houver nenhum). Região não bilateral é "C"; nas
    bilaterais, `x` menor que o centro é "D" (direito do paciente, à esquerda da imagem
    frontal) e o resto é "E". Devolve cópias, sem alterar a entrada.
    """
    meio = [float(p["x"]) for p in points if p.get("region") in ("testa", "mento")]
    cx = sum(meio) / len(meio) if meio else 0.5
    saida = []
    for p in points:
        if p.get("region") not in bilateral:
            lado = "C"
        else:
            lado = "D" if float(p["x"]) < cx else "E"
        saida.append({**p, "side": lado})
    return saida


def key3d(p: PlanPoint) -> tuple[str, str, str]:
    """Chave do ponto na cena: (região, lado, point_key); o livre usa `#livre<index>`."""
    if p.free:
        return (p.region, p.side, f"#livre{p.index}")
    return (p.region, p.side, p.point_key)


def _aviso(code: str, message: str, region: str, point_key: str) -> dict:
    return {"code": code, "message": message, "region": region, "point_key": point_key}


def match_points(
    plan: dict, template: list[dict], catalog: Catalog
) -> tuple[list[PlanPoint], list[dict]]:
    """Casa os pontos do plano com o template por (região, lado, point_key).

    Devolve (pontos casados, avisos no formato do manifest):
    - `point_key` vazio e plano sem foto (`photo_id` nulo ou ausente, rosto de referência):
      ponto livre, casado sem aviso com `free=True`; com foto de paciente: aviso
      `ponto_livre_em_foto` e o ponto é descartado;
    - chave fora do template: aviso `ponto_sem_casamento` e o ponto é descartado;
    - tratamento fora do catálogo (vale também para ponto livre): aviso
      `tratamento_desconhecido`; o ponto é casado com o tratamento original e `unit = ""`
      (sem efeito, marcador cinza);
    - pontos repetidos no mesmo lugar geram um PlanPoint cada.
    """
    chaves = {(t["region"], t["side"], t["point_key"]) for t in template}
    casados: list[PlanPoint] = []
    avisos: list[dict] = []
    sem_foto = plan.get("photo_id") is None
    pontos = assign_sides(plan.get("points") or [], catalog.bilateral)
    for indice, p in enumerate(pontos):
        regiao = p.get("region", "")
        lado = p["side"]
        chave = p.get("point_key") or ""
        livre = not chave
        if livre and not sem_foto:
            avisos.append(_aviso(
                "ponto_livre_em_foto",
                "Ponto livre em foto de paciente: só o rosto de referência é suportado.",
                regiao, "",
            ))
            continue
        if not livre and (regiao, lado, chave) not in chaves:
            avisos.append(_aviso(
                "ponto_sem_casamento",
                f"Ponto {regiao}.{chave} ({lado}) não existe no template.",
                regiao, chave,
            ))
            continue
        tratamento = p.get("treatment", "")
        info = catalog.treatment(tratamento)
        if info is None:
            avisos.append(_aviso(
                "tratamento_desconhecido",
                f"Tratamento \"{tratamento}\" do ponto {regiao}.{chave} não existe no catálogo; "
                "o ponto aparece sem efeito.",
                regiao, chave,
            ))
        casados.append(PlanPoint(
            region=regiao,
            side=lado,
            point_key=chave,
            treatment=tratamento,
            amount=parse_amount(p.get("amount")),
            unit=info["unit"] if info else "",
            x=float(p["x"]),
            y=float(p["y"]),
            index=indice,
            free=livre,
        ))
    return casados, avisos
