# Landing "Retrato vivo" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar o rosto em traço da página pública pelo retrato do sistema em relevo 3D, com uma história de sete cenas presas à rolagem.

**Architecture:** Funções puras decidem tudo (`geometry.js` projeta o rosto, `storyline.js` diz câmera, luz e cena para cada progresso). Um hook (`useStage`) liga a rolagem a um `draw(frame)`. `Story` desenha o retrato em WebGL, posiciona os pontos em HTML e entrega o progresso de cada cena por variáveis de CSS (`--t`, `--on`); as cenas só têm conteúdo e CSS.

**Tech Stack:** React 19, Vite 8, WebGL 1 puro, CSS com os tokens do projeto, `node --test` para as funções puras, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-26-landing-retrato-vivo-design.md`

## Global Constraints

- Nenhuma dependência nova em `frontend/package.json`. Sem GSAP, sem three.js.
- Texto e comentários em português do Brasil; comentário só quando diz algo que o código não diz.
- Cores só pelos tokens de `frontend/src/styles/tokens.css`. `node src/styles/tokens.check.mjs` precisa passar.
- `DESIGN.md`: Jost 300 (`var(--display)`, `var(--weight-light)`) só a partir de 20 px; Figtree no resto; nada menor que 12 px; sem rótulo em caixa alta; sem `·` nem `|` separando; sem seta em botão; sem degradê em texto; sem vidro; sem cartão dentro de cartão; sem barra colorida num lado só; sombra só no que flutua; cor de tratamento só para tratamento.
- Fundo violeta (`.violet`, `--field`) só com o rosto dentro. Claro e escuro com o mesmo cuidado.
- Nenhuma dose sugerida, promessa de resultado, cliente ou número inventado. Lotes, saldos e preços da demonstração levam a nota "de exemplo".
- O rosto não é retocado: só ângulo, luz e enquadramento.
- Rolagem nativa. Com `prefers-reduced-motion: reduce`, nada se desloca: só opacidade.
- Nenhum link ou botão dentro de cena da história, fora a ação da abertura (que some de verdade quando a cena sai). Alvo de toque de 44 px, contraste AA, foco visível.
- Cada tela cabe em 1440×900, 1024×768, 820×1180, 390×664 e 320×568, sem rolagem lateral e sem texto cortado. A quebra para o celular é `max-width: 900px`.
- O conteúdo de cada cena anima entre `--t` 0.30 e 0.80 e está completo em 0.80. A cena é legível com `--on: 1`.
- Commits pequenos, por tema, em português, com a linha `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. Nada de push.

## Review Focus

1. Quem recarrega no meio da página, ou volta do cadastro: a cena certa aparece pronta, sem repetir a abertura nem passar pelas anteriores. (Tarefa 2 e 3)
2. Todos os 16 pontos marcados, com 4 tratamentos: as listas dizem "e mais N" e nada passa da tela em 390×664. (Tarefas 4 e 5)
3. Sem WebGL, ou com o contexto perdido: a foto aparece no mesmo enquadramento e os botões ficam em cima dos lugares certos. (Tarefas 1 e 3)
4. Janela redimensionada ou celular girado no meio da história: os pontos continuam em cima do rosto. (Tarefa 3)
5. Nenhum ponto marcado em qualquer cena, inclusive na ficha: a página diz o que fazer, sem "0 pontos". (Tarefas 3, 4 e 5)

## Arquivos

```
frontend/scripts/face-relief.mjs            gera relief.js a partir dos marcos do rosto
frontend/src/landing/
  LandingPage.jsx                           composição, pontos marcados, cabeçalho, rodapé
  journey.js  testimonials.js               já existem
  portrait/  relief.js (gerado)  geometry.js  renderer.js  Portrait.jsx  geometry.check.mjs
  stage/     timeline.js  storyline.js  useStage.js  stage.check.mjs
  story/     Story.jsx  Scene.jsx  frames.js  story.css
             Hero.jsx Plan.jsx Stock.jsx Term.jsx Budget.jsx Return.jsx Record.jsx  (e um .css por cena)
  sections/  Day.jsx  Occlusion.jsx  Safety.jsx  Voices.jsx  Price.jsx  Faq.jsx  Close.jsx  (e um .css por seção)
frontend/src/styles/landing.css             só o que é comum: botões, títulos, largura, cabeçalho, rodapé
frontend/e2e/landing.spec.js
```

Ordem: tarefas 1 e 2 em paralelo; 3 depois das duas; 4, 5, 6 e 7 em paralelo; 8 no fim.

---

### Task 1: O retrato em relevo

