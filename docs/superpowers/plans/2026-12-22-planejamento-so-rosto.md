# Planejamento só no rosto de referência: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** A tela de planejamento passa a usar só o rosto de referência, sem pontos prontos, e o ponto nasce do toque na região ampliada, repetindo o último tratamento.

**Architecture:** Só frontend. Tarefa 1 remove o que depende de foto (entrada por foto, simulação, simetria, sugestões) e adapta os E2E. Tarefa 2 troca o fluxo "escolher tratamento → tocar" por "tocar → ponto (pendente na 1ª vez) → tratamento", com lógica pura em `src/planning/pointFlow.js` testada em `pointFlow.check.mjs`.

**Tech Stack:** React 19 + Vite, checks em Node (`npm test`), Playwright (`npx playwright test`, sobe backend + frontend sozinho; ver `frontend/playwright.config.js`), backend FastAPI/Django inalterado.

**Spec:** `docs/superpowers/specs/2026-12-22-planejamento-so-rosto-design.md`

## Global Constraints

- Branch `feat/planejamento-so-rosto` (a partir de `origin/staging`). Commits separados por passo lógico, Conventional Commits em português, terminando com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Backend sem mudança. O front sempre envia `photo_id: null` ao salvar.
- Mantidos (a aba Evolução usa): `src/planning/CameraCapture.jsx`, `src/planning/faceLandmarks.js`, `@mediapipe/tasks-vision`.
- Textos visíveis em português do Brasil. Textos exatos:
  - dica na visão geral: `Toque numa região do rosto para ampliar.`
  - dica na região sem tratamento escolhido: `Toque no rosto para marcar um ponto.`
  - pergunta do ponto pendente: `Qual tratamento neste ponto?`
  - aviso dos próximos pontos: `Próximos pontos: <label> <dose inicial formatada> <unidade>` (ex.: `Próximos pontos: Botox 2 U`)
  - bloqueio ao salvar: `Escolha o tratamento do ponto marcado antes de salvar.`
- Visual seguindo os tokens do HOF PRO (`frontend/src/styles`, `theme.js`), revisado com a skill `impeccable`; funciona em 1280 px e 390 px; alvos de toque ≥ 44 px no celular.

## Review Focus

- Plano antigo salvo com `photo_id` e pontos: abre no rosto de referência com os pontos e sem marcar alteração (teste na Tarefa 1).
- Ponto pendente e o usuário fecha a região ou troca de região: o ponto continua pendente e salvar continua bloqueado (teste na Tarefa 2).
- Trocar o tratamento de um ponto entre unidades diferentes (U ↔ ml): a quantidade vira a dose inicial do novo tratamento, nunca "2 ml" vindo de "2 U" (teste na Tarefa 2).
- Plano aplicado (travado): tocar na região ampliada não cria ponto (teste na Tarefa 2).
- Remover o ponto pendente libera o salvar (teste na Tarefa 2).

---

### Task 1: Remover planejamento por foto, simulação, simetria e sugestões

**Files:**
- Modify: `frontend/src/pages/PlanningStep.jsx`, `frontend/src/planning/FaceStage.jsx`, CSS do planejamento em `frontend/src/styles/` (só regras que ficarem sem uso), `frontend/package.json` (tirar `node src/planning/symmetry.check.mjs` do `test`), `frontend/e2e/planning.spec.js`, `frontend/e2e/smoke.spec.js` (só se quebrar)
- Delete: `frontend/src/planning/simulate.js`, `frontend/src/planning/SymmetryPanel.jsx`, `frontend/src/planning/symmetry.js`, `frontend/src/planning/symmetry.check.mjs`

**Interfaces:**
- Produces (para a Tarefa 2):
  - `PlanningStep` carrega sempre `MODEL_FACE` e usa `MODEL_TEMPLATE` como `template` (âncoras de região e enquadramento). Plano salvo (com ou sem `photo_id`) abre no rosto de referência com os pontos.
  - `FaceStage` sem as props `simUrl`, `split`, `suggested`; sem os botões `.spot` (posições sugeridas). Props `adding` e `onIdleTap` ficam como estão (a Tarefa 2 muda).
  - Barra `.stage-tools` só com "Ocultar/Mostrar pontos".

