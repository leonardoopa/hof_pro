#!/usr/bin/env bash
# Teste de ponta a ponta da página local com agent-browser.
#
# Uso: bash viewer/tests/e2e.sh [plano]   (padrão: fixtures/demo)
#
# Sobe scripts/serve.py 8765 (raiz do repositório, com Range), abre a página,
# roda as checagens e sai com código diferente de zero na primeira falha.
# Capturas de tela: /tmp/hof3d_viewer_1280.png e /tmp/hof3d_viewer_390.png.
set -euo pipefail

PLANO="${1:-fixtures/demo}"
PORTA="${HOF3D_PORTA:-8765}"  # outra porta: HOF3D_PORTA=8766 make test-viewer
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

python3 "$RAIZ/scripts/serve.py" "$PORTA" >/tmp/hof3d_viewer_server.log 2>&1 &
SERVIDOR_PID=$!

for _ in $(seq 1 50); do
  curl -s -o /dev/null "http://127.0.0.1:${PORTA}/" && break
  kill -0 "$SERVIDOR_PID" 2>/dev/null || falha "o servidor HTTP não subiu (veja /tmp/hof3d_viewer_server.log)."
  sleep 0.1
done
curl -s -o /dev/null "http://127.0.0.1:${PORTA}/" || falha "o servidor HTTP não respondeu em 5 s."
curl -sf -o /dev/null "${BASE}index.html" || falha "viewer/index.html não existe ou não abre em ${BASE}."

# Range: o Safari só toca MP4 com 206, e o currentTime depende disso.
PNG_URL="${BASE}fixtures/demo/antes_frente.png"
CODIGO="$(curl -s -H 'Range: bytes=0-9' -o /dev/null -w '%{http_code}' "$PNG_URL")"
[ "$CODIGO" = "206" ] || falha "o servidor não respondeu 206 a Range: bytes=0-9 (veio ${CODIGO}) em ${PNG_URL}."
CABECALHOS="$(curl -s -D - -H 'Range: bytes=0-9' -o /dev/null "$PNG_URL" | tr -d '\r')"
echo "$CABECALHOS" | grep -qi '^content-range: bytes 0-9/' || falha "resposta 206 sem Content-Range bytes 0-9/<tamanho>."
echo "$CABECALHOS" | grep -qi '^accept-ranges: bytes' || falha "resposta sem Accept-Ranges: bytes."
echo "$CABECALHOS" | grep -qi '^cache-control: no-cache' || falha "resposta sem Cache-Control: no-cache."
[ "$(curl -s -H 'Range: bytes=0-9' "$PNG_URL" | wc -c | tr -d ' ')" = "10" ] || falha "Range 0-9 não devolveu 10 bytes."
echo "ok   servidor com Range (206, Content-Range, Accept-Ranges, no-cache)"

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

# contar(zeros): confere, em cada vista e fase, os marcadores contra visible === true
# (com zeros=false, só os pontos com quantidade > 0).
CONTAR_JS="const contar = (zeros) => { const qs = $q; const erros = []; for (const v of m.views) { const box = qs('comparar-' + v)[0]; for (const fase of ['antes','depois']) { const img = m.images.find(i => i.kind === 'neutro' && i.view === v && i.phase === fase); const esperado = m.points.filter(p => p.screen[img.file] && p.screen[img.file].visible === true && (zeros || p.amount > 0)).length; const visto = box.querySelectorAll('[data-fase=' + fase + '] [data-testid=marcador]').length; if (esperado !== visto) erros.push(v + '/' + fase + ': ' + visto + ' de ' + esperado); } } return erros.length === 0 || erros.join('; '); };"

checar "marcadores só onde visible === true e amount > 0, nas duas imagens de cada vista" \
  "$MANIFEST_JS $CONTAR_JS return contar(false);"

checar "title e aria-label dos marcadores no formato '<label> · <tratamento> <qtd> <unidade>'" \
  "$MANIFEST_JS const fmt = new Intl.NumberFormat('pt-BR', {maximumFractionDigits: 2}); const ruins = [...document.querySelectorAll('[data-testid=marcador]')].filter(el => { const p = m.points.find(p => p.id === el.dataset.pointId); const t = p.label + ' · ' + p.treatment_label + ' ' + fmt.format(p.amount) + ' ' + p.unit; return el.title !== t || el.getAttribute('aria-label') !== t; }); return ruins.length === 0 || 'ruins: ' + ruins.map(e => e.title).join(' | ');"

