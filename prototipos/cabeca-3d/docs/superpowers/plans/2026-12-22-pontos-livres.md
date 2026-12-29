# Pontos livres na cabeça 3D: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Posicionar na cabeça 3D os pontos sem nome que a profissional clica na foto de referência do HOF PRO.

**Architecture:** Módulo puro `reference.py` faz a triangulação dos 75 pares e a interpolação (testável sem Blender).
`plan.match_points` deixa de descartar ponto livre em plano sem foto e marca `free=True`. A chave 3D de cada ponto sai
de `plan.key3d(p)`; `scene` e `shapes` passam a usá-la. `build_scene` calcula a posição 3D dos pontos livres com
`head.bake_points` e junta ao dicionário de pontos 3D.

**Tech Stack:** o mesmo do protótipo (Python puro + pytest, Blender 5.3.1, viewer estático, agent-browser).

**Spec:** `docs/superpowers/specs/2026-12-22-pontos-livres-design.md` (e o spec original `2026-12-22-cabeca-3d-plano-hof-design.md`).

## Global Constraints

- Repositório `~/Desktop/dev/hof_pro_3d`, branch `feat/cabeca-3d`. Nunca alterar o HOF PRO.
- Textos em português do Brasil. Aviso fixo da página inalterado.
- Manifest: só acréscimos compatíveis; `point_key` de ponto livre continua `""`; `label` de ponto livre é
  exatamente `Ponto livre · <region_label>` (ex.: `Ponto livre · Glabela`).
- Código de aviso novo: `ponto_livre_em_foto`, mensagem exata
  `Ponto livre em foto de paciente: só o rosto de referência é suportado.`
- O código de aviso `ponto_sem_nome` deixa de existir.
- Commits Conventional Commits terminando com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

- Ponto livre fora da área dos 75 pares (borda da testa, pescoço): posição plausível, nunca NaN nem fora da cabeça (teste na Tarefa 1 e 2).
- Ponto livre exatamente sobre um vértice ou aresta da triangulação: sem divisão por zero (teste na Tarefa 1).
- Dois pontos livres no mesmo lugar: dois marcadores, efeitos somados com teto (teste na Tarefa 2).
- Plano misto (pontos com nome e livres): os dois tipos aparecem (teste na Tarefa 2).
- Plano com foto e só pontos livres: cena monta com 0 pontos e avisos, sem erro (teste na Tarefa 2).

---

### Task 1: Triangulação, interpolação e casamento de pontos livres (puro)

**Files:**
- Create: `src/hof3d/reference.py`, `tests/test_reference.py`, `plans/livre-demo.json`, `plans/tests/livre_em_foto.json`, `plans/tests/misto.json`
- Modify: `src/hof3d/plan.py`, `tests/test_plan.py`

**Interfaces:**
- Produces:
  - `reference.model_template(path=None) -> list[dict]`: linhas do `MODEL_TEMPLATE` de `vendor/hof_pro/modelFace.js` como `{"region","side","point_key","x","y"}` (75).
  - `reference.Pairs`: dataclass com `src: list[tuple[float,float]]` (imagem de referência) e `dst: list[tuple[float,float]]` (template canônico 2D, `templates/canonical-2d.json`), casados por `(region, side, point_key)`.
  - `reference.load_pairs() -> Pairs`.
  - `reference.delaunay(points: list[tuple[float,float]]) -> list[tuple[int,int,int]]`: Bowyer-Watson puro.
  - `reference.to_canonical(x: float, y: float, pairs: Pairs, triangles) -> tuple[float, float]`: baricêntrica no triângulo que contém o ponto; fora de todos, usa o triângulo de centroide mais próximo e extrapola com as mesmas coordenadas baricêntricas.
  - `plan.PlanPoint` ganha `free: bool = False` (último campo, com padrão).
  - `plan.key3d(p: PlanPoint) -> tuple[str, str, str]`: `(region, side, point_key)` se `not p.free`; senão `(region, side, f"#livre{p.index}")`.
  - `plan.match_points(...)`: `point_key` vazio e `plan.get("photo_id") is None` → `PlanPoint(..., point_key="", free=True)`; `point_key` vazio e `photo_id` presente → aviso `ponto_livre_em_foto` (mensagem exata dos Global Constraints) e descarta. Tratamento desconhecido vale igual para ponto livre.

`plans/livre-demo.json`: `PlanOut` com `photo_id: null`, `title: "Demonstração com pontos livres"`, 12 pontos com `point_key: ""`, coordenadas plausíveis no rosto de referência (use as do `MODEL_TEMPLATE` como guia, deslocadas alguns milésimos, para não coincidir exatamente): botox glabela 3 (4 U), testa 3 (2 U), periorbital D e E 1 cada (2 U); preenchimento lábio superior e inferior (0,5 ml), malar D e E (0,3 ml).