**Files:**
- Create: `frontend/scripts/face-relief.mjs`, `frontend/src/landing/portrait/{relief.js,geometry.js,renderer.js,Portrait.jsx}`
- Test: `frontend/src/landing/portrait/geometry.check.mjs`

**Interfaces:**
- Consumes: `frontend/src/planning/fixtures/{reference-face,canonical-face}.json`, `FaceLandmarker.FACE_LANDMARKS_TESSELATION` de `@mediapipe/tasks-vision` (só no script), `/reference-face.webp`.
- Produces:
  - `pose = { fx, fy, x, y, size, yaw, pitch }`: o lugar `(fx, fy)` da foto (fração) cai em `(x, y)` do palco (fração); `size` é a altura da foto dividida pela altura do palco; `yaw > 0` vira o nariz para a direita da tela; ângulos em radianos.
  - `stage = { width, height }` em px.
  - `geometry.js`: `FACE = { width: 756, height: 870 }`; `depthAt(x, y) → number` (px da foto, relativo ao eixo de giro); `project(x, y, pose, stage, flat = false) → { x, y }` em px do palco; `boxOf(pose, stage) → { left, top, width, height }`, o retângulo da foto sem relevo; `GRID = { positions, normals, indices }` e `MESH = { positions, indices }` como typed arrays.
  - `renderer.js`: `createRenderer(canvas, image) → { draw(view), dispose() } | null` (null sem WebGL). `view = { pose, light: [x,y,z], lit: number, mesh: { alpha, from, to }, width, height }`.
  - `Portrait.jsx`: `<Portrait ref={r} alt="" />` preenche o pai (`position: absolute; inset: 0`), desenha `<img>` e `<canvas>`. `r.current.render(view)` posiciona a foto e desenha; `r.current.flat` é `true` enquanto não há WebGL pronto. Aceita `onReady()`, chamado quando `flat` muda, para quem usa redesenhar.

- [ ] **Step 1: Teste que falha** em `geometry.check.mjs` (`node --test`-ável, no estilo de `journey.check.mjs`):

```js
const stage = { width: 1440, height: 900 }
const front = { fx: 0.496, fy: 0.5, x: 0.5, y: 0.5, size: 1, yaw: 0, pitch: 0 }
// o nariz sai mais que a bochecha, e ela mais que a orelha
assert.ok(depthAt(0.498, 0.61) > depthAt(0.33, 0.6) && depthAt(0.33, 0.6) > depthAt(0.19, 0.56))
// o lugar enquadrado fica onde a câmera manda, em qualquer ângulo
for (const [yaw, pitch] of [[0, 0], [0.35, 0], [-0.35, 0.14], [0.2, -0.14]]) {
  const at = project(front.fx, front.fy, { ...front, yaw, pitch }, stage)
  assert.ok(Math.hypot(at.x - 720, at.y - 450) < 0.01)
}
// virar para a direita leva a ponta do nariz para a direita das orelhas
const tip = (yaw) => { const p = { ...front, yaw }; const [n, a, b] = [[0.498, 0.61], [0.19, 0.56], [0.806, 0.56]].map(([x, y]) => project(x, y, p, stage).x); return n - (a + b) / 2 }
assert.ok(tip(0.3) > 30 && tip(-0.3) < -30)
// sem relevo, a conta é a do retângulo da foto
const box = boxOf(front, stage)
const corner = project(0, 0, front, stage, true)
assert.ok(Math.hypot(corner.x - box.left, corner.y - box.top) < 0.01)
assert.equal(box.height, 900)
```

