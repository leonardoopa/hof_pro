"""Servidor HTTP local da página (só biblioteca padrão), servindo a raiz do repositório.

Uso: python3 scripts/serve.py [porta]   (padrão 8765)

Diferenças para `python3 -m http.server`:
- aceita `Range: bytes=` e responde 206 com Content-Range e Accept-Ranges,
  que o Safari exige para tocar MP4 e que deixa o currentTime dos vídeos confiável;
- manda `Cache-Control: no-cache`, para o navegador revalidar PNG e MP4 depois de um make build;
- escuta só em 127.0.0.1.
"""

import os
import re
import sys
from functools import partial
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
FAIXA = re.compile(r"bytes=(\d*)-(\d*)")


class _Trecho:
    """Arquivo aberto que só deixa ler `restante` bytes a partir da posição atual."""

    def __init__(self, arquivo, restante: int):
        self.arquivo = arquivo
        self.restante = restante

    def read(self, n: int = -1) -> bytes:
        if self.restante <= 0:
            return b""
        n = self.restante if n is None or n < 0 else min(n, self.restante)
        dados = self.arquivo.read(n)
        self.restante -= len(dados)
        return dados

    def close(self) -> None:
        self.arquivo.close()


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Accept-Ranges", "bytes")
        super().end_headers()

    def send_head(self):
        faixa = self.headers.get("Range")
        caminho = self.translate_path(self.path)  # já ignora ?v=...
        if not faixa or os.path.isdir(caminho):
            return super().send_head()
        casou = FAIXA.fullmatch(faixa.strip())
        if not casou:
            return super().send_head()  # faixa múltipla ou outra unidade: arquivo inteiro
        try:
            arquivo = open(caminho, "rb")
        except OSError:
            self.send_error(HTTPStatus.NOT_FOUND, "Arquivo não encontrado")
            return None
        info = os.fstat(arquivo.fileno())
        tamanho = info.st_size
        inicio_txt, fim_txt = casou.groups()
        if inicio_txt == "":
            sufixo = int(fim_txt or 0)
            inicio, fim = max(0, tamanho - sufixo), tamanho - 1
            invalida = sufixo == 0
        else:
            inicio = int(inicio_txt)
            fim = min(int(fim_txt) if fim_txt else tamanho - 1, tamanho - 1)
            invalida = False
        if invalida or inicio >= tamanho or inicio > fim:
            arquivo.close()
            self.send_response(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
            self.send_header("Content-Range", f"bytes */{tamanho}")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return None
        self.send_response(HTTPStatus.PARTIAL_CONTENT)
        self.send_header("Content-Type", self.guess_type(caminho))
        self.send_header("Content-Range", f"bytes {inicio}-{fim}/{tamanho}")
        self.send_header("Content-Length", str(fim - inicio + 1))
        self.send_header("Last-Modified", self.date_time_string(info.st_mtime))
        self.end_headers()
        arquivo.seek(inicio)
        return _Trecho(arquivo, fim - inicio + 1)

    def copyfile(self, origem, destino) -> None:
        # O navegador cancela pedidos de vídeo no meio o tempo todo; não é erro.
        try:
            super().copyfile(origem, destino)
        except (BrokenPipeError, ConnectionResetError):
            pass


def main() -> None:
    porta = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    servidor = ThreadingHTTPServer(("127.0.0.1", porta), partial(Handler, directory=str(RAIZ)))
    print(f"Servindo {RAIZ} em http://127.0.0.1:{porta}/viewer/  (Ctrl+C para parar)", flush=True)
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        servidor.server_close()


if __name__ == "__main__":
    main()
