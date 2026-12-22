#!/usr/bin/env bash
# Teste de ponta a ponta da página local com agent-browser.
#
# Uso: bash viewer/tests/e2e.sh [plano]   (padrão: fixtures/demo)
#
# Sobe python3 -m http.server 8765 na raiz do repositório, abre a página,
# roda as checagens e sai com código diferente de zero na primeira falha.
# Capturas de tela: /tmp/hof3d_viewer_1280.png e /tmp/hof3d_viewer_390.png.
set -euo pipefail

PLANO="${1:-fixtures/demo}"
PORTA=8765
BASE="http://127.0.0.1:${PORTA}/viewer/"
RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SESSAO="hof3d-e2e-$$"
AVISO="Ilustração gerada a partir do plano. Não é previsão de resultado."
SERVIDOR_PID=""

falha() {
  echo "FALHOU: $*" >&2
  exit 1
}

command -v agent-browser >/dev/null || falha "agent-browser não encontrado (npm install -g agent-browser)."
command -v python3 >/dev/null || falha "python3 não encontrado."
command -v curl >/dev/null || falha "curl não encontrado."

if curl -s -o /dev/null "http://127.0.0.1:${PORTA}/"; then
  falha "a porta ${PORTA} já está em uso (make viewer aberto?). Feche o servidor e rode de novo."
fi

encerrar() {
  agent-browser --session "$SESSAO" close >/dev/null 2>&1 || true
  if [ -n "$SERVIDOR_PID" ]; then
    kill "$SERVIDOR_PID" 2>/dev/null || true
    wait "$SERVIDOR_PID" 2>/dev/null || true
  fi
}
trap encerrar EXIT

(cd "$RAIZ" && exec python3 -m http.server "$PORTA" --bind 127.0.0.1 >/tmp/hof3d_viewer_server.log 2>&1) &
SERVIDOR_PID=$!

for _ in $(seq 1 50); do
  curl -s -o /dev/null "http://127.0.0.1:${PORTA}/" && break
  kill -0 "$SERVIDOR_PID" 2>/dev/null || falha "o servidor HTTP não subiu (veja /tmp/hof3d_viewer_server.log)."
  sleep 0.1
done
curl -s -o /dev/null "http://127.0.0.1:${PORTA}/" || falha "o servidor HTTP não respondeu em 5 s."
curl -sf -o /dev/null "${BASE}index.html" || falha "viewer/index.html não existe ou não abre em ${BASE}."

ab() { agent-browser --session "$SESSAO" "$@"; }

# checar "<descrição>" "<expressão JS>": a expressão devolve true quando passa,
# ou uma string explicando o que viu. Tenta por até ~5 s (carregamento assíncrono).
checar() {
  local desc="$1" js="$2" saida=""
  for _ in $(seq 1 25); do
    saida="$(ab eval "(async () => { try { return await (async () => { $js })(); } catch (e) { return 'erro JS: ' + e.message } })()" 2>&1 || true)"
    if [ "$saida" = "true" ]; then
      echo "ok   $desc"
      return 0
    fi
    sleep 0.2
  done
  falha "$desc -> $saida"
}

q='(s) => document.querySelectorAll(`[data-testid="${s}"]`)'

echo "== plano: $PLANO"
ab set viewport 1280 900 >/dev/null
ab open "${BASE}?plano=${PLANO}" >/dev/null || falha "não consegui abrir ${BASE}?plano=${PLANO}"

# URL do manifest pela mesma regra da página, para checagens que dependem dos dados.
MANIFEST_JS="const plano = '${PLANO}'; const url = plano.includes('/') ? plano.replace(/\/+$/, '') + '/manifest.json' : '../out/' + plano + '/manifest.json'; const m = await (await fetch(url)).json();"

checar "aviso fixo com o texto exato" \
  "const qs = $q; const a = qs('aviso'); return a.length === 1 && a[0].textContent.trim() === '${AVISO}' || 'aviso: ' + (a[0] ? a[0].textContent.trim() : 'ausente');"