- [ ] **Step 2: Rodar** `cd frontend && node src/landing/portrait/geometry.check.mjs` e ver falhar por falta do módulo.
- [ ] **Step 3: `scripts/face-relief.mjs`.** Grade de 64×74 células. Profundidade de cada vértice, em unidades do modelo canônico (26 px da foto cada): média dos marcos com peso gaussiano (desvio 15 px), misturada com crânio (elipsoide centro 374,415, raios 240×352, `-5 + 10.45·√(1−d²)`) e pescoço (`-5.5 + 5·√(1−n²)`, meia largura `150 + 0.6·max(0, y−720)`, transição de y 700 a 790) entre 8 e 46 px de distância do marco mais próximo; duas passadas de suavização 1-2-1. Saída: módulo com a grade em base64 de 8 bits (faixa −6 a 8), os 468 marcos `[x, y, z]` e as arestas sem repetição. O cabeçalho do arquivo gerado diz como refazer.
- [ ] **Step 4: `geometry.js`.** Eixo de giro em z −2, y 635 px da foto; abaixo de y 700 o giro cai até 30% em y 860 (o pescoço fica). Perspectiva `D/(D−z)` com D = 2600 px. Normais por vértice, das diferenças centrais da grade, suavizadas com janela 5×5.
- [ ] **Step 5: Rodar** o teste. Esperado: sai com código 0.
- [ ] **Step 6: `renderer.js`.** A conta do vértice é a mesma de `project`. Fragmento: nitidez por máscara (0,9), luz `max(0.34, 1 + lit·(n·l − 0.72))`, base da foto some de `v` 0,86 a 1. Malha em linhas brancas e pontos, visível entre `mesh.from` e `mesh.to` na vertical da foto. DPR até 2. Nada é desenhado se `width` ou `height` for 0.
- [ ] **Step 7: `Portrait.jsx`.** A foto aparece antes do primeiro quadro e some quando o canvas está pronto. `webglcontextlost` volta para a foto; `webglcontextrestored` recria. Montar, desmontar e montar de novo (StrictMode) funciona. `aria-hidden` no canvas; o `alt` fica na foto.
- [ ] **Step 8: Conferir no navegador** com uma página temporária fora do repositório ou uma rota local não commitada: de frente, yaw ±0.35, pitch ±0.14, malha ligada, claro e escuro. Sem facetas na luz, sem fenda no queixo, contorno limpo do cabelo. Guardar as capturas para o relatório.
- [ ] **Step 9: Rodar `npm test` e commitar:** `feat(landing): retrato do sistema em relevo, com luz e malha`.

---

### Task 2: O palco e o roteiro

**Files:**
- Create: `frontend/src/landing/stage/{timeline.js,storyline.js,useStage.js}`
- Test: `frontend/src/landing/stage/stage.check.mjs`

**Interfaces:**
- Consumes: nada de outra tarefa (o formato de `pose` e de `mesh` é o da Tarefa 1).
- Produces:
  - `timeline.js`: `clamp01(v)`, `span(v, from, to) → 0..1`, `ease(t)` (suave nas duas pontas, `ease(0)=0`, `ease(1)=1`), `mix(a, b, t)`.
  - `storyline.js`: `SCENES = [{ id, length }]` com `inicio 1`, `plano 1.6`, `estoque 1.4`, `termo 1.4`, `orcamento 1.4`, `retorno 1.5`, `ficha 1.9`; `TOTAL` (soma); `frameAt(p, { narrow = false, still = false, focus = { x: 0.496, y: 0.45 } }) → { scene, scenes: { [id]: { t, on } }, pose, light, lit, mesh, field }`. `field` é 1 no violeta e 0 no estúdio.
  - `useStage.js`: `useStage(ref, draw, { pointer = false, intro = 0 } = {}) → { refresh }`. `ref` é o elemento alto que contém o palco preso. Chama `draw({ p, px, py, intro, still, width, height })` (tamanho do primeiro filho, o palco) só quando algo mudou e o palco está à vista. `px`, `py` de −1 a 1. `intro` vai de 0 a 1 no tempo pedido.

- [ ] **Step 1: Teste que falha** em `stage.check.mjs`:

```js
const at = (id, t) => { let s = 0; for (const c of SCENES) { if (c.id === id) return (s + t * c.length) / TOTAL; s += c.length } }
assert.equal(TOTAL, 10.2) // comparar com tolerância de 1e-9
for (const narrow of [false, true]) for (const { id } of SCENES) {
  const f = frameAt(at(id, id === 'inicio' ? 0.2 : 0.6), { narrow })
  assert.equal(f.scene, id); assert.equal(f.scenes[id].on, 1)
  for (const other of SCENES) if (other.id !== id) assert.equal(f.scenes[other.id].on, 0)
}
// nunca duas cenas legíveis ao mesmo tempo, e a câmera nunca salta
let last = frameAt(0, {})
for (let i = 1; i <= 2000; i++) {
  const f = frameAt(i / 2000, {})
  assert.ok(Object.values(f.scenes).filter((s) => s.on > 0.5).length <= 1)
  for (const key of ['x', 'y', 'size', 'yaw', 'pitch', 'fx', 'fy']) assert.ok(Math.abs(f.pose[key] - last.pose[key]) < 0.02, key)
  assert.ok(Math.abs(f.pose.yaw) <= 0.35 && Math.abs(f.pose.pitch) <= 0.14 && f.pose.size <= 1.45)
  last = f
}
assert.equal(frameAt(1, {}).scenes.ficha.on, 1) // a última cena sai rolando, não some
assert.equal(frameAt(0, {}).field, 1); assert.equal(frameAt(at('termo', 0.6), {}).field, 0); assert.equal(frameAt(1, {}).field, 1)
// movimento reduzido: rosto de frente, cena inteira pronta, sem malha
const still = frameAt(at('estoque', 0.1), { still: true })
assert.deepEqual([still.scene, still.scenes.estoque.t, still.scenes.estoque.on, still.pose.yaw, still.pose.pitch, still.mesh.alpha], ['estoque', 1, 1, 0, 0, 0])
```

