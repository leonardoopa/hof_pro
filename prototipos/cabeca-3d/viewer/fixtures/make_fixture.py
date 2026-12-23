"""Gera a fixture da página local: PNGs cinza 768x1024 e um manifest.json.

Só biblioteca padrão (zlib, struct). Rode a partir de qualquer pasta:

    python3 viewer/fixtures/make_fixture.py

As imagens são uma silhueta oval em tons de cinza, só para a página ter
o que mostrar. Os vídeos do manifest apontam para arquivos que não existem,
de propósito: a página tem que mostrar "Vídeo indisponível".

Também monta demo-video/ (mesmo manifest, vídeos de verdade). Os MP4 dessa
pasta saem do Blender: viewer/fixtures/make_video_fixture.py.
"""

import json
import math
import struct
import zlib
from pathlib import Path

LARGURA, ALTURA = 768, 1024
DESTINO = Path(__file__).resolve().parent / "demo"

VISTAS = ["frente", "34d", "perfil_d"]
EXPRESSOES = ["franzir", "surpresa", "sorriso"]
DISCLAIMER = "Ilustração gerada a partir do plano. Não é previsão de resultado."


def _chunk(tipo: bytes, dados: bytes) -> bytes:
    corpo = tipo + dados
    return struct.pack(">I", len(dados)) + corpo + struct.pack(">I", zlib.crc32(corpo) & 0xFFFFFFFF)


def png_cinza(largura: int, altura: int, pixel) -> bytes:
    """PNG em escala de cinza de 8 bits; `pixel(x, y)` devolve 0 a 255."""
    linhas = bytearray()
    for y in range(altura):
        linhas.append(0)  # filtro "none"
        linhas.extend(pixel(x, y) for x in range(largura))
    cabecalho = struct.pack(">IIBBBBB", largura, altura, 8, 0, 0, 0, 0)
    return (
        b"\x89PNG\r\n\x1a\n"
        + _chunk(b"IHDR", cabecalho)
        + _chunk(b"IDAT", zlib.compress(bytes(linhas), 9))
        + _chunk(b"IEND", b"")
    )


def silhueta(cx: float, cy: float, rx: float, ry: float, fundo: int):
    """Oval com sombreado simples, centrado em (cx, cy) normalizados."""

    def pixel(x: int, y: int) -> int:
        dx = (x / LARGURA - cx) / rx
        dy = (y / ALTURA - cy) / ry
        d = dx * dx + dy * dy
        if d > 1:
            return fundo
        # luz vinda de cima à esquerda
        luz = 0.55 + 0.45 * math.sqrt(1 - d) - 0.12 * dx - 0.08 * dy
        return max(60, min(225, int(70 + 140 * luz)))

    return pixel


# Formato da cabeça em cada vista: (cx, cy, rx, ry)
FORMAS = {
    "frente": (0.5, 0.46, 0.30, 0.34),
    "34d": (0.48, 0.46, 0.27, 0.34),
    "perfil_d": (0.47, 0.46, 0.24, 0.34),
}