checar "aviso visível no topo" \
  "const r = document.querySelector('[data-testid=aviso]').getBoundingClientRect(); return (r.height > 0 && r.top >= 0 && r.top < 200) || 'aviso em top=' + r.top;"

checar "comparações das 3 vistas" \
  "const qs = $q; const faltam = ['frente','34d','perfil_d'].filter(v => qs('comparar-' + v).length !== 1); return faltam.length === 0 || 'faltam: ' + faltam;"

checar "as 3 expressões" \
  "const qs = $q; const faltam = ['franzir','surpresa','sorriso'].filter(e => qs('expressao-' + e).length !== 1); return faltam.length === 0 || 'faltam: ' + faltam;"

checar "cada comparação mostra antes e depois" \
  "const qs = $q; const ruins = ['frente','34d','perfil_d'].filter(v => qs('comparar-' + v)[0].querySelectorAll('img').length !== 2); return ruins.length === 0 || 'sem 2 imagens: ' + ruins;"

checar "lista de pontos com um item por ponto do manifest" \
  "$MANIFEST_JS const qs = $q; const n = qs('lista-pontos')[0].querySelectorAll('li[data-point-id]').length; return n === m.points.length || 'itens: ' + n + ' / pontos: ' + m.points.length;"

checar "marcadores só onde visible === true, nas duas imagens de cada vista" \
  "$MANIFEST_JS const qs = $q; const erros = []; for (const v of m.views) { const box = qs('comparar-' + v)[0]; for (const fase of ['antes','depois']) { const img = m.images.find(i => i.kind === 'neutro' && i.view === v && i.phase === fase); const esperado = m.points.filter(p => p.screen[img.file] && p.screen[img.file].visible === true).length; const visto = box.querySelectorAll('[data-fase=' + fase + '] [data-testid=marcador]').length; if (esperado !== visto) erros.push(v + '/' + fase + ': ' + visto + ' de ' + esperado); } } return erros.length === 0 || erros.join('; ');"

checar "title e aria-label dos marcadores no formato '<label> · <tratamento> <qtd> <unidade>'" \
  "$MANIFEST_JS const fmt = new Intl.NumberFormat('pt-BR', {maximumFractionDigits: 2}); const ruins = [...document.querySelectorAll('[data-testid=marcador]')].filter(el => { const p = m.points.find(p => p.id === el.dataset.pointId); const t = p.label + ' · ' + p.treatment_label + ' ' + fmt.format(p.amount) + ' ' + p.unit; return el.title !== t || el.getAttribute('aria-label') !== t; }); return ruins.length === 0 || 'ruins: ' + ruins.map(e => e.title).join(' | ');"

checar "avisos do manifest exibidos" \
  "$MANIFEST_JS const qs = $q; const n = m.warnings.length; const box = qs('avisos'); if (n === 0) return box.length === 0 || 'avisos sem warnings'; return (box.length === 1 && box[0].querySelectorAll('li').length === n) || 'avisos: ' + (box[0] ? box[0].querySelectorAll('li').length : 'ausente');"

checar "dois vídeos e um botão de tocar" \
  "const qs = $q; return (qs('video-antes').length === 1 && qs('video-depois').length === 1 && document.querySelectorAll('[data-testid=tocar]').length === 1) || 'faltam vídeos ou botão';"

checar "passar o mouse num item destaca o marcador" \
  "const li = document.querySelector('[data-testid=lista-pontos] li[data-point-id]'); li.dispatchEvent(new MouseEvent('mouseover', {bubbles: true})); const id = li.dataset.pointId; const ms = [...document.querySelectorAll('[data-testid=marcador]')].filter(e => e.dataset.pointId === id); const ok = ms.length > 0 && ms.every(e => e.classList.contains('is-active')); li.dispatchEvent(new MouseEvent('mouseout', {bubbles: true})); return ok || 'marcadores de ' + id + ' não destacados';"

