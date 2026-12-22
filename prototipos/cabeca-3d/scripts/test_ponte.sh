#!/usr/bin/env bash
# Testa a ponte Claude/socket -> Blender: abre o Blender com janela (o servidor do addon MCP
# for Blender sobe sozinho), espera a porta 9876 e roda scripts/bridge_smoke.py, que monta o
# plano e chama render_all em out/ponte-check (12 PNG, 2 MP4 e o manifest).
# Fecha só o Blender que ele mesmo abriu (pelo PID). Uso: make test-ponte
#
# O Blender sobe SEM --factory-startup de propósito: o factory-startup desliga o addon.
# Para o servidor subir, o addon precisa estar ligado nas preferências (ver COMO_USAR.md).

BLENDER="${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}"
PORTA=9876
ESPERA_MAX=60
RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LOG="${TMPDIR:-/tmp}/hof3d_blender_ponte.log"
PID=""

falha() {
  echo "Erro: $1" >&2
  exit 1
}

# Retorna 0 se algo já escuta na porta (localhost), 1 se está livre.
porta_ocupada() {
  python3 - "$PORTA" <<'PY'
import socket, sys
try:
    socket.create_connection(("localhost", int(sys.argv[1])), timeout=0.5).close()
except OSError:
    sys.exit(1)
PY
}

# Fecha o Blender aberto por este script: pede com TERM e só força depois de 5 s.
fechar_blender() {
  [ -n "$PID" ] || return 0
  if kill -0 "$PID" 2>/dev/null; then
    kill "$PID" 2>/dev/null
    for _ in 1 2 3 4 5 6 7 8 9 10; do
      kill -0 "$PID" 2>/dev/null || break
      sleep 0.5
    done
    kill -0 "$PID" 2>/dev/null && kill -9 "$PID" 2>/dev/null
    wait "$PID" 2>/dev/null
    echo "Blender (PID $PID) fechado."
  fi
  PID=""
}
trap fechar_blender EXIT
trap 'exit 130' INT TERM

[ -x "$BLENDER" ] || falha "Blender não encontrado em $BLENDER (defina BLENDER=/caminho/do/Blender)."
command -v python3 >/dev/null 2>&1 || falha "python3 não encontrado."

if porta_ocupada; then
  falha "a porta $PORTA já está em uso (um Blender com o servidor MCP já aberto?). Feche-o e rode de novo; este teste não fecha processos que não abriu."
fi

echo "Abrindo o Blender com janela (log em $LOG)..."
"$BLENDER" --no-window-focus >"$LOG" 2>&1 &
PID=$!

echo "Esperando a porta $PORTA (até ${ESPERA_MAX} s)..."
pronto=0
for _ in $(seq 1 $((ESPERA_MAX * 2))); do
  if ! kill -0 "$PID" 2>/dev/null; then
    tail -n 15 "$LOG" >&2
    falha "o Blender fechou sozinho antes de abrir a porta $PORTA."
  fi
  if porta_ocupada; then
    pronto=1
    break
  fi
  sleep 0.5
done

if [ "$pronto" -ne 1 ]; then
  tail -n 15 "$LOG" >&2
  falha "a porta $PORTA não abriu em ${ESPERA_MAX} s. Confira se o addon MCP for Blender está ligado nas preferências (Edit > Preferences > Add-ons) e se a partida automática do servidor está ativa. Veja COMO_USAR.md."
fi

cd "$RAIZ" || falha "não consegui entrar em $RAIZ."
python3 scripts/bridge_smoke.py --port "$PORTA" --plan plans/reference-demo.json --render out/ponte-check
status=$?

fechar_blender
exit "$status"