- [ ] **Step 2: Rodar** `cd frontend && node src/landing/stage/stage.check.mjs` e ver falhar.
- [ ] **Step 3: `timeline.js` e `storyline.js`.** Entrada de cada cena: câmera de `t` 0 a 0.32 com `ease`, partindo do fim da anterior; `on` sobe de 0.2 a 0.36 e desce de 0.9 a 1 (na primeira cena desce de 0.55 a 0.9; a última não desce). Durante a cena, o `yaw` ainda anda até 0.05. Poses de partida (ajustáveis na conferência visual):

| cena | tela larga: foco → lugar, size, yaw | até 900 px: foco → lugar, size | luz |
|---|---|---|---|
| inicio | (.496, 1) → (.5, 1), .93, 0 | (.496, 1) → (.5, .93), .60 | −.4, −.5, 1 |
| plano | (.496, .50) → (.70, .50), 1.40, −.24 | (.496, .46) → (.5, .29), .72 | −.7, −.3, .8 |
| estoque | focus → (.29, .46), 1.45, +.24 | focus → (.5, .28), .80 | .8, −.3, .7 |
| termo | (.496, .45) → (.71, .45), 1.05, −.16 | (.496, .42) → (.5, .27), .60 | −.2, −.6, 1 |
| orcamento | (.496, .50) → (.28, .52), 1.12, 0 | (.496, .50) → (.5, .30), .58 | 0, −.3, 1 |
| retorno | (.496, .50) → (.71, .50), 1.20, −.28 | (.496, .46) → (.5, .28), .66 | −.9, −.2, .6 até .9, −.2, .6 ao longo da cena |
| ficha | (.496, 1) → (.5, 1.02), .84, 0 | (.496, .50) → (.5, .30), .52 | −.2, −.5, 1 |

  `lit` .6 no violeta e .45 no estúdio. A malha só existe no plano: `alpha` 0.7, descendo de `t` .3 a .75 com uma faixa de 0.35 da altura do rosto, e some até .85.
- [ ] **Step 4: Rodar** o teste. Esperado: código 0.
- [ ] **Step 5: `useStage.js`.** `p = clamp01(-top / (altura - altura da janela))`. Suavização exponencial de 90 ms; o laço para quando a diferença é menor que 1e-4. Fora da vista, e no primeiro quadro, o valor assume o destino sem suavizar. A abertura não roda quando `p > 0` na montagem. Com movimento reduzido: `still: true`, `px = py = 0`, `intro = 1`, sem suavização. Ponteiro só com `(hover: hover) and (pointer: fine)`. Um `ResizeObserver` no palco redesenha. Tudo é desligado ao desmontar, e `draw` lido por ref para não recriar o laço a cada render.
- [ ] **Step 6: Rodar `npm test` e commitar:** `feat(landing): roteiro das sete cenas e o palco preso à rolagem`.

---

### Task 3: A história: palco, pontos, abertura e plano

**Files:**
- Create: `frontend/src/landing/story/{Story.jsx,Scene.jsx,frames.js,story.css}`, `Hero.jsx`+`hero.css`, `Plan.jsx`+`plan.css`, `Stock.jsx`, `Term.jsx`, `Budget.jsx`, `Return.jsx`, `Record.jsx` (estes cinco com o conteúdo atual da folha, em HTML simples)
- Modify: `frontend/src/landing/LandingPage.jsx`, `frontend/src/landing/journey.js` (sai `nearest`), `frontend/src/landing/journey.check.mjs`, `frontend/src/styles/landing.css`, `frontend/e2e/landing.spec.js`
- Delete: `frontend/src/landing/FaceStage.jsx`