def pontos() -> list[dict]:
    """8 pontos; o sulco E fica atrás da cabeça no perfil direito; o mento tem quantidade 0;
    um ponto livre (clicado na foto, `point_key` vazio) na glabela."""

    def ponto(pid, region, region_label, side, key, label, trat, trat_label, amount, unit, color, telas):
        return {
            "id": pid,
            "region": region,
            "region_label": region_label,
            "side": side,
            "point_key": key,
            "label": label,
            "treatment": trat,
            "treatment_label": trat_label,
            "amount": amount,
            "unit": unit,
            "color": color,
            "position": [0.0, -8.0, 0.0],
            "screen": telas,
        }

    def telas(frente, tres_quartos, perfil, visivel_perfil=True):
        out = {}
        for fase in ("antes", "depois"):
            out[f"{fase}_frente.png"] = {"x": frente[0], "y": frente[1], "visible": True}
            out[f"{fase}_34d.png"] = {"x": tres_quartos[0], "y": tres_quartos[1], "visible": True}
            out[f"{fase}_perfil_d.png"] = {"x": perfil[0], "y": perfil[1], "visible": visivel_perfil}
        return out

    botox, ah, bio = "#8b74a6", "#c27b8e", "#5f8f86"
    return [
        ponto("testa.C.frontal.0", "testa", "Testa", "C", "frontal", "Frontal",
              "botox", "Botox", 10.0, "U", botox, telas((0.5, 0.22), (0.44, 0.22), (0.3, 0.24))),
        ponto("glabela.C.procero.0", "glabela", "Glabela", "C", "procero", "Prócero",
              "botox", "Botox", 4.0, "U", botox, telas((0.5, 0.34), (0.42, 0.34), (0.25, 0.35))),
        ponto("glabela.C..7", "glabela", "Glabela", "C", "", "Ponto livre · Glabela",
              "botox", "Botox", 2.0, "U", botox, telas((0.46, 0.31), (0.39, 0.31), (0.24, 0.32))),
        ponto("malar.D.zigoma.0", "malar", "Malar", "D", "zigoma", "Zigoma",
              "bioestimulador", "Bioestimulador", 1.5, "ml", bio, telas((0.33, 0.47), (0.36, 0.46), (0.42, 0.46))),
        ponto("sulco.D.nasogeniano.0", "sulco", "Sulco nasogeniano", "D", "nasogeniano", "Sulco nasogeniano",
              "acido_hialuronico", "Ácido hialurônico", 1.0, "ml", ah, telas((0.41, 0.58), (0.38, 0.58), (0.3, 0.58))),
        ponto("sulco.E.nasogeniano.0", "sulco", "Sulco nasogeniano", "E", "nasogeniano", "Sulco nasogeniano",
              "acido_hialuronico", "Ácido hialurônico", 1.0, "ml", ah,
              telas((0.59, 0.58), (0.56, 0.58), (0.36, 0.58), visivel_perfil=False)),
        ponto("labios.C.labio_superior.0", "labios", "Lábios", "C", "labio_superior", "Lábio superior",
              "acido_hialuronico", "Ácido hialurônico", 0.5, "ml", ah, telas((0.5, 0.65), (0.43, 0.65), (0.22, 0.65))),
        ponto("mento.C.pogonio.0", "mento", "Mento", "C", "pogonio", "Pogônio",
              "acido_hialuronico", "Ácido hialurônico", 0.0, "ml", ah, telas((0.5, 0.76), (0.44, 0.76), (0.27, 0.76))),
    ]


def manifest() -> dict:
    imagens = []
    for fase in ("antes", "depois"):
        for vista in VISTAS:
            imagens.append({"file": f"{fase}_{vista}.png", "phase": fase, "kind": "neutro",
                            "view": vista, "width": LARGURA, "height": ALTURA})
        for expr in EXPRESSOES:
            imagens.append({"file": f"{fase}_{expr}.png", "phase": fase, "kind": "expressao",
                            "expression": expr, "view": "frente", "width": LARGURA, "height": ALTURA})
    return {
        "version": 1,
        "plan": {"source": "viewer/fixtures/demo", "id": 1, "title": "Demonstração"},
        "generated_at": "2026-12-22T18:00:00Z",
        "tools": {"blender": "fixture", "hof3d": "0.1.0"},
        "disclaimer": DISCLAIMER,
        "views": VISTAS,
        "expressions": EXPRESSOES,
        "images": imagens,
        "videos": [
            {"file": "antes.mp4", "phase": "antes", "fps": 24, "frames": 174, "width": 720, "height": 960},
            {"file": "depois.mp4", "phase": "depois", "fps": 24, "frames": 174, "width": 720, "height": 960},
        ],
        "points": pontos(),
        "warnings": [
            {"code": "ponto_sem_casamento", "message": "Ponto nariz.xyz (C) não existe no template.",
             "region": "nariz", "point_key": "xyz"},
        ],
        "blend": "cena.blend",
    }


def gravar(destino: Path, dados: dict) -> None:
    destino.mkdir(parents=True, exist_ok=True)
    for img in dados["images"]:
        forma = FORMAS[img["view"]]
        fundo = 236 if img["phase"] == "antes" else 230
        (destino / img["file"]).write_bytes(png_cinza(LARGURA, ALTURA, silhueta(*forma, fundo)))
    texto = json.dumps(dados, ensure_ascii=False, indent=2) + "\n"
    (destino / "manifest.json").write_text(texto, encoding="utf-8")
    print(f"fixture gerada em {destino} ({len(dados['images'])} imagens)")


def manifest_com_video() -> dict:
    """Mesma fixture, com vídeos reais de 64x64 e 72 quadros (make_video_fixture.py, no Blender)."""
    dados = manifest()
    dados["plan"]["source"] = "viewer/fixtures/demo-video"
    for v in dados["videos"]:
        v.update({"frames": 72, "width": 64, "height": 64})
    return dados


def main() -> None:
    gravar(DESTINO, manifest())
    gravar(DESTINO.parent / "demo-video", manifest_com_video())


if __name__ == "__main__":
    main()