- [ ] **Step 1: E2E da remoção** (em `frontend/e2e/planning.spec.js`)
  - Troque `openWithPhoto`/`suggest` por um helper `openEmpty(page)` (abre o planejamento do paciente novo) e por `openWithPlan` sem foto (`photo_id` omitido).
  - Apague os testes de recursos removidos: envio da foto, simulação ao vivo/slider/foto muda, posições sugeridas, "Sugerir pontos", partes de "ocultar pontos" que falam de simulação. Os demais testes continuam, adaptados para partir de plano semeado pela API.
  - Novos testes:
    - `abre direto no rosto de referência, sem botões de foto nem de sugestão`: a imagem tem `alt` `Rosto simétrico de referência`; não existem botões com nome `Tirar foto`, `Enviar foto`, `Rosto simétrico`, `Sugerir pontos`, `Simular resultado`, `Nova foto`, `Trocar foto`, `Usar foto do paciente`; não existe `.symmetry` (painel de simetria) nem `input[type=file]` no planejamento; nenhum `.hotspot` num plano vazio.
    - `plano antigo com foto abre no rosto de referência`: plano semeado com `photo_id` de uma foto enviada e 2 pontos de testa → imagem do rosto de referência, 1 hotspot de testa com `7 U`, nenhuma nota de alteração não salva.
    - `ao salvar, o plano vai sem foto`: plano novo com um ponto, salvar, `GET /plans/<id>` devolve `photo_id: null`.
- [ ] **Step 2:** `npx playwright test e2e/planning.spec.js` → os novos falham.
- [ ] **Step 3: Implementar a remoção.** Remova estado e código de foto (`photo`, `camera`, `detect`, `getLandmarks`, `placeAutomatically`, `showPhoto`, `addPhoto`, `uploadPhoto`, `chooseModelFace`, `applyModelFace`, `suggestPoints`, `filePicker`, `DETECT_NOTE`, simulação e `SymmetryPanel`) e os imports que sobrarem. `save()` manda `photo_id: null` e não depende mais de `photo`. A dica da visão geral usa o texto exato dos Global Constraints.
- [ ] **Step 4:** `cd frontend && npm test && npm run build && npx playwright test` → tudo passa (suíte inteira, inclusive `smoke` e `auth`).
- [ ] **Step 5:** Commits separados: `refactor(planejamento): planejar só no rosto de referência`, `refactor(planejamento): retirar simulação e painel de simetria`, `test(e2e): planejamento sem foto`.

### Task 2: Ponto nasce do toque e repete o último tratamento

**Files:**
- Create: `frontend/src/planning/pointFlow.js`, `frontend/src/planning/pointFlow.check.mjs`, `frontend/src/planning/TreatmentPicker.jsx`
- Modify: `frontend/src/pages/PlanningStep.jsx`, `frontend/src/planning/FaceStage.jsx`, CSS do planejamento, `frontend/package.json` (`node src/planning/pointFlow.check.mjs` no `test`), `frontend/e2e/planning.spec.js`

**Interfaces:**
- Consumes: Tarefa 1 (rosto de referência sempre; `FaceStage` sem sugestões).
- Produces:
  - `pointFlow.newPoint({ x, y, zone, nextTreatment }) -> point`: `{ region: zone.region, side: zone.side, point_key: '', x, y, treatment, amount, pending }`; com `nextTreatment` nulo → `treatment: null, amount: 0, pending: true`; senão `treatment: nextTreatment, amount: treatmentOf(nextTreatment).initial, pending: false`.
  - `pointFlow.withTreatment(point, key) -> point`: define o tratamento, `pending: false`; se a unidade muda (ou o ponto era pendente) a quantidade vira `treatmentOf(key).initial`, senão mantém.
  - `pointFlow.hasPending(points) -> boolean`.
  - `pointFlow.nextLabel(key) -> string`: `Próximos pontos: Botox 2 U` (dose com `formatAmount`).
  - `TreatmentPicker({ value, onPick, title })`: grupo de botões dos `TREATMENTS` (cor, rótulo, unidade), `aria-pressed` no escolhido; `title` vira o rótulo do grupo.
  - Estado em `PlanningStep`: `nextTreatment` (string | null, começa `null` a cada carregamento da tela).
  - `FaceStage`: na região ampliada e fora de `readOnly`, qualquer toque no palco que não seja num `.pt` chama `onAddPoint(x, y)`; as props `adding` e `onIdleTap` saem.