**Interfaces:**
- Consumes: Tarefas 1 e 2; `SPOTS`, `OPTIONS`, `toggle`, `pointsOf`, `journeyOf` de `journey.js`.
- Produces:
  - `<Story points journey treatment onTreatment onMark onScene />`; `onScene(id)` avisa a cena à vista.
  - `<Scene id title text side="left|right|center" empty className>`: `<section class="lp-scene" data-scene={id} data-side aria-labelledby={"cena-" + id}>` com `h2`, `p` e `div.lp-scene-body`. Com `empty`, o corpo é "Marque um ponto no rosto para ver esta etapa.". `Story` escreve `--t` e `--on` nela a cada quadro; a opacidade vem de `--on`.
  - `useFrame(callback)` de `frames.js`: a cena recebe o `frame` de `frameAt` a cada quadro, para o que CSS não faz (números que correm).
  - `data-thread="<tratamento>"` em um elemento da cena: `Story` puxa um fio do ponto daquele tratamento até a borda mais próxima do elemento, crescendo de `t` .1 a .4.
  - `data-fly` em um elemento da cena: recebe `--ox` e `--oy`, a distância em px do seu centro de repouso até o centro dos pontos marcados.
  - `rowsOf(list, max) → { shown, more }` em `journey.js`: as primeiras linhas e quantas ficaram de fora.
  - `.lp [data-tone]`: `field`, `studio`, `frame`, `page` ou `soft`; o cabeçalho usa a cor da seção que está no topo.

- [ ] **Step 1: Testes que falham.** Em `journey.check.mjs`: `rowsOf([1,2,3], 3)` → `{ shown: [1,2,3], more: 0 }`; `rowsOf([1,2,3,4], 3)` → `{ shown: [1,2], more: 2 }` (a linha "e mais" ocupa o lugar de uma). Em `landing.spec.js`, reescrever os quatro testes atuais para a nova página e somar:
  - `'o ponto segue o rosto'`: rolar até o meio do plano, tocar em um lugar ainda não marcado pelo centro do botão dele, e a lista mostra o nome.
  - `'recarregar no meio abre a cena certa'`: rolar até o orçamento, `page.reload()`, e a cena `orcamento` fica com opacidade 1 em menos de 1 s, com o rosto já no lugar.
  - `'sem WebGL a foto aparece e responde ao toque'`: `addInitScript` faz `HTMLCanvasElement.prototype.getContext` devolver null; a foto está visível e tocar no mento marca o mento.
  - `'mudar o tamanho da janela mantém os pontos no rosto'`: em 1440×900 e depois em 820×1180, o botão "Mento, pogônio" está a menos de 3 px da posição de `project` para a pose da cena (a página expõe a pose em `data-pose` no palco, em JSON).
  - `'com movimento reduzido cada cena aparece pronta'`: `reducedMotion: 'reduce'`.
- [ ] **Step 2: Rodar** e ver falhar: `npx playwright test e2e/landing.spec.js`, com as variáveis de porta e Python do ambiente.
- [ ] **Step 3: `Story.jsx` e `story.css`.** Elemento alto de `(TOTAL + 1) × 100svh`, palco `sticky` de `100svh` com `overflow: clip`. Camadas, de trás para a frente: estúdio (`--studio` a `--studio-low`), violeta com opacidade `field`, retrato, fios em SVG, pontos, cenas, bandeja. O palco leva a classe `violet` enquanto `field ≥ 0.5`. Pontos: um botão de 44 px por lugar, com nome e `aria-pressed`, movido por `transform`; toque em qualquer parte do palco marca o lugar mais perto em até 48 px. Os lugares livres aparecem no início e no plano; os marcados, em todas. A bandeja existe no início e no plano, e fora deles fica `visibility: hidden`. Ponteiro: até ±.10 rad de yaw e ±.05 de pitch, sem passar dos limites. Abertura de 2400 ms: luz sobe, malha passa uma vez, os pontos acendem no fim.
- [ ] **Step 4: `Hero.jsx`.** Um `h1` só, com o texto "O prontuário da harmonização começa no rosto." em dois `span`, um de cada lado da cabeça, na altura dos olhos, em Jost 300 `clamp(38px, 4.2vw, 76px)`. Embaixo, à esquerda, a frase atual; à direita, "Criar conta" e "Grátis na fase de testes. Para cirurgiões-dentistas.". É a única cena com botão; quando `on < .5`, o bloco da ação fica `visibility: hidden`. No celular: título, frase e ação centralizados em cima, rosto e bandeja embaixo, tudo na primeira tela de 390×664.
- [ ] **Step 5: `Plan.jsx`.** Título "Toque no rosto e o ponto está marcado.", texto atual. Lista de até 6 linhas (3 no celular) com cor, nome, tratamento e quantidade. A linha `i` acende entre `t` .3 e .75 junto com o ponto `i`. Soma no fim, e o aviso de risco do preenchedor quando houver (no celular, só o título do aviso).
- [ ] **Step 6: Cabeçalho fixo em `LandingPage.jsx`.** Fundo da cor do `data-tone` do topo, com o texto acompanhando. "Criar conta" aparece quando a abertura sai. Âncoras param abaixo do cabeçalho (`scroll-margin-top`). O foco nunca fica coberto por ele.
- [ ] **Step 7: Limpar** `landing.css` do que a história antiga usava, e apagar `FaceStage.jsx` e `nearest`.
- [ ] **Step 8: Conferir com o agent-browser** em 1440×900, 1024×768, 820×1180, 390×664 e 320×568, claro e escuro, parando em `t` .15, .5 e .95 do início e do plano. Olhar cada captura e corrigir antes de seguir.
- [ ] **Step 9: Rodar** `npm test`, os testes da landing e `npm run build`; commitar por tema (`feat(landing): ...`, `test(landing): ...`).

