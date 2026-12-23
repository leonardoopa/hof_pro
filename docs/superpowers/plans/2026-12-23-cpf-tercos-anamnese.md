# Ajustes de CPF, terço completo, fossa piriforme e anamnese: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Cinco ajustes no HOF PRO: ordem das abas, CPF do paciente, preço fechado por terço com sugestão no orçamento, região fossa piriforme e perguntas pré-procedimento na anamnese.

**Architecture:** Backend Django (modelos e migrações em `backend/apps/*`) + FastAPI (`backend/api/routers`, `schemas*.py`); frontend React (`frontend/src`). Cada tarefa é um item do pedido, com migração própria quando mexe no banco, testes pytest em `backend/tests`, checks Node (`npm test`) para lógica pura nova e E2E Playwright para o fluxo na tela.

**Tech Stack:** Python 3.12, Django, FastAPI, Pydantic, pytest (PostgreSQL); React 19, Vite, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-23-cpf-tercos-anamnese-design.md`

## Global Constraints

- Branch `feat/ajustes-cpf-tercos-anamnese` (a partir de `origin/staging`). Commits separados por item, Conventional Commits em português, terminando com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Repositório público: nada de dado real em fixture.
- Produção em PostgreSQL: migrações reversíveis, sem perder dado. Tarefas rodam em sequência (migrações do app `clinical` nas Tarefas 3 e 5 não podem colidir).
- Testes: `cd backend && ../.venv/bin/python -m pytest -q` (veja `backend/pytest.ini`; o CI usa PostgreSQL — siga `.github/workflows/ci-cd.yml` se precisar subir um banco local, por exemplo `docker run -d --name hof-pg -e POSTGRES_PASSWORD=... -p 55432:5432 postgres:16`), `cd frontend && npm test && npm run build && npx playwright test`.
- Textos visíveis em português do Brasil. Textos exatos:
  - `CPF inválido.` · `Já existe um paciente com este CPF.` · `O CPF deste paciente já está em outro cadastro; confira antes de preencher.`
  - termo impresso: `Paciente: <nome> · CPF <000.000.000-00>` (sem CPF: como hoje)
  - opções de terço: `Terço superior completo`, `Terço médio completo`, `Terço inferior completo`
  - sugestão: `Trocar por "<Tratamento> — <Terço … completo>": <R$ total> (no lugar de <R$ somado>)`, botões `Trocar` e `Desfazer`; linha criada: descrição `<Tratamento> — <Terço … completo>`, quantidade `1`, unidade `terço`
  - fossa piriforme: rótulo `Fossa piriforme`, aviso `Preenchedor: risco vascular alto (artéria angular).`
  - seção da anamnese: `Avaliação pré-procedimento`
- Visual nos tokens do HOF PRO, revisado com a skill `impeccable`; funciona em 1280 px e 390 px.

## Review Focus

- Paciente antigo sem CPF editado em outro campo: salva sem erro de CPF (teste na Tarefa 2).
- CPF digitado com e sem pontuação é o mesmo CPF para a regra de duplicidade e para a busca (teste na Tarefa 2).
- Linha do orçamento editada à mão (quantidade ou descrição) continua contando para a sugestão; linha adicionada à mão não conta (teste na Tarefa 4).
- Versão antiga da anamnese já assinada continua com o mesmo hash depois da migração (teste na Tarefa 5).
- Anamnese salva antes das perguntas novas abre, mostra "Sem resposta" nelas e o histórico compara versões antigas e novas sem erro (teste na Tarefa 5).

---

### Task 1: Prontuário / Termos antes do Planejamento

**Files:**
- Modify: `frontend/src/pages/PatientWorkspace.jsx` (`STEPS`), e2e que dependam da ordem das abas.

- [ ] **Step 1:** E2E (em `frontend/e2e/smoke.spec.js` ou no arquivo onde as abas já são testadas): `as abas seguem a ordem do atendimento` — os textos das abas na ordem `Anamnese, Prontuário / Termos, Planejamento, Evolução, Resumo e Orientações, Intercorrências, Histórico`.
- [ ] **Step 2:** Rodar → falha.
- [ ] **Step 3:** Reordenar `STEPS`. Procurar outros lugares que assumem a ordem (números "1 Anamnese 2 Planejamento", redirecionamentos "próxima etapa", textos de ajuda) e ajustar.
- [ ] **Step 4:** `npm test && npm run build && npx playwright test` → passa.
- [ ] **Step 5:** Commit `feat(paciente): prontuário e termos antes do planejamento`.

### Task 2: CPF do paciente

**Files:**
- Create: `backend/apps/patients/cpf.py`, `backend/apps/patients/migrations/0005_patient_cpf.py`, `backend/tests/test_patient_cpf.py`, `frontend/src/pages/cpf.js`, `frontend/src/pages/cpf.check.mjs`, `frontend/src/pages/PatientDataModal.jsx` (cadastro e edição reutilizáveis)
- Modify: `backend/apps/patients/models.py`, `backend/api/schemas.py` (`PatientIn`, `PatientPatch`, `PatientOut`), `backend/api/routers/patients.py` (criar, editar, listar com busca, ocultar, mostrar), `backend/api/routers/consent.py` (termo impresso), `frontend/src/pages/PatientsPage.jsx` (cadastro), `frontend/src/pages/PatientWorkspace.jsx` (botão "Editar dados"), `frontend/package.json` (`node src/pages/cpf.check.mjs` no `test`), e2e.

**Interfaces:**
- Produces:
  - `cpf.normalize_cpf(value: str) -> str` (só dígitos), `cpf.is_valid_cpf(digits: str) -> bool` (11 dígitos, dígitos verificadores, rejeita os 10 repetidos), `cpf.format_cpf(digits: str) -> str` (`000.000.000-00`; vazio → vazio).
  - `Patient.cpf = CharField(max_length=11, blank=True, default="")` + `UniqueConstraint(fields=["owner", "cpf"], condition=~Q(cpf=""), name="uniq_patient_cpf_per_owner")`; `PatientHiddenData.cpf` igual (sem restrição).
  - API: `cpf: str = ""` em `PatientIn`/`PatientPatch` (aceita pontuação; normaliza; inválido → 422 `CPF inválido.`; duplicado → 422 `Já existe um paciente com este CPF.`); `PatientOut.cpf: str` (dígitos) e `PatientOut.warnings: list[str] = []`.
  - Busca `GET /patients?q=` também casa por CPF quando `q` normalizado tem 3+ dígitos (prefixo ou igual).
  - Ocultar copia e limpa `cpf`; mostrar devolve `cpf` se nenhum outro paciente da mesma profissional o tem, senão devolve vazio e `warnings` com a mensagem exata.
  - Front: `formatCpf(digits)`, `maskCpf(text)` (formata enquanto digita, máx. 14 caracteres), `isValidCpf(text)`, `onlyDigits(text)` em `frontend/src/pages/cpf.js`.
  - Auditoria: nenhum registro de auditoria grava o CPF em texto.

- [ ] **Step 1: Testes backend** (`test_patient_cpf.py`)
  - `test_normaliza_valida_formata`: `529.982.247-25` válido; `529.982.247-24` inválido; `111.111.111-11` inválido; `format_cpf("52998224725") == "529.982.247-25"`.
  - `test_cria_com_cpf_pontuado_guarda_digitos`; `test_cpf_invalido_422_mensagem`; `test_duplicado_mesma_profissional_422` (um com pontuação e outro sem); `test_mesmo_cpf_outra_profissional_ok`.
  - `test_paciente_antigo_sem_cpf_edita_telefone` (PATCH só `phone` → 200).
  - `test_busca_por_cpf_com_e_sem_pontuacao`; `test_paciente_oculto_nao_aparece_na_busca_por_cpf`.
  - `test_ocultar_limpa_e_mostrar_devolve_cpf`; `test_mostrar_com_cpf_tomado_devolve_sem_cpf_e_aviso` (mensagem exata).
  - `test_termo_impresso_mostra_cpf` e sem CPF continua `Paciente: <nome>`.
  - `test_auditoria_nao_grava_cpf` (nenhum `AccessLog` contém os 11 dígitos).
- [ ] **Step 2: Check front** (`cpf.check.mjs`): `maskCpf('52998224725') === '529.982.247-25'`, `maskCpf('5299') === '529.9'`, `isValidCpf('529.982.247-25')`, `!isValidCpf('111.111.111-11')`.
- [ ] **Step 3:** Rodar → falham.
- [ ] **Step 4: Implementar backend e front.** `PatientDataModal` serve para cadastrar (lista de pacientes) e editar (novo botão `Editar dados` no cabeçalho do paciente), campos: nome, nascimento, telefone, e-mail, CPF (com máscara, `inputMode="numeric"`, erro em linha `CPF inválido.` antes de enviar). CPF formatado aparece nos dados do paciente no cabeçalho quando houver.
- [ ] **Step 5: E2E:** cadastrar paciente com CPF válido → aparece formatado; CPF inválido mostra `CPF inválido.` e não salva; editar paciente antigo e incluir CPF; buscar pelo CPF na lista.
- [ ] **Step 6:** Suites completas → passa.
- [ ] **Step 7:** Commits `feat(paciente): CPF no cadastro com validação`, `feat(paciente): editar dados do paciente`, `feat(termos): CPF no termo impresso`.

### Task 3: Fossa piriforme

**Files:**
- Create: `backend/apps/clinical/migrations/0009_fossa_piriforme.py`
- Modify: `backend/apps/clinical/models.py` (`Region`), `backend/api/schemas.py` (`RegionKey`), `frontend/src/planning/regions.js`, `frontend/src/planning/template.js` e `frontend/src/planning/modelFace.js` (`MODEL_TEMPLATE`: âncora D e E), checks e e2e que contam regiões/hotspots, `backend/tests` que listem regiões.

**Interfaces:**
- Produces: região `fossa_piriforme` (`Fossa piriforme`), grupo `medio`, `bilateral: true`, `points: { fossa: 'Fossa piriforme' }`, `risk` exato dos Global Constraints, posicionada na lista logo depois de `nasolabial`.

- [ ] **Step 1: Testes:** pytest `test_plano_aceita_fossa_piriforme` (salva ponto `fossa_piriforme` e devolve); orçamento do plano gera linha `Preenchimento — Fossa piriforme`. Checks/e2e: contagens de regiões 19 → 20 e de hotspots/âncoras 33 → 35; tocar na base da asa do nariz (visão geral) abre `Fossa piriforme` do lado certo; tocar no centro do nariz continua abrindo `Nariz`, e no sulco continua `Nasolabial`.
- [ ] **Step 2:** Rodar → falham.
- [ ] **Step 3: Implementar.** Âncoras no rosto de referência: base da asa do nariz de cada lado (no `template.js`, a partir dos índices `ala`/`alaTop` do `SIDES`, um pouco para fora e para baixo da asa); gravar as duas linhas novas em `MODEL_TEMPLATE` (D e E) com as coordenadas calculadas, como diz o comentário do `modelFace.js`. Conferir no navegador que a âncora não "rouba" o toque de Nariz e Nasolabial.
- [ ] **Step 4:** Suites completas → passa.
- [ ] **Step 5:** Commit `feat(regioes): fossa piriforme no terço médio`.

### Task 4: Preço fechado por terço completo

**Files:**
- Create: `backend/apps/finance/migrations/<próximo>_terco_completo.py`, `frontend/src/finance/tercos.js`, `frontend/src/finance/tercos.check.mjs`
- Modify: `backend/apps/finance/models.py` (`PriceItem`, `BudgetItem`), `backend/api/schemas_finance.py`, `backend/api/routers/finance.py`, `frontend/src/finance/PricesTab.jsx`, `frontend/src/finance/BudgetModal.jsx`, `frontend/package.json` (`node src/finance/tercos.check.mjs`), `backend/tests/test_finance.py`, e2e.

**Interfaces:**
- Consumes: `REGIONS`/`GROUPS` de `regions.js` (inclui `fossa_piriforme`, Tarefa 3).
- Produces:
  - `PriceItem.pricing` (`"unidade"` padrão | `"terco"`), `PriceItem.group` (`"superior" | "medio" | "inferior"`, nulo para `unidade`). Regra: `terco` exige `group` e `region` nula; `unidade` exige `group` nulo. Um ativo por (owner, treatment, group) para `terco` (mesma mensagem de conflito usada hoje para preço repetido).
  - `BudgetItem.treatment`, `BudgetItem.region`, `BudgetItem.group`: `CharField(blank=True, default="")`. `budgets/from-plan` preenche `treatment` e `region` em cada linha. `ItemIn`/`ItemOut` levam os três (opcionais) e o PUT os preserva.
  - `PriceItemIn/Patch/Out` com `pricing` e `group`; violação → 422 `Preço de terço completo precisa do terço e não leva região.`
  - Front `tercos.js`:
    - `THIRD_LABEL = { superior: 'Terço superior completo', medio: 'Terço médio completo', inferior: 'Terço inferior completo' }`
    - `suggestThirds(rows, prices, regions) -> Array<{ treatment, group, label, priceCents, replacedCents, rowKeys }>`: para cada (treatment, group) com preço `terco` ativo e linhas com `treatment` igual e `region` em 2+ regiões distintas daquele grupo, sem linha de terço completo já presente para o par.
    - `applyThird(rows, suggestion, treatmentLabel) -> rows` (tira as linhas `rowKeys`, põe a linha de terço completo na posição da primeira) e `undoThird(rows, previousRows) -> rows`.

- [ ] **Step 1: Testes backend:** `test_preco_terco_valida_regras` (terço sem grupo 422; terço com região 422; unidade com grupo 422); `test_um_terco_ativo_por_tratamento_e_terco`; `test_from_plan_linhas_com_tratamento_e_regiao`; `test_put_preserva_tratamento_regiao_grupo`; `test_preco_terco_nao_entra_no_calculo_por_unidade` (o orçamento do plano continua por unidade).
- [ ] **Step 2: Check** (`tercos.check.mjs`): plano com Botox em testa (10 U), glabela (20 U), periorbital (12 U) a R$ 25/U e terço superior completo R$ 1.200 → 1 sugestão com `priceCents 120000`, `replacedCents 105000`; Botox só na glabela → nenhuma; preço de terço inativo → nenhuma; linha manual sem `treatment` não conta; linha editada (quantidade) mas com `treatment`/`region` conta; depois de `applyThird` não sugere de novo; `undoThird` devolve as linhas exatas.
- [ ] **Step 3:** Rodar → falham.
- [ ] **Step 4: Implementar.** Cadastro de preço: no seletor de região, primeira opção de cada grupo (menos Pescoço) é o terço completo (valor `terco:<grupo>`); com ela, o rótulo do valor vira `Preço do terço completo (R$)` e o nome sugerido `<Tratamento> — Terço … completo`. Lista de preços: região mostra o rótulo do terço completo e o valor sem "/U". Orçamento em rascunho: acima das linhas, um aviso por sugestão com o texto exato e o botão `Trocar`; depois de trocar, `Desfazer` enquanto o modal estiver aberto. Use a skill `impeccable` para o aviso de sugestão.
- [ ] **Step 5: E2E:** cadastrar `Botox — Terço superior completo` R$ 1.200; plano com Botox em testa, glabela e pés de galinha; gerar orçamento → aparece a sugestão com os valores; `Trocar` → uma linha `Botox — Terço superior completo` 1 terço R$ 1.200, total confere; `Desfazer` → 3 linhas de volta; salvar com a troca e reabrir → a linha de terço continua e não há sugestão.
- [ ] **Step 6:** Suites completas → passa.
- [ ] **Step 7:** Commits `feat(financeiro): preço fechado por terço completo`, `feat(orcamento): sugestão de trocar pelo terço completo`.

### Task 5: Anamnese — Avaliação pré-procedimento

**Files:**
- Create: `backend/apps/clinical/migrations/0010_anamnese_tipos_de_pergunta.py` (esquema) e `0011_perguntas_pre_procedimento.py` (dados), `backend/tests/test_anamnesis_pre_procedure.py`
- Modify: `backend/apps/clinical/models.py` (`AnamnesisQuestion`, `AnamnesisAnswer`, `AnamnesisVersionAnswer`, `record_version`, `anamnesis_hash`), `backend/api/schemas.py` (anamnese), `backend/api/routers/anamnesis.py`, `frontend/src/pages/AnamnesisStep.jsx`, `frontend/src/pages/AnamnesisHistory.jsx`, `frontend/src/pages/anamnesisVersions.js` + `anamnesisVersions.check.mjs`, e2e (`anamnesis-signature.spec.js` e o que testar a anamnese).

**Interfaces:**
- Produces:
  - `AnamnesisQuestion.kind` (`sim_nao` padrão | `texto` | `escolha_unica` | `escolha_multipla`), `options: JSONField(default=list)`, `section` (`saude` padrão | `pre_procedimento`).
  - `AnamnesisAnswer` e `AnamnesisVersionAnswer`: `answer` passa a aceitar nulo (só `sim_nao` usa), `detail` até 2000 caracteres, `choices: JSONField(default=list)`; `AnamnesisVersionAnswer` ganha `question_kind` (padrão `sim_nao`) e `options` (cópia das opções no momento).
  - API: `QuestionOut` com `kind`, `options`, `section`; `AnswerIn {question_id, answer: bool | None = None, detail: str = "" (≤2000), choices: list[str] = []}`; validação por tipo — `sim_nao`: regra atual; `texto`: só `detail`; `escolha_unica`: no máximo 1 opção válida; `escolha_multipla`: opções válidas sem repetição; opção fora da lista → 422 `Opção inválida em: <pergunta>`. Resposta vazia de pergunta pré-procedimento não é gravada.
  - `anamnesis_hash`: para `sim_nao`, a linha continua exatamente `f"{text}|{'Sim' if answer else 'Não'}|{detail}"`; para os outros tipos `f"{text}|{kind}|{detail}|{';'.join(choices)}"`.
  - Perguntas semeadas (seção `pre_procedimento`, ordem 1–5, chaves): `queixa_principal` (texto, "Qual a sua queixa principal?"), `expectativas` (texto, "Quais são suas expectativas em relação ao procedimento?"), `tratamento_estetico_anterior` (sim_nao, "Já realizou algum tratamento estético anteriormente?", detalhe "Se sim, qual?"), `o_que_melhorar` (escolha_multipla, "O que você gostaria de melhorar?", ["Volume", "Contorno", "Hidratação"]), `resultado_desejado` (escolha_unica, "Qual resultado você deseja?", ["Muito natural", "Natural, mas perceptível", "Mais volumoso e definido"]). Reversível.
  - Front `anamnesisVersions.js`: `answerText(a)` cobre os tipos (`Sim: …`/`Não`; texto; opções separadas por `, `; `Sem resposta`).

- [ ] **Step 1: Testes backend:** `test_perguntas_novas_semeadas_em_ordem`; `test_salva_texto_e_escolhas`; `test_escolha_unica_com_duas_opcoes_422`; `test_opcao_fora_da_lista_422_mensagem`; `test_resposta_vazia_nao_grava`; `test_versao_guarda_tipo_opcoes_e_escolhas`; `test_hash_de_versao_antiga_assinada_nao_muda` (versão `sim_nao` assinada antes: recalcular o hash depois da migração dá o mesmo valor guardado); `test_assinatura_de_versao_nova_inclui_respostas_novas` (mudar uma escolha muda o hash).
- [ ] **Step 2: Check** (`anamnesisVersions.check.mjs`): linhas para texto, escolha múltipla (`Volume, Contorno`), escolha única e não respondida (`Sem resposta`); comparação entre versão antiga (só sim/não) e nova não quebra.
- [ ] **Step 3:** Rodar → falham.
- [ ] **Step 4: Implementar.** Tela: seção `Avaliação pré-procedimento` antes das perguntas de saúde; texto em `textarea`; escolha única em botões de opção; múltipla em caixas de seleção; opcional. Histórico mostra as respostas novas. Use a skill `impeccable` para a seção nova.
- [ ] **Step 5: E2E:** preencher a seção, salvar, recarregar (respostas voltam), histórico mostra a versão com as respostas novas, assinatura continua funcionando.
- [ ] **Step 6:** Suites completas → passa; agent-browser em 1280 e 390 px nas telas de anamnese, cadastro de paciente e orçamento (capturas em `/tmp/ajustes_*.png`, olhar).
- [ ] **Step 7:** Commits `feat(anamnese): tipos de pergunta e respostas por opção`, `feat(anamnese): avaliação pré-procedimento`.
