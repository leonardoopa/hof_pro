# Renovação visual e painel do dia: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Deixar o HOF PRO mais bonito e útil no minuto antes do atendimento, com a tela Hoje e os recursos escolhidos na pesquisa.

**Architecture:** Lógica derivada em módulos `backend/api/*_logic.py` e rotas novas finas em `backend/api/routers`; no
front, componentes por assunto (`today/`, `components/`, `charts/`, `evolution/`) e tokens únicos em `styles/tokens.css`.
Sem migração de banco.

**Tech Stack:** Django 5, FastAPI, pytest; React 19, Vite 8, lucide-react, Playwright. Nenhuma dependência nova.

**Spec:** `docs/superpowers/specs/2026-12-23-renovacao-visual-e-painel-design.md`

## Global Constraints

- Branch `feat/renovacao-visual-e-painel`, a partir de `origin/staging`. Um commit por tarefa, Conventional Commits em
  português, com `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. Repositório público: nenhum dado real.
- Nada se apaga (sem rota DELETE). Paciente com dados ocultos: `Dados ocultos`, sem telefone, sem texto livre, sem mapa.
- Dinheiro em centavos inteiros. Toxina em U, o resto em ml. Nenhuma sugestão de dose.
- Nada de foto ou dado de paciente para serviço externo. Fontes servidas pelo próprio site.
- Contraste AA nos dois temas, foco visível, alvo de toque de 44 px no celular, `prefers-reduced-motion`.
- Proibido: sobretítulo acima de título, barra colorida na lateral de caixa arredondada, texto em degradê, cartão dentro
  de cartão, emoji como ícone, fonte abaixo de 12 px.

## Review Focus

- Dia sem nenhum agendamento e conta sem nenhum paciente: a tela Hoje mostra o que fazer, não uma área vazia (Tarefa 5).
- Agendamento de paciente novo (só nome e telefone): sem ficha, sem alerta, com "Cadastrar como paciente" (Tarefa 5).
- Anamnese ausente não pode aparecer como "sem alertas" (Tarefa 4).
- Autorização de imagem revogada depois de aberta a tela: o servidor recusa na hora de gerar (Tarefa 8).
- Plano antigo feito sobre a foto do paciente: os pontos caem na região certa do rosto em traço, não na coordenada da foto (Tarefa 6).

---

### Task 1: Base visual

**Files:** Create `frontend/src/assets/fonts/{figtree,jost}.woff2` e licenças OFL, `frontend/src/styles/fonts.css`, `frontend/src/components/LineFace.jsx`, `frontend/src/planning/faceMap.js`, `faceMap.check.mjs`, `lineFace.check.mjs`. Modify `tokens.css`, `base.css`, `index.html`, `main.jsx`, `planning/regions.js` (cores por variável CSS), `reference-face.jpg` (retoque das emendas).

**Interfaces — Produces:**
- `LINE_FACE`, `LINE_FACE_BOX`, `smooth(points, closed)` em `planning/lineFace.js`.
- `faceMapPoints(plan) -> [{x, y, treatment, amount}]` em `planning/faceMap.js`: com `plan.photo_id`, a posição vem do template do rosto de referência por região, ponto e lado; sem foto, vale a do plano.
- `<LineFace points mini title className animate />`; cor do ponto por `treatmentColor(key) -> 'var(--t-…)'`.

- [ ] Check: olhos e boca do traço ficam a no máximo 3 px dos pontos do MediaPipe; `faceMapPoints` de plano com foto devolve a posição do template e sem foto devolve a do plano.
- [ ] Implementar, `npm test`, capturas nos dois temas, commit.

### Task 2: Casca e navegação

**Files:** Create `backend/api/routers/today.py` (`GET /api/nav-counts`), `frontend/src/components/{Rail,TabBar,UserMenu,Sheet}.jsx`, `styles/shell.css`. Modify `AppLayout.jsx`, `App.jsx`, `api/client.js`.

**Interfaces — Produces:** `GET /api/nav-counts -> {returns_overdue, pending_high, lots_alert}`; rota inicial `/hoje`.

- [ ] pytest `test_nav_counts_only_owner`; Playwright `navegação no celular mostra o nome de cada item`.
- [ ] Implementar, rodar, commit.

### Task 3: Entrar e criar conta

**Files:** Modify `pages/AuthPage.jsx`; create `styles/auth.css`.

- [ ] Playwright existente de `auth.spec.js` continua passando; rosto decorativo com `aria-hidden`.
- [ ] Implementar, capturas, commit.

### Task 4: Alertas clínicos e ficha com estado

**Files:** Create `backend/api/alerts_logic.py`, `backend/api/overview_logic.py`, `backend/tests/test_overview.py`, `frontend/src/components/ClinicalAlerts.jsx`, `styles/patient.css`. Modify `routers/patients.py`, `PatientWorkspace.jsx`, `pages/age.js` (novo, com `ageFrom`), `PatientsPage.jsx`.

**Interfaces — Produces:**
- `alerts_for(patient_ids: list[int]) -> dict[int, list[Alert]]`, `Alert = {key, label, detail, level}` com `level` em `alergia | atencao`; paciente sem anamnese não tem chave no dicionário.
- `GET /api/patients/{id}/overview -> {anamnesis: 'ausente'|'sem_assinatura'|'assinada', anamnesis_at, alerts, terms_missing: [str], plan: {...}|null, last_application: {...}|null, next_appointment: {...}|null, open_events: int, photos: int}`.
- `ageFrom(isoDate, today=new Date())` por ano, mês e dia locais.

- [ ] pytest: ordem dos alertas; `fumante` fora; ausente diferente de lista vazia; oculto sem `detail`; paciente de outro dono dá 404. Check: aniversário hoje conta o ano novo só no dia.
- [ ] Implementar, commit.

### Task 5: Hoje

**Files:** Create `backend/api/today_logic.py`, `backend/tests/test_today.py`, `frontend/src/today/{TodayPage,QueueList,VisitPanel,TaskPanel}.jsx`, `today/queue.js`, `today/queue.check.mjs`, `today/confirm.js`, `styles/today.css`, `frontend/e2e/today.spec.js`. Modify `routers/today.py`, `App.jsx`.

**Interfaces — Produces:**
- `GET /api/today -> {date, visits: [Visit], next_day: {date, visits}|null, reviews: [Review], returns: {count, items}, pending: {count, items}, lots: {expired, expiring}, open_balance: {cents, budgets, items}}`.
- `Visit = {id, starts_at, ends_at, kind, status, notes, patient_id, name, phone, age, hidden, overview|null}` com `overview` igual ao da Tarefa 4.
- `pickCurrent(visits, now) -> id|null`; `confirmMessage({name, starts_at}, today) -> string`.

- [ ] pytest: só do dono; cancelado fora; paciente oculto sem nome, telefone, detalhe e mapa; lead sem overview; janela da revisão (11, 12, 30 e 31 dias; com agendamento futuro; com retorno realizado); leitura auditada; número de consultas não cresce com o número de atendimentos.
- [ ] Check de `pickCurrent` (antes, durante, entre e depois dos atendimentos) e de `confirmMessage` (não cita o procedimento).
- [ ] Playwright: dia vazio, lead, abrir item, marcar como confirmado, celular.
- [ ] Implementar, commit.

### Task 6: Sessões anteriores no planejamento

**Files:** Modify `routers/plans.py` (`PlanSummaryOut.points`), `schemas.py`, `PlanningStep.jsx`, `FaceStage.jsx` (`ghost`), `planning.css`; create `planning/SessionsPanel.jsx`, `e2e/planning-sessions.spec.js`.

- [ ] Playwright: usar pontos de uma sessão cria rascunho com os mesmos pontos e sem lote; "Ver por baixo" liga e desliga; paciente com uma sessão só.
- [ ] Barra do planejamento no celular: rosto visível na primeira tela a 390 x 844.
- [ ] Implementar, commit.

### Task 7: Meu perfil

**Files:** Modify `routers/auth.py` (`PATCH /auth/me`), `schemas.py`, `AuthContext.jsx`; create `components/ProfileModal.jsx`, `tests/test_profile.py`.

- [ ] pytest: altera nome, título e CRO; não aceita e-mail; nome curto dá 422. Playwright: o nome novo aparece no menu.
- [ ] Implementar, commit.

### Task 8: Arte de antes e depois

**Files:** Create `evolution/{ShareArt.jsx,shareLayout.js,shareLayout.check.mjs}`, `tests/test_image_export.py`, `e2e/share-art.spec.js`; modify `routers/consent.py`, `EvolutionPage.jsx`, `evolution.css`.

**Interfaces — Produces:** `POST /api/patients/{id}/image-exports {before_photo_id, after_photo_id, format} -> 201 {credit: string}`; 409 sem autorização válida (`O paciente não tem autorização de uso de imagem válida.`), 409 sem nome ou CRO (`Preencha seu nome e o registro no CRO em Meu perfil.`), 404 foto de outro.

- [ ] pytest: os quatro casos, revogação depois de assinar e registro na auditoria.
- [ ] Check do layout: rodapé com crédito dentro da imagem nos três formatos.
- [ ] Implementar, commit.

### Task 9: Busca rápida

**Files:** Create `components/QuickSearch.jsx`, `components/quickSearch.js`, `quickSearch.check.mjs`, `e2e/quick-search.spec.js`.

- [ ] Playwright: ⌘K ou Ctrl+K abre, digitar parte do nome e Enter abre a ficha, Esc fecha e devolve o foco.
- [ ] Implementar, commit.

### Task 10: Agenda de dia e semana

**Files:** Modify `AgendaPage.jsx`, `agenda.css`; create `pages/agendaView.js`, `agendaView.check.mjs`.

- [ ] Check: posição da linha do agora; Playwright: no celular abre em dia, no computador em semana; WhatsApp de confirmação.
- [ ] Implementar, commit.

### Task 11: Relatórios

**Files:** Create `charts/{Columns,FaceBubbles}.jsx`, `charts/scale.js`, `scale.check.mjs`, `tests/test_reports_overview.py`; modify `routers/reports.py`, `ReportsPage.jsx`, `reports.css`.

**Interfaces — Produces:** `GET /api/reports/overview?month=AAAA-MM&months=6 -> {months: [{month, patients, applications, received_cents}], regions: [{region, treatment, applications}]}`.

- [ ] pytest: mês sem dado vem com zero; só do dono; oculto fora de `patients`. Check da escala com máximo zero.
- [ ] Implementar com tabela ao lado de cada gráfico, commit.

### Task 12: Ficha completa e app instalável

**Files:** Create `pages/RecordPage.jsx`, `styles/record.css`, `public/manifest.webmanifest`, `public/icons/*`; modify `App.jsx`, `index.html`, `Caddyfile` se preciso.

- [ ] Playwright: a ficha mostra anamnese, sessões com mapa, termos e rastreabilidade; paciente oculto sai mascarado; manifesto responde com nome e ícones.
- [ ] Implementar, commit.

### Task 13: Acabamento das outras telas

**Files:** Modify Pacientes, Retornos, Pendências, Estoque, Financeiro, Prontuário, Resumo, Intercorrências, Histórico e seus CSS.

- [ ] Tabelas viram linhas legíveis abaixo de 700 px; nenhum rolamento lateral da página a 390 px; capturas nos dois temas.
- [ ] Implementar, commit.

### Task 14: Fechamento

- [ ] Suítes completas (SQLite, PostgreSQL, `npm test`, build, Playwright), detector do impeccable, revisão final, `DESIGN.md`, README, instruções de teste.