- [ ] **Step 1: Check puro** (`pointFlow.check.mjs`, `node:assert/strict`)
  - `newPoint` sem tratamento → `pending: true`, `treatment: null`, `amount: 0`, `point_key: ''`, região e lado da zona.
  - `newPoint` com `botox` → `amount: 2`, `pending: false`; com `preenchimento` → `0.2`.
  - `withTreatment(pendente, 'botox')` → `amount 2`, `pending false`.
  - `withTreatment({treatment:'botox', amount: 6}, 'preenchimento')` → `amount 0.2` (unidade mudou).
  - `withTreatment({treatment:'preenchimento', amount: 0.5}, 'skinbooster')` → `amount 0.5` (mesma unidade).
  - `hasPending` verdadeiro/falso; `nextLabel('botox') === 'Próximos pontos: Botox 2 U'`, `nextLabel('preenchimento') === 'Próximos pontos: Preenchimento 0,2 ml'`.
- [ ] **Step 2: E2E do fluxo** (novos testes em `planning.spec.js`; remova o teste antigo "o tratamento escolhido sobre a imagem marca um ponto a cada toque" e o "tratamento sobre a imagem e clique na foto criam uma linha sem nome")
  - `primeiro toque cria ponto pendente e pergunta o tratamento`: plano vazio → toque perto do nariz amplia → toque dentro → 1 `.pt`, aparece `Qual tratamento neste ponto?`; botão `Salvar plano` mostra `Escolha o tratamento do ponto marcado antes de salvar.` e não grava (nenhum POST/PUT de plano).
  - `depois da escolha, novos toques repetem tratamento e dose`: escolhe Botox → ponto com `2 U`; mais 2 toques → 3 pontos com `2 U`; aparece `Próximos pontos: Botox 2 U`.
  - `trocar os próximos pontos`: toca no aviso, escolhe Preenchimento → próximo toque cria `0,2 ml`; os anteriores continuam Botox.
  - `trocar o tratamento de um ponto entre unidades usa a dose inicial`: ponto Botox com 6 U → troca para Preenchimento → `0,2 ml`.
  - `ponto pendente continua pendente ao trocar de região`: cria pendente, volta a "Todas as regiões", abre outra região → salvar continua bloqueado; remover o ponto pendente libera o salvar.
  - `plano aplicado não cria ponto ao tocar`: plano semeado e aplicado pela API → abrir a região e tocar → número de `.pt` não muda.
  - `salvar e recarregar`: 2 pontos Botox → salvar → recarregar → os 2 pontos voltam com `2 U` e `point_key` vazio.
- [ ] **Step 3:** `npm test` e `npx playwright test e2e/planning.spec.js` → os novos falham.
- [ ] **Step 4: Implementar.** `pointFlow.js`; `TreatmentPicker.jsx`; `PlanningStep`: `addPoint` usa `newPoint` e seleciona o ponto; o painel de baixo mostra o ponto selecionado com `TreatmentPicker` (pendente: com o título `Qual tratamento neste ponto?`), − quantidade +, remover; o aviso `nextLabel(nextTreatment)` aparece quando `nextTreatment` existe e abre um `TreatmentPicker` para trocar só os próximos; `save()` com `hasPending` mostra o texto de bloqueio e não chama a API. Ponto pendente aparece com cor neutra (`#8b8696`) e borda tracejada. A lista de pontos da região (`.prow`) mostra "Escolher tratamento" no ponto pendente. Use a skill `impeccable` para o painel de baixo, o seletor e os estados.
- [ ] **Step 5:** `cd frontend && npm test && npm run build && npx playwright test` → tudo passa.
- [ ] **Step 6: Navegador.** Com `agent-browser`, abra o app local (backend e frontend como no `playwright.config.js` ou `npm run dev`), percorra o fluxo em 1280×900 e 390×844 e salve capturas em `/tmp/plan_*.png`; olhe as capturas.
- [ ] **Step 7:** Commits separados: `feat(planejamento): lógica do ponto criado pelo toque`, `feat(planejamento): tocar cria o ponto e repete o último tratamento`, `test(e2e): fluxo de tocar e escolher o tratamento`.
