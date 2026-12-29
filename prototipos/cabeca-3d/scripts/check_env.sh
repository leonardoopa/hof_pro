#!/usr/bin/env bash
# Confere as ferramentas do projeto: Blender 5.3, uv, node 22+, agent-browser e o addon MCP.
# Mostra tudo o que está faltando (não para no primeiro erro) e sai com código 1 se faltar algo.

BLENDER="${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}"
# Pasta de addons do usuário para o Blender 5.3 no macOS. Pode ser trocada por BLENDER_ADDONS_DIR.
ADDONS_DIR="${BLENDER_ADDONS_DIR:-$HOME/Library/Application Support/Blender/5.3/scripts/addons}"
ADDON_ARQUIVO="blender_mcp.py"

faltando=0

ok() { printf '  ok      %s\n' "$1"; }
falta() {
  printf '  FALTA   %s\n' "$1"
  printf '          %s\n' "$2"
  faltando=1
}

echo "Conferindo o ambiente do HOF PRO 3D"

# Blender 5.3
if [ -x "$BLENDER" ]; then
  versao_blender="$("$BLENDER" --version 2>/dev/null | head -n 1)"
  case "$versao_blender" in
    *" 5.3"*) ok "Blender: $versao_blender" ;;
    *) falta "Blender 5.3 (encontrei: ${versao_blender:-versão desconhecida})" "Instale com: brew install --cask blender" ;;
  esac
else
  falta "Blender em $BLENDER" "Instale com: brew install --cask blender (ou defina BLENDER=/caminho/do/Blender)"
fi

# uv
if command -v uv >/dev/null 2>&1; then
  ok "uv: $(uv --version)"
else
  falta "uv" "Instale com: brew install uv"
fi

# node 22 ou maior
if command -v node >/dev/null 2>&1; then
  versao_node="$(node --version)"
  principal="${versao_node#v}"
  principal="${principal%%.*}"
  if [ "$principal" -ge 22 ] 2>/dev/null; then
    ok "node: $versao_node"
  else
    falta "node 22 ou maior (encontrei: $versao_node)" "Atualize com: brew upgrade node"
  fi
else
  falta "node" "Instale com: brew install node"
fi

# agent-browser
if command -v agent-browser >/dev/null 2>&1; then
  ok "agent-browser: $(command -v agent-browser)"
else
  falta "agent-browser" "Instale com: npm install -g agent-browser && agent-browser install"
fi

# Addon MCP for Blender (módulo blender_mcp)
if [ -f "$ADDONS_DIR/$ADDON_ARQUIVO" ]; then
  ok "addon MCP for Blender: $ADDONS_DIR/$ADDON_ARQUIVO"
else
  falta "addon MCP for Blender em $ADDONS_DIR/$ADDON_ARQUIVO" "Instale com: uvx mcp-for-blender==2.7.0 install-addon --addons-dir \"$ADDONS_DIR\""
fi

if [ "$faltando" -ne 0 ]; then
  echo
  echo "Ambiente incompleto: instale o que está marcado como FALTA e rode 'make env' de novo."
  exit 1
fi

echo
echo "Ambiente pronto."