if [ "$PLANO" = "fixtures/demo" ]; then
  echo "== checagens da fixture"
  checar "fixture: 6 itens na lista de pontos" \
    "const n = document.querySelectorAll('[data-testid=lista-pontos] li[data-point-id]').length; return n === 6 || 'itens: ' + n;"
  checar "fixture: sulco E escondido não tem marcador em perfil_d" \
    "const box = document.querySelector('[data-testid=comparar-perfil_d]'); const n = box.querySelectorAll('[data-testid=marcador][data-point-id=\"sulco.E.nasogeniano.0\"]').length; const outros = box.querySelectorAll('[data-testid=marcador]').length; return (n === 0 && outros === 10) || 'sulco E: ' + n + ', total: ' + outros;"
  checar "fixture: title com vírgula decimal" \
    "const el = document.querySelector('[data-testid=marcador][data-point-id=\"labios.C.labio_superior.0\"]'); return (el && el.title === 'Lábio superior · Ácido hialurônico 0,5 ml' && el.getAttribute('aria-label') === el.title) || 'title: ' + (el && el.title);"
  checar "fixture: 1 aviso" \
    "const li = document.querySelectorAll('[data-testid=avisos] li'); return (li.length === 1 && li[0].textContent.includes('nariz.xyz')) || 'avisos: ' + li.length;"
  checar "fixture: os dois vídeos mostram 'Vídeo indisponível'" \
    "const t = ['video-antes','video-depois'].map(s => document.querySelector('[data-testid=' + s + ']').textContent.trim()); return t.every(x => x.includes('Vídeo indisponível')) || 'textos: ' + JSON.stringify(t);"
fi

checar "todas as imagens carregaram" \
  "const imgs = [...document.images]; const ruins = imgs.filter(i => !i.complete || i.naturalWidth === 0); return (imgs.length > 0 && ruins.length === 0) || 'sem carregar: ' + ruins.map(i => i.getAttribute('src')).join(', ');"
# Rola até o fim e volta, para o Chromium pintar as imagens fora da primeira tela.
ab scroll down 99999 >/dev/null 2>&1 || true
ab wait 300 >/dev/null 2>&1 || true
ab scroll up 99999 >/dev/null 2>&1 || true
ab screenshot --full /tmp/hof3d_viewer_1280.png >/dev/null || falha "captura de 1280 px"
echo "ok   captura /tmp/hof3d_viewer_1280.png"

ab set viewport 390 844 >/dev/null
ab reload >/dev/null
checar "390 px: nada sai da tela na horizontal" \
  "if (!document.querySelector('[data-testid=lista-pontos]')) return 'página não carregou'; const w = document.documentElement.scrollWidth; return w <= 390 || 'scrollWidth=' + w;"
checar "todas as imagens carregaram" \
  "const imgs = [...document.images]; const ruins = imgs.filter(i => !i.complete || i.naturalWidth === 0); return (imgs.length > 0 && ruins.length === 0) || 'sem carregar: ' + ruins.map(i => i.getAttribute('src')).join(', ');"
ab screenshot --full /tmp/hof3d_viewer_390.png >/dev/null || falha "captura de 390 px"
echo "ok   captura /tmp/hof3d_viewer_390.png"

echo "== plano inexistente"
ab set viewport 1280 900 >/dev/null
ab open "${BASE}?plano=nao-existe" >/dev/null
checar "?plano=nao-existe mostra erro com o texto exato e nenhum marcador" \
  "const e = document.querySelectorAll('[data-testid=erro]'); const t = e[0] ? e[0].textContent.trim() : ''; const esperado = 'Não encontrei o resultado do plano \"nao-existe\". Rode make build e recarregue.'; return (e.length === 1 && t === esperado && document.querySelectorAll('[data-testid=marcador]').length === 0) || 'erro: ' + JSON.stringify(t);"

echo "PASSOU: todas as checagens da página local ($PLANO)."