---

### Task 4: Cenas do estoque e do termo

**Files:**
- Modify: `frontend/src/landing/story/Stock.jsx`, `Term.jsx`
- Create: `frontend/src/landing/story/stock.css`, `term.css`

**Interfaces:**
- Consumes: `Scene`, `useFrame`, `data-thread`, `--t`, `--on`, `rowsOf` da Tarefa 3; `journey` (itens com `key, label, unit, product, term, lot, expires, balance, left, amount`).
- Produces: nada que outra tarefa use.

- [ ] **Step 1: `Stock.jsx`** (`side="right"`, título "O lote certo baixa do estoque.", texto atual). Uma etiqueta de lote por tratamento, com cara de etiqueta de rastreio: produto, lote grande em Jost, validade e saldo. Ela sai do ponto com `data-thread` e chega girando em perspectiva até ficar de frente. O saldo corre de `balance` a `left` entre `t` .4 e .75, com vírgula decimal e unidade; o valor de antes fica riscado ao lado. O leitor de tela lê os valores finais, não os intermediários. Com 3 ou 4 tratamentos as etiquetas encolhem para linhas. Nota: "Lotes e saldos de exemplo.".
- [ ] **Step 2: `Term.jsx`** (`side="left"`, título "Só aparece o termo que este plano pede.", texto atual). Folha branca nos dois temas, em proporção de papel, que sobe por baixo em perspectiva e para um pouco inclinada sobre o rosto. Nela: um título por termo do plano ("Termo de toxina botulínica"), linhas que sugerem parágrafos, e a assinatura de exemplo, que se escreve entre `t` .45 e .78 (`pathLength="1"` e `stroke-dashoffset` por `--t`). Embaixo, "Clara Nunes (Demo)". No celular a folha ocupa a metade de baixo e continua legível.
- [ ] **Step 3: Testes** em `frontend/e2e/landing-cenas-a.spec.js`: com os 16 lugares marcados e 4 tratamentos, em 390×664, nenhuma caixa dentro de `[data-scene="estoque"]` e `[data-scene="termo"]` passa do palco nem se sobrepõe à bandeja ou ao título; o saldo final de Botox é `96 U`; sem pontos, as duas cenas mostram "Marque um ponto no rosto para ver esta etapa.".
- [ ] **Step 4: Conferir com o agent-browser** nas cinco medidas, claro e escuro, em `t` .3, .55 e .85. Olhar e corrigir.
- [ ] **Step 5: Rodar** `npm test` e os testes da landing; commitar: `feat(landing): etiqueta do lote que sai do ponto e termo que se assina`.

---

### Task 5: Cenas do orçamento, do retorno e da ficha

**Files:**
- Modify: `frontend/src/landing/story/Budget.jsx`, `Return.jsx`, `Record.jsx`
- Create: `frontend/src/landing/story/budget.css`, `return.css`, `record.css`

**Interfaces:**
- Consumes: `Scene`, `useFrame`, `data-thread`, `data-fly` (`--ox`, `--oy`), `rowsOf` da Tarefa 3; `project` da Tarefa 1; `journey` (`total, areas, back, days, label`); `formatBRL` de `frontend/src/finance/money.js`.
- Produces: nada que outra tarefa use.

