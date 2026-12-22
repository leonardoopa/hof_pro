#!/usr/bin/env python3
"""Teste da ponte com o Blender: fala direto com o socket do addon MCP for Blender.

Roda fora do Blender, só com a biblioteca padrão. Passos:
  1. envia {"type": "ping"} e espera status "success";
  2. envia {"type": "execute_code", ...} com um trecho que põe <repo>/src no sys.path,
     importa hof3d com importlib.reload e chama build_scene com o plano;
  3. imprime o resultado como JSON e sai com código 0 se vier `points == 75`
     (o número de pontos de plans/reference-demo.json);
  4. com `--render <pasta>`, chama também render_all(<pasta>, <plano>) pelo mesmo socket e
     confere o manifest, as 12 imagens e os 2 vídeos gravados.

Protocolo do addon: um objeto JSON por envio (sem delimitador) e a resposta é lida
até o que chegou formar um JSON válido.

Uso: python3 scripts/bridge_smoke.py --port 9876 --plan plans/reference-demo.json [--render out/ponte-check]
"""
from __future__ import annotations

import argparse
import json
import socket
import sys
import time
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
PONTOS_ESPERADOS = 75
TIMEOUT_PADRAO = 120.0
# render_all com os vídeos leva alguns minutos numa máquina comum.
TIMEOUT_RENDER = 900.0
IMAGENS_ESPERADAS = 12
VIDEOS_ESPERADOS = 2

# Trecho executado dentro do Blender. É o mesmo que o comando /montar-cena manda pelo
# execute_blender_code. `__SRC__` e `__PLANO__` são trocados por strings JSON (literais Python válidos).
CODIGO = """\
import importlib, json, sys
_src = __SRC__
if _src not in sys.path:
    sys.path.insert(0, _src)
# Tira o pacote e os submódulos do cache: o __init__ importa os submódulos sob demanda e o objeto
# antigo do pacote guardaria o `scene` velho; sem isso, mudanças em scene.py etc. não pegam.
for _nome in [n for n in sys.modules if n == "hof3d" or n.startswith("hof3d.")]:
    del sys.modules[_nome]
import hof3d
importlib.reload(hof3d)
_resultado = hof3d.build_scene(__PLANO__)
print(json.dumps(_resultado, ensure_ascii=False, default=str))
"""


# Trecho do render, mandado depois do CODIGO (o hof3d já está recarregado no Blender).
CODIGO_RENDER = """\
import json, hof3d
print(json.dumps({"manifest": str(hof3d.render_all(__PASTA__, __PLANO__))}))
"""


def montar_codigo_render(pasta: Path, plano: Path) -> str:
    return CODIGO_RENDER.replace("__PASTA__", json.dumps(str(pasta))).replace("__PLANO__", json.dumps(str(plano)))


def conferir_render(caminho: Path) -> list[str]:
    """Problemas encontrados no manifest e nos arquivos que ele lista (lista vazia se tudo certo)."""
    if not caminho.is_file():
        return [f"manifest {caminho} não existe"]
    m = json.loads(caminho.read_text(encoding="utf-8"))
    erros = []
    imagens = [i for i in m.get("images", []) if str(i.get("file", "")).endswith(".png")]
    videos = [v for v in m.get("videos", []) if str(v.get("file", "")).endswith(".mp4")]
    if len(imagens) != IMAGENS_ESPERADAS:
        erros.append(f"esperava {IMAGENS_ESPERADAS} PNG no manifest e vieram {len(imagens)}")
    if len(videos) != VIDEOS_ESPERADOS:
        erros.append(f"esperava {VIDEOS_ESPERADOS} MP4 no manifest e vieram {len(videos)}")
    for item in imagens + videos:
        arquivo = caminho.parent / item["file"]
        if not arquivo.is_file() or arquivo.stat().st_size == 0:
            erros.append(f"{arquivo} não existe ou está vazio")
    return erros


def extrair_json(resposta: dict) -> dict:
    """Última linha não vazia da saída do execute_code, lida como JSON."""
    saida = (resposta.get("result") or {}).get("result", "")
    linhas = [linha for linha in saida.splitlines() if linha.strip()]
    try:
        return json.loads(linhas[-1])
    except (IndexError, json.JSONDecodeError) as erro:
        raise ValueError(f"a saída do Blender não é JSON:\n{saida}") from erro


def montar_codigo(plano: Path) -> str:
    return (
        CODIGO.replace("__SRC__", json.dumps(str(RAIZ / "src")))
        .replace("__PLANO__", json.dumps(str(plano)))
    )