- [ ] **Step 1: Testes** (`tests/test_reference.py`, `tests/test_plan.py`)
  - `test_model_template_75`: 75 linhas, `procero` em (0.4966, 0.455).
  - `test_pares_75`: `load_pairs()` com 75 pares.
  - `test_delaunay_quadrado`: 4 cantos de um quadrado → 2 triângulos que cobrem a área (soma das áreas = 1).
  - `test_delaunay_pares_cobre`: triangulação dos 75 pontos de origem; todo ponto de origem é vértice de pelo menos um triângulo; nenhum triângulo degenerado (área > 1e-9).
  - `test_interpola_identidade_nos_pares`: para cada par, `to_canonical(src)` fica a menos de 1e-6 do `dst`.
  - `test_ponto_em_aresta`: ponto médio entre dois vértices de um triângulo dá o ponto médio dos `dst` (sem erro).
  - `test_fora_da_area_finito`: (0.5, 0.05) e (0.5, 0.98) dão números finitos.
  - `test_livre_sem_foto_vira_free`: `livre-demo` → 12 casados, todos `free`, 0 avisos.
  - `test_livre_em_foto_avisa`: `livre_em_foto.json` (`photo_id: 7`, 2 pontos livres) → 0 casados, 2 avisos `ponto_livre_em_foto` com a mensagem exata.
  - `test_misto`: `misto.json` (2 com nome, 2 livres, sem foto) → 4 casados, 2 `free`.
  - `test_key3d`: livre com índice 3 → `(region, side, "#livre3")`; com nome → chave original.
  - Remova/adapte o teste de `ponto_sem_nome` existente (o código deixa de existir).
- [ ] **Step 2:** `make test-py` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `make test-py` → PASS.
- [ ] **Step 5:** Commit `feat: casar pontos livres do rosto de referência`.

### Task 2: Posição 3D dos pontos livres, cena, página e documentação

**Files:**
- Modify: `src/hof3d/scene.py`, `src/hof3d/shapes.py`, `src/hof3d/render.py` (label), `Makefile` (`build` aceita `PLANO ?= reference-demo`, gera `out/$(PLANO)`; atenção: `PLANO` já existe no alvo `test-viewer` com padrão `fixtures/demo` — use uma variável nova `PLANO_BUILD ?= reference-demo`), `viewer/fixtures/make_fixture.py` + `viewer/fixtures/demo/manifest.json` (um ponto livre), `viewer/tests/e2e.sh`, `COMO_USAR.md`, `README.md`
- Create: `tests_blender/test_livres.py`

**Interfaces:**
- Consumes: Tarefa 1 (`reference.*`, `plan.key3d`, `PlanPoint.free`); `head.bake_points(obj, points2d, image_map)` e `geometry.canonical_image_map()` (já existem; leia as assinaturas).
- Produces:
  - `scene.locate_free_points(obj, points) -> dict[tuple, dict]`: para cada `p.free`, `reference.to_canonical` → `head.bake_points` → `{key3d(p): {"position","normal"}}`.
  - Em `build_scene`, o dicionário de pontos 3D é o do template mais o de `locate_free_points`; toda busca por ponto em `scene`, `shapes` e `render` usa `plan.key3d(p)`.
  - Manifest: `label` do ponto livre = `Ponto livre · <region_label>`.

- [ ] **Step 1: Testes** (`tests_blender/test_livres.py`)
  - `test_livre_no_lugar_do_sugerido`: plano em memória com ponto livre nas coordenadas de `MODEL_TEMPLATE` de `glabela.C.procero`, `malar.D.lateral` e `boca.C.comissura_e` → posição 3D a até 0,3 cm das de `canonical-3d.json`.
  - `test_livre_lado_d_na_esquerda`: `build_scene(livre-demo)` + `render_all(video=False)`; no manifest, pontos livres com `side == "D"` têm `screen["antes_frente.png"].x < 0.5`; 12 pontos, `warnings == []`, `label` começa com `Ponto livre · `.
  - `test_livre_fora_da_area`: ponto livre em (0.5, 0.05) e (0.5, 0.98) → posição finita, a menos de 0,05 cm da superfície.
  - `test_livre_duplicado`: dois livres iguais com 200 ml → 2 marcadores, deslocamento máximo de `volume` ≤ 0,6 cm.
  - `test_misto_e_foto`: `misto.json` → 4 marcadores; `livre_em_foto.json` → 0 marcadores, 2 avisos, sem exceção.
  - `test_toxina_em_livre`: ponto livre de botox 4 U sobre o prócero reduz `franzir_depois` perto dele (≤ 50% de `franzir`).
- [ ] **Step 2:** `make test-blender FILTRO=test_livres` → FAIL.
- [ ] **Step 3:** Implementar; `make build PLANO_BUILD=livre-demo` gera `out/livre-demo/`.
- [ ] **Step 4:** `make test-py && make test-blender` → PASS.
- [ ] **Step 5: Página.** Fixture com um ponto livre (`point_key: ""`, `label: "Ponto livre · Glabela"`); e2e confere que a lista mostra `Ponto livre · Glabela` e que o `title` do marcador começa com `Ponto livre · Glabela · `. Rodar `make test-viewer` e `make test-viewer PLANO=livre-demo` (porta via `HOF3D_PORTA` se 8765 estiver ocupada). Olhar a captura de `livre-demo`.
- [ ] **Step 6: Docs.** `COMO_USAR.md`/`README.md`: como exportar um plano do HOF PRO feito no "Rosto simétrico" com pontos clicados, `make build PLANO_BUILD=<nome>`, limitação de foto de paciente.
- [ ] **Step 7:** Commit `feat: pontos livres na cabeça 3D e na página`.