- [ ] **Step 1: `Budget.jsx`** (`side="right"`, título "O orçamento sai preenchido do plano.", texto atual). Quatro linhas dos terços atravessam o rosto (fração vertical da foto: .228, .43, .655, .876, com `project`), com "Terço superior", "Terço médio" e "Terço inferior" do lado de fora. Tabela por tratamento, com as regiões. O total corre de zero ao valor entre `t` .4 e .75, em Jost de pelo menos 56 px na tela larga; o leitor de tela lê só o valor final. Nota: "Preços de exemplo. No sistema, valem os seus.".
- [ ] **Step 2: `Return.jsx`** (`side="left"`, título "E o retorno já tem data.", texto atual). Uma régua de meses, de hoje a doze meses, corre com a rolagem e para na data mais próxima; as outras datas ficam marcadas nela, com a cor do tratamento. Datas por extenso em Jost. Depois de `t` .6 entra o balão com a mensagem atual do WhatsApp e, embaixo dele, "Pronta para você enviar.". Nenhum botão de verdade.
- [ ] **Step 3: `Record.jsx`** (`side="center"`). Título: com pontos, "Tudo isso saiu de N pontos no rosto." ("1 ponto" no singular); sem pontos, "Marque um ponto no rosto e a ficha se monta aqui.". Cinco peças com `data-fly`: pontos por tratamento, lote baixado, termo assinado, total do orçamento e próximo retorno. Saem dos pontos em 3D, uma depois da outra, entre `t` .3 e .75, e param em volta do rosto: duas de cada lado e uma embaixo, no eixo. No celular viram uma lista compacta embaixo do rosto. Cada peça é uma superfície só, com sombra, sem cartão dentro.
- [ ] **Step 4: Testes** em `frontend/e2e/landing-cenas-b.spec.js`: total `R$ 1.650,00` na abertura; com 16 lugares e 4 tratamentos em 390×664 nada passa do palco nem se sobrepõe; com um ponto só, a ficha diz "1 ponto"; sem pontos, o título da ficha é o de convite e não existe "0 pontos" na página.
- [ ] **Step 5: Conferir com o agent-browser** nas cinco medidas, claro e escuro, em `t` .3, .55 e .85. Na ficha em `t` 1, a composição é simétrica e nenhuma peça cobre olhos, nariz ou boca.
- [ ] **Step 6: Rodar** `npm test` e os testes da landing; commitar: `feat(landing): orçamento, retorno e a ficha que se monta em volta do rosto`.

---

### Task 6: O dia e a oclusão

**Files:**
- Create: `frontend/src/landing/sections/Day.jsx`, `day.css`, `Occlusion.jsx`, `occlusion.css`, `Screen.jsx`
- Test: `frontend/e2e/landing-secoes.spec.js`

**Interfaces:**
- Consumes: `useStage`, `span`, `ease`, `mix`; as capturas `/landing/{hoje,agenda,oclusao}-{light,dark}.webp`.
- Produces: `<Day />` (`id="dia"`, `data-tone="frame"`), `<Occlusion />` (`data-tone="page"`), `<Screen name alt width height className />` (o componente que hoje está em `LandingPage.jsx`, com os dois temas). A Tarefa 7 não usa nada daqui; a troca em `LandingPage.jsx` fica com a Tarefa 8.

- [ ] **Step 1: `Day.jsx`.** Seção presa de `320svh`. Título "De manhã, o dia inteiro está numa tela só.". A tela Hoje (2160×1350) começa deitada em perspectiva e grande; a câmera passa por três lugares dela e termina de frente, inteira, com a agenda no celular entrando ao lado. Em cada parada, uma frase ao lado, com a parte da tela em destaque e o resto mais apagado: a fila ("Quem vem, em ordem."), a alergia ("A alergia aparece antes de a pessoa sentar.") e o que falta ("O que falta assinar, com o atalho ao lado."). Ler as frases contra a captura: só dizer o que se vê nela. Só `transform` e `opacity`.
- [ ] **Step 2: `Occlusion.jsx`.** Seção presa de `220svh`. Cronômetro em Jost, tão grande quanto a coluna permite (`clamp(96px, 17vw, 260px)`), de 00:00 a 03:20, com algarismos de largura fixa e `aria-hidden`. Título "Suspeita de oclusão? O protocolo abre com um toque." e texto atuais. A captura do protocolo ao lado entra e rola por dentro da moldura do celular. Não descrever a conduta.
- [ ] **Step 3: Celular e movimento reduzido.** Até 900 px, as duas continuam presas, com o celular ou o recorte da tela em cima e o texto embaixo; no dia, usar o recorte legível de cada parada, não a tela inteira pequena. Com movimento reduzido, as duas viram seções comuns, sem palco preso: tela inteira, três frases em lista, cronômetro parado em 03:20.
- [ ] **Step 4: Testes** em `landing-secoes.spec.js`, montando a página inteira depois da Tarefa 8 ou uma rota de teste não commitada durante a tarefa: sem rolagem lateral em 390 e 1440; com movimento reduzido a altura do dia é menor que duas telas; as três frases estão no DOM. O arquivo entra no commit já apontando para `/`.
- [ ] **Step 5: Conferir com o agent-browser** nas cinco medidas, claro e escuro, no começo, no meio e no fim de cada seção.
- [ ] **Step 6: Commitar:** `feat(landing): a tela Hoje em perspectiva e o cronômetro da oclusão`.