checar "lista: pontos sem quantidade num <details> fechado, depois dos tratados" \
  "$MANIFEST_JS const zeros = m.points.filter(p => !(p.amount > 0)).length; const d = document.querySelectorAll('[data-testid=pontos-sem-quantidade]'); if (zeros === 0) return d.length === 0 || 'details sem pontos zerados'; const ok = d.length === 1 && !d[0].open && d[0].querySelectorAll('li[data-point-id]').length === zeros && d[0].querySelector('summary').textContent.trim() === 'Pontos sem quantidade (' + zeros + ')' && document.querySelector('[data-testid=lista-pontos]').lastElementChild === d[0]; return ok || 'details: ' + (d[0] ? d[0].querySelector('summary').textContent + ' open=' + d[0].open : 'ausente');"

checar "lado C sem texto de lado; D e E com 'Lado direito'/'Lado esquerdo'" \
  "$MANIFEST_JS const ruins = [...document.querySelectorAll('[data-testid=lista-pontos] li[data-point-id]')].filter(li => { const p = m.points.find(p => p.id === li.dataset.pointId); const t = li.querySelector('small').textContent; if (p.side === 'C') return /Centro|Lado/.test(t); return !t.startsWith(p.side === 'D' ? 'Lado direito' : 'Lado esquerdo'); }); return ruins.length === 0 || 'ruins: ' + ruins.map(li => li.dataset.pointId + '=' + li.querySelector('small').textContent).join(' | ');"