def enviar(sock: socket.socket, comando: dict, limite: float) -> dict:
    """Envia um comando JSON e lê a resposta até ela formar um JSON válido."""
    sock.sendall(json.dumps(comando).encode("utf-8"))
    fim = time.monotonic() + limite
    buffer = b""
    while True:
        restante = fim - time.monotonic()
        if restante <= 0:
            raise TimeoutError(f"sem resposta completa do Blender em {limite:.0f} s")
        sock.settimeout(restante)
        try:
            pedaco = sock.recv(65536)
        except socket.timeout as erro:
            raise TimeoutError(f"sem resposta completa do Blender em {limite:.0f} s") from erro
        if not pedaco:
            raise ConnectionError("o Blender fechou a conexão antes de terminar a resposta")
        buffer += pedaco
        try:
            return json.loads(buffer.decode("utf-8"))
        except (json.JSONDecodeError, UnicodeDecodeError):
            continue  # resposta ainda incompleta


def principal() -> int:
    p = argparse.ArgumentParser(description="Testa a ponte Claude/socket -> Blender montando um plano.")
    p.add_argument("--host", default="localhost")
    p.add_argument("--port", type=int, default=9876)
    p.add_argument("--plan", default="plans/reference-demo.json", help="plano a montar (relativo à raiz do repositório)")
    p.add_argument("--timeout", type=float, default=TIMEOUT_PADRAO, help="limite de espera por resposta, em segundos")
    p.add_argument("--render", metavar="PASTA", help="também chama render_all nesta pasta (relativa à raiz) e confere os arquivos")
    args = p.parse_args()

    plano = Path(args.plan)
    if not plano.is_absolute():
        plano = RAIZ / plano
    if not plano.is_file():
        print(f"Erro: o plano {plano} não existe.", file=sys.stderr)
        return 2

    try:
        sock = socket.create_connection((args.host, args.port), timeout=10)
    except OSError as erro:
        print(
            f"Erro: não consegui conectar em {args.host}:{args.port} ({erro}). "
            "Abra o Blender com o addon MCP for Blender ligado.",
            file=sys.stderr,
        )
        return 2

    with sock:
        pong = enviar(sock, {"type": "ping"}, args.timeout)
        if pong.get("status") != "success":
            print(f"Erro: o ping falhou: {json.dumps(pong, ensure_ascii=False)}", file=sys.stderr)
            return 1
        print("ping: ok")

        resposta = enviar(
            sock,
            {"type": "execute_code", "params": {"code": montar_codigo(plano)}},
            args.timeout,
        )
        if resposta.get("status") != "success":
            print(f"Erro: o Blender recusou o código: {json.dumps(resposta, ensure_ascii=False)}", file=sys.stderr)
            return 1
        try:
            resultado = extrair_json(resposta)
        except ValueError as erro:
            print(f"Erro: {erro}", file=sys.stderr)
            return 1

        print(json.dumps(resultado, ensure_ascii=False, indent=2))
        pontos = resultado.get("points")
        print(f"points: {pontos}")
        if pontos != PONTOS_ESPERADOS:
            print(f"Erro: esperava {PONTOS_ESPERADOS} pontos e vieram {pontos}.", file=sys.stderr)
            return 1

        if not args.render:
            return 0
        pasta = Path(args.render)
        if not pasta.is_absolute():
            pasta = RAIZ / pasta
        print(f"render_all em {pasta} (pode levar alguns minutos)...")
        inicio = time.monotonic()
        resposta = enviar(
            sock,
            {"type": "execute_code", "params": {"code": montar_codigo_render(pasta, plano)}},
            max(args.timeout, TIMEOUT_RENDER),
        )

    if resposta.get("status") != "success":
        print(f"Erro: o render falhou: {json.dumps(resposta, ensure_ascii=False)}", file=sys.stderr)
        return 1
    try:
        caminho = Path(extrair_json(resposta)["manifest"])
    except (ValueError, KeyError) as erro:
        print(f"Erro: {erro}", file=sys.stderr)
        return 1
    erros = conferir_render(caminho)
    if erros:
        for e in erros:
            print(f"Erro: {e}", file=sys.stderr)
        return 1
    print(f"render: ok em {time.monotonic() - inicio:.0f} s ({caminho}, "
          f"{IMAGENS_ESPERADAS} PNG e {VIDEOS_ESPERADOS} MP4)")
    return 0


if __name__ == "__main__":
    sys.exit(principal())