---

### Task 7: Segurança, depoimentos, preço, dúvidas e fecho

**Files:**
- Create: `frontend/src/landing/sections/{Safety,Voices,Price,Faq,Close}.jsx` e um `.css` para cada

**Interfaces:**
- Consumes: `Portrait`, `project` (Tarefa 1); `useStage` (Tarefa 2); `SPOTS` e `points`; `TESTIMONIALS`, `ARE_EXAMPLES`; os textos que hoje estão em `LandingPage.jsx`.
- Produces: `<Safety />` (`id="seguranca"`, `data-tone="page"`), `<Voices />` (`soft`; `null` sem depoimentos), `<Price />` (`id="preco"`, `page`), `<Faq />` (`id="duvidas"`, `page`), `<Close points={points} />` (`field`). A troca em `LandingPage.jsx` fica com a Tarefa 8.

- [ ] **Step 1: `Safety.jsx`.** Os quatro fatos atuais em lista grande: termo em Jost `clamp(26px, 3.4vw, 50px)` à esquerda, explicação à direita, separados por linha. Título novo: "O que protege você e o paciente.".
- [ ] **Step 2: `Voices.jsx`.** As três frases, com pesos diferentes, sem rosto e sem avatar. Mantém a nota de texto de exemplo.
- [ ] **Step 3: `Price.jsx`.** Título "Um plano, com tudo dentro.". `R$ 39,90` é o maior texto da página (`clamp(84px, 16vw, 250px)`, sem quebrar nem passar da largura em 320 px), com "por mês" junto. O anual logo abaixo, menor, com a economia calculada. A lista do que está incluído e "Criar conta" com "Na fase de testes, você usa sem pagar.".
- [ ] **Step 4: `Faq.jsx`.** As seis perguntas atuais em `<details>`, com abertura suave onde o navegador aceita (`interpolate-size`), sem animação com movimento reduzido.
- [ ] **Step 5: `Close.jsx`.** O retrato no eixo, de frente, com os pontos marcados acesos (só desenho, `aria-hidden`), `h2` "Comece pelo próximo paciente." repartido dos dois lados como na abertura, e "Criar conta" embaixo, no eixo. Chega com um giro curto ligado à rolagem e termina de frente. O segundo WebGL só é criado quando a seção está perto da tela.
- [ ] **Step 6: Conferir com o agent-browser** nas cinco medidas, claro e escuro, com uma rota de teste não commitada.
- [ ] **Step 7: Rodar `npm test` e commitar:** `feat(landing): segurança, preço em tamanho de cartaz e o fecho que repete a abertura`.

---

### Task 8: Juntar, medir e documentar

**Files:**
- Modify: `frontend/src/landing/LandingPage.jsx`, `frontend/src/styles/landing.css`, `frontend/e2e/landing.spec.js`, `DESIGN.md`, `README.md`, `.impeccable/surfaces/frontend-src-landing-landingpage-jsx.md`

**Interfaces:**
- Consumes: tudo o que as outras tarefas produzem.

- [ ] **Step 1: Montar** `LandingPage.jsx` na ordem: `Story`, `Day`, `Occlusion`, `Safety`, `Voices`, `Price`, `Faq`, `Close`, rodapé. Apagar de `LandingPage.jsx` e de `landing.css` o que ficou sem uso.
- [ ] **Step 2: Testes** da página inteira: menu leva a cada seção com o título visível abaixo do cabeçalho; ponto marcado na abertura aparece na ficha e no fecho; sem erro no console; sem rolagem lateral em 320, 390, 820, 1024 e 1440; `npm run build` não contém "Beatriz Camargo".
- [ ] **Step 3: Medir** com a CPU quatro vezes mais lenta: rolagem da história sem quadro acima de 50 ms por causa de script próprio; tamanho do pedaço da landing no build anotado no relatório.
- [ ] **Step 4: Rodar tudo:** `npm test`, `npm run build`, a suíte inteira do Playwright e o detector do Impeccable em `src/landing` e `src/styles/landing.css`. Esperado: 0 falhas, `[]`.
- [ ] **Step 5: Documentar.** `DESIGN.md`: o retrato pode ocupar o campo violeta na página pública, e as regras de movimento dela. `README.md`: a seção "A página pública", com o script do relevo. Contrato da superfície: nova tese, primeira tela e movimento.
- [ ] **Step 6: Commitar** por tema: `feat(landing)`, `test(landing)`, `docs`.