if [ -n "$(ab eval "document.querySelector('[data-testid=mostrar-zeros]') ? 'sim' : ''" 2>/dev/null | tr -d '"')" ]; then
  ab click '[data-testid=mostrar-zeros]' >/dev/null || falha "não consegui marcar 'Mostrar pontos sem quantidade'"
  checar "'Mostrar pontos sem quantidade' mostra os zerados, cinza e sem número" \
    "$MANIFEST_JS $CONTAR_JS const c = contar(true); if (c !== true) return c; const zs = [...document.querySelectorAll('[data-testid=marcador].is-zero')]; const ids = new Set(m.points.filter(p => !(p.amount > 0)).map(p => p.id)); return (zs.length > 0 && zs.every(e => ids.has(e.dataset.pointId) && e.textContent === '')) || 'zerados: ' + zs.length;"
  ab click '[data-testid=mostrar-zeros]' >/dev/null || falha "não consegui desmarcar 'Mostrar pontos sem quantidade'"
  checar "desmarcar volta a esconder os zerados" "$MANIFEST_JS $CONTAR_JS return contar(false);"
else
  echo "ok   plano sem pontos zerados: sem a opção 'Mostrar pontos sem quantidade'"
fi
ab click '[data-testid=ocultar-marcadores]' >/dev/null || falha "não consegui marcar 'Ocultar marcadores'"
checar "'Ocultar marcadores' tira todos os marcadores" \
  "const n = document.querySelectorAll('[data-testid=marcador]').length; return n === 0 || 'marcadores: ' + n;"
ab click '[data-testid=ocultar-marcadores]' >/dev/null || falha "não consegui desmarcar 'Ocultar marcadores'"
checar "desmarcar 'Ocultar marcadores' traz os marcadores de volta" "$MANIFEST_JS $CONTAR_JS return contar(false);"

checar "vídeos sem poster e com preload auto" \
  "const vs = [...document.querySelectorAll('video')]; return vs.every(v => !v.hasAttribute('poster') && v.getAttribute('preload') === 'auto') || 'vídeos: ' + vs.map(v => v.getAttribute('poster') + '/' + v.getAttribute('preload')).join(', ');"

checar "avisos do manifest exibidos" \
  "$MANIFEST_JS const qs = $q; const n = m.warnings.length; const box = qs('avisos'); if (n === 0) return box.length === 0 || 'avisos sem warnings'; return (box.length === 1 && box[0].querySelectorAll('li').length === n) || 'avisos: ' + (box[0] ? box[0].querySelectorAll('li').length : 'ausente');"

checar "imagens e vídeos com ?v=<generated_at> (sem cache velho depois do make build)" \
  "$MANIFEST_JS const v = '?v=' + encodeURIComponent(m.generated_at); const urls = [...document.querySelectorAll('img, video[src]')].map(e => e.getAttribute('src')); const ruins = urls.filter(u => !u.endsWith(v)); return (urls.length > 0 && ruins.length === 0) || 'sem versão: ' + ruins.join(', ');"

checar "dois vídeos e um botão de tocar" \
  "const qs = $q; return (qs('video-antes').length === 1 && qs('video-depois').length === 1 && document.querySelectorAll('[data-testid=tocar]').length === 1) || 'faltam vídeos ou botão';"

checar "passar o mouse num item destaca o marcador" \
  "const li = document.querySelector('[data-testid=lista-pontos] li[data-point-id]'); li.dispatchEvent(new MouseEvent('mouseover', {bubbles: true})); const id = li.dataset.pointId; const ms = [...document.querySelectorAll('[data-testid=marcador]')].filter(e => e.dataset.pointId === id); const ok = ms.length > 0 && ms.every(e => e.classList.contains('is-active')); li.dispatchEvent(new MouseEvent('mouseout', {bubbles: true})); return ok || 'marcadores de ' + id + ' não destacados';"

if [ "$PLANO" = "fixtures/demo" ]; then
  echo "== checagens da fixture"
  checar "fixture: 8 itens na lista de pontos (1 sem quantidade)" \
    "const n = document.querySelectorAll('[data-testid=lista-pontos] li[data-point-id]').length; const z = document.querySelectorAll('[data-testid=pontos-sem-quantidade] li[data-point-id]').length; return (n === 8 && z === 1) || 'itens: ' + n + ', zerados: ' + z;"
  checar "fixture: ponto livre na lista como 'Ponto livre · Glabela'" \
    "const li = document.querySelector('[data-testid=lista-pontos] li[data-point-id=\"glabela.C..7\"]'); const t = li ? li.querySelector('strong').textContent.trim() : ''; return t === 'Ponto livre · Glabela' || 'lista: ' + JSON.stringify(t);"
  checar "fixture: title do marcador do ponto livre começa com 'Ponto livre · Glabela · '" \
    "const ms = [...document.querySelectorAll('[data-testid=marcador][data-point-id=\"glabela.C..7\"]')]; return (ms.length > 0 && ms.every(e => e.title.startsWith('Ponto livre · Glabela · '))) || 'titles: ' + ms.map(e => e.title).join(' | ');"
  checar "fixture: mento (amount 0) sem marcador por padrão" \
    "const n = document.querySelectorAll('[data-testid=marcador][data-point-id=\"mento.C.pogonio.0\"]').length; return n === 0 || 'marcadores do mento: ' + n;"
  checar "fixture: sulco E escondido não tem marcador em perfil_d" \
    "const box = document.querySelector('[data-testid=comparar-perfil_d]'); const n = box.querySelectorAll('[data-testid=marcador][data-point-id=\"sulco.E.nasogeniano.0\"]').length; const outros = box.querySelectorAll('[data-testid=marcador]').length; return (n === 0 && outros === 12) || 'sulco E: ' + n + ', total: ' + outros;"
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

if [ "$PLANO" = "fixtures/demo" ]; then
  echo "== vídeos de verdade (fixtures/demo-video)"
  ab open "${BASE}?plano=fixtures/demo-video" >/dev/null
  checar "demo-video: os dois vídeos carregaram e o botão está ativo" \
    "const vs = ['antes','depois'].map(f => document.querySelector('[data-testid=video-' + f + '] video')); const b = document.querySelector('[data-testid=tocar]'); return (vs.every(v => v && v.readyState >= 2) && b && !b.disabled) || 'readyState: ' + vs.map(v => v ? v.readyState : 'sem vídeo') + ', botão: ' + (b && b.disabled ? 'desabilitado' : 'ok');"
  ab click '[data-testid=tocar]' >/dev/null || falha "não consegui clicar em tocar"
  checar "demo-video: tocar põe os dois para rodar" \
    "const vs = [...document.querySelectorAll('video')]; return (vs.length === 2 && vs.every(v => !v.paused) && document.querySelector('[data-testid=tocar]').getAttribute('aria-pressed') === 'true') || 'pausados: ' + vs.map(v => v.paused);"
  sleep 1
  ab click '[data-testid=tocar]' >/dev/null || falha "não consegui clicar em pausar"
  checar "demo-video: pausar para os dois no mesmo tempo (|antes - depois| < 0,1 s) e readyState >= 2" \
    "const [a, d] = ['antes','depois'].map(f => document.querySelector('[data-testid=video-' + f + '] video')); const dif = Math.abs(a.currentTime - d.currentTime); return (a.paused && d.paused && a.currentTime > 0.3 && dif < 0.1 && a.readyState >= 2 && d.readyState >= 2) || 'antes=' + a.currentTime + ' depois=' + d.currentTime + ' pausados=' + a.paused + '/' + d.paused + ' readyState=' + a.readyState + '/' + d.readyState;"
fi

echo "PASSOU: todas as checagens da página local ($PLANO)."
