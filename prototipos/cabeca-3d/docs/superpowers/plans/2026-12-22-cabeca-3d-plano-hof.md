# Cabeça 3D do plano HOF PRO: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ler um plano `PlanOut` do HOF PRO, montar no Blender uma cabeça cinza com os pontos nos mesmos lugares da tela de planejamento, aplicar volume e toxina de forma ilustrativa, renderizar imagens e vídeos cinza de antes e depois, mostrar tudo numa página local e deixar o Claude conduzir a cena pelo `mcp-for-blender`.

**Architecture:** Pacote Python `hof3d` em `src/hof3d/`. Os módulos puros (plano, catálogo, efeitos, geometria, expressões) não importam `bpy` e são testados com `pytest` no Python do sistema. Os módulos de Blender (`head`, `shapes`, `scene`, `render`) rodam dentro do Blender, com ou sem janela. Os pontos 2D vêm do `template.js` do HOF PRO, copiado e rodado em Node sobre o mesh canônico projetado. A posição 3D é obtida uma vez por raio na cabeça e gravada em `templates/canonical-3d.json`. A página em `viewer/` é HTML e JS estáticos e lê `out/<plano>/manifest.json`.

**Tech Stack:** Blender 5.3.1 (bpy, numpy embutido, Workbench, saída FFMPEG), Python 3 + pytest (via `uv`), Node 22+ (ES modules), HTML/CSS/JS sem framework, `agent-browser` (Vercel), `mcp-for-blender` (`uvx mcp-for-blender`).

**Spec:** `docs/superpowers/specs/2026-12-22-cabeca-3d-plano-hof-design.md`

## Global Constraints

- Repositório: `~/Desktop/dev/hof_pro_3d`, git local, branch `main`, sem remoto. Nunca alterar `~/Desktop/dev/hof_pro` nem o worktree do HOF PRO.
- Origem dos arquivos copiados do HOF PRO: repositório HOF PRO, commit `f621b45`.
- Instalações: `brew install --cask blender` (5.3.1), `brew install uv`, `npm install -g agent-browser`. Nunca `curl | sh`.
- Addon: `uvx mcp-for-blender install-addon`. Servidor MCP sempre com `DISABLE_TELEMETRY=true`. Configuração MCP só no `.mcp.json` do projeto; nada global.
- Mesh `canonical_face_model.obj` (Apache-2.0) vai copiado em `vendor/mediapipe/` com a licença e a origem.
- Sem foto e sem dado de paciente. Só `plans/reference-demo.json` e as fixtures de teste.
- Texto visível ao usuário em português do Brasil. Aviso fixo, exatamente: `Ilustração gerada a partir do plano. Não é previsão de resultado.`
- "D" é o lado direito do paciente e aparece à esquerda da imagem frontal. "E" é o esquerdo.
- Unidades da cena: centímetros, as mesmas do mesh canônico. Frente da cabeça olhando para `-Y`, topo em `+Z`.
- Imagens 768×1024 PNG. Vídeos 720×960, 24 fps, H.264 em `.mp4`, gerados pela saída FFMPEG do Blender.
- Comentários e documentação em português. Commits em Conventional Commits, terminando com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Subagentes: escopo de uma tarefa, cerca de 20 a 25 minutos. Em paralelo, cada um faz `git add` só dos próprios arquivos; se o `index.lock` estiver ocupado, espera e tenta de novo.

## Review Focus

- Ponto com `amount` 0: marcador aparece, nenhum efeito é aplicado (teste na Tarefa 3 e na Tarefa 6).
- Plano sem pontos de testa e mento: o centro para separar D e E passa a ser 0,5, como no `assignSides` (teste na Tarefa 3).
- Ponto escondido atrás da cabeça no perfil: `visible: false` no manifest e sem marcador na página (testes nas Tarefas 6 e 7).
- `manifest.json` ausente ou `?plano=` inexistente: a página mostra mensagem de erro em português, nunca tela branca (teste na Tarefa 7).
- Quantidade extrema (200 ml, o máximo do schema, ou dois tratamentos no mesmo ponto): a deformação respeita o teto e a malha não se dobra para dentro (testes nas Tarefas 3 e 5).

---

## Estrutura de arquivos

```
hof_pro_3d/
  Makefile                      alvos: env, catalog, test, test-py, test-node, test-blender, build, viewer, test-viewer, test-ponte
  pyproject.toml                pytest (pythonpath = src), sem dependências além de pytest
  .gitignore                    out/, __pycache__/, .pytest_cache/, *.blend1
  .mcp.json                     servidor blender do projeto
  .claude/commands/montar-cena.md
  README.md                     visão geral e comandos
  COMO_USAR.md                  passo a passo com o Claude e o Blender
  vendor/mediapipe/             canonical_face_model.obj, LICENSE, ORIGEM.md
  vendor/hof_pro/               template.js, regions.js, modelFace.js, canonical-face.json, ORIGEM.md
  scripts/export_catalog.mjs    regions.js -> templates/catalog.json
  scripts/gen_template2d.mjs    template.js sobre canonical-face.json -> templates/canonical-2d.json
  scripts/bake_template3d.py    (Blender) raio na cabeça -> templates/canonical-3d.json
  scripts/build.py              (Blender) CLI: plano -> out/<nome>/
  scripts/bridge_smoke.py       cliente do socket do addon
  scripts/check_env.sh          confere Blender, uv, node, agent-browser, addon
  templates/catalog.json, canonical-2d.json, canonical-3d.json   gerados e versionados
  plans/reference-demo.json
  plans/tests/*.json
  src/hof3d/__init__.py         build_scene, render_all, __version__ = "0.1.0"
  src/hof3d/catalog.py          puro
  src/hof3d/plan.py             puro
  src/hof3d/effects.py          puro
  src/hof3d/geometry.py         puro: leitor de OBJ, mapa 2D -> mesh
  src/hof3d/expressions.py      puro: alças das expressões
  src/hof3d/head.py             bpy
  src/hof3d/shapes.py           bpy
  src/hof3d/scene.py            bpy
  src/hof3d/render.py           bpy
  tests/                        pytest (puros)
  tests/node/template.check.mjs
  tests_blender/run.py          executor dentro do Blender; descobre test_*.py e sai com código 1 se falhar
  tests_blender/test_*.py
  viewer/index.html, app.js, style.css
  viewer/fixtures/demo/         manifest de exemplo com PNGs gerados por script
  viewer/tests/e2e.sh           roteiro agent-browser
```

Comando do Blender usado no plano todo: `BLENDER=/Applications/Blender.app/Contents/MacOS/Blender`. Testes de Blender: `$BLENDER -b --factory-startup --python-exit-code 1 -P tests_blender/run.py -- <filtro opcional>`.

## Formato do manifest (`out/<nome>/manifest.json`)

Contrato entre a Tarefa 6 (produz) e a Tarefa 7 (consome). Campos obrigatórios:

```json
{
  "version": 1,
  "plan": {"source": "plans/reference-demo.json", "id": 1, "title": "Demonstração"},
  "generated_at": "2026-12-22T18:00:00Z",
  "tools": {"blender": "5.3.1", "hof3d": "0.1.0"},
  "disclaimer": "Ilustração gerada a partir do plano. Não é previsão de resultado.",
  "views": ["frente", "34d", "perfil_d"],
  "expressions": ["franzir", "surpresa", "sorriso"],
  "images": [
    {"file": "antes_frente.png", "phase": "antes", "kind": "neutro", "view": "frente", "width": 768, "height": 1024},
    {"file": "depois_franzir.png", "phase": "depois", "kind": "expressao", "expression": "franzir", "view": "frente", "width": 768, "height": 1024}
  ],
  "videos": [{"file": "antes.mp4", "phase": "antes", "fps": 24, "frames": 174, "width": 720, "height": 960}],
  "points": [{
    "id": "glabela.C.procero.0", "region": "glabela", "region_label": "Glabela", "side": "C",
    "point_key": "procero", "label": "Prócero", "treatment": "botox", "treatment_label": "Botox",
    "amount": 4.0, "unit": "U", "color": "#8b74a6", "position": [0.0, -8.1, 3.2],
    "screen": {"antes_frente.png": {"x": 0.5, "y": 0.41, "visible": true}}
  }],
  "warnings": [{"code": "ponto_sem_casamento", "message": "Ponto nariz.xyz (C) não existe no template.", "region": "nariz", "point_key": "xyz"}],
  "blend": "cena.blend"
}
```

`screen` existe só para as imagens neutras (`kind: "neutro"`), com `x`, `y` normalizados e origem no canto superior esquerdo. Códigos de aviso: `ponto_sem_casamento`, `ponto_sem_nome`, `tratamento_desconhecido`.

---

### Task 1: Ambiente, esqueleto e cópias do HOF PRO

**Files:**
- Create: `Makefile`, `pyproject.toml`, `.gitignore`, `scripts/check_env.sh`, `vendor/mediapipe/{canonical_face_model.obj,LICENSE,ORIGEM.md}`, `vendor/hof_pro/{template.js,regions.js,modelFace.js,canonical-face.json,ORIGEM.md}`, `src/hof3d/__init__.py`, `tests/test_smoke.py`, `tests_blender/run.py`, `tests_blender/test_smoke.py`

**Interfaces:**
- Produces: `make env`, `make test-py`, `make test-blender`; variável `BLENDER` no Makefile; `hof3d.__version__ == "0.1.0"`; `tests_blender/run.py` põe `src/` no `sys.path`, importa cada `tests_blender/test_*.py` e roda as funções `test_*`, com o nome do teste e `ok`/`FALHOU` em cada linha, e sai com `sys.exit(1)` se alguma falhar.

- [ ] **Step 1: Instalar as ferramentas**

Run: `brew install --cask blender && brew install uv && npm install -g agent-browser && agent-browser install && uvx mcp-for-blender install-addon`
Expected: `$BLENDER --version` mostra `Blender 5.3.1`; `uv --version` funciona; `agent-browser --help` funciona; o instalador do addon diz onde instalou. Anote no `README.md` (Task 8) o nome do módulo do addon informado.

- [ ] **Step 2: Copiar o mesh e os arquivos do HOF PRO**

Mesh: `gh api repos/google-ai-edge/mediapipe/contents/mediapipe/modules/face_geometry/data/canonical_face_model.obj --jq .content | base64 -d` e a licença Apache-2.0 do repositório (`LICENSE`). Do worktree do HOF PRO, copiar `frontend/src/planning/{template.js,regions.js,modelFace.js}` e `frontend/src/planning/fixtures/canonical-face.json`. Cada `ORIGEM.md` diz de onde veio, o commit (`f621b45` para o HOF PRO) e a licença.

- [ ] **Step 3: Escrever o teste de fumaça do Blender**

`tests_blender/test_smoke.py`:
- `test_render_workbench_sem_janela`: cena vazia com um cubo, motor `BLENDER_WORKBENCH`, 64×64, salva PNG em pasta temporária; o arquivo existe e tem mais de 0 bytes.
- `test_saida_video`: configura a saída de vídeo H.264 em MP4 (na 5.3, confira se o caminho é `image_settings.media_type = 'VIDEO'` ou `file_format = 'FFMPEG'`) e renderiza 3 quadros de 64×64; o `.mp4` existe e tem mais de 0 bytes.
- `test_numpy_disponivel`: `import numpy`.

`tests/test_smoke.py`: `test_versao`: `hof3d.__version__ == "0.1.0"`.

- [ ] **Step 4: Rodar e ver passar**

Run: `make test-py && make test-blender`
Expected: todos `ok`, código 0. Se o Workbench falhar sem janela, pare e reporte (o resto do plano depende dele).

- [ ] **Step 5: `scripts/check_env.sh` e `make env`**

Confere `BLENDER --version` contendo `5.3`, `uv`, `node` com versão 22 ou maior, `agent-browser` e a pasta do addon instalado. Sai com código 1 e uma mensagem em português se faltar algo.

- [ ] **Step 6: Commit**

`git add` dos arquivos acima; mensagem `chore: esqueleto, ferramentas e cópias do HOF PRO`.

---

### Task 2: Catálogo e template 2D em Node

**Files:**
- Create: `scripts/export_catalog.mjs`, `scripts/gen_template2d.mjs`, `templates/catalog.json`, `templates/canonical-2d.json`, `tests/node/template.check.mjs`
- Modify: `Makefile` (alvos `catalog`, `test-node`; `test` passa a incluir `test-node`)

**Interfaces:**
- Consumes: `vendor/hof_pro/*` (Task 1).
- Produces:
  - `templates/catalog.json`: `{"regions": [{"key","label","group","bilateral","points": {point_key: label}}], "treatments": [{"key","label","unit","color"}], "volume_gain": {"preenchimento":1,"bioestimulador":0.6,"skinbooster":0.3,"outro":0.8}}`. As regiões ficam na ordem do `REGIONS`. O `volume_gain` vem fixo no script, com o comentário "igual a VOLUME_GAIN em simulate.js".
  - `templates/canonical-2d.json`: `{"width":1000,"height":1250,"points":[{"region","side","point_key","x","y"}]}`, saída de `buildTemplate` sobre `canonical-face.json`, 75 pontos.

- [ ] **Step 1: Escrever `tests/node/template.check.mjs`**

Asserções (com `node:assert/strict`):
- regerar o catálogo e o template em memória dá um resultado igual (`deepEqual`) aos dois JSON versionados;
- `canonical-2d.json` tem 75 pontos e 24 com `side === 'D'`;
- o conjunto `region|side|point_key` do template é igual ao do `MODEL_TEMPLATE` de `vendor/hof_pro/modelFace.js`;
- `frontal_lateral_d` tem `x < 0.5` (lado D à esquerda).

- [ ] **Step 2: Rodar e ver falhar**

Run: `make test-node`. Expected: FAIL, os JSON não existem.

- [ ] **Step 3: Escrever os dois scripts e gerar os JSON**

Run: `make catalog`. Cada script exporta uma função pura (`exportCatalog()`, `genTemplate2d()`) e só grava em disco quando é chamado direto, para o teste importar a função.

- [ ] **Step 4: Rodar e ver passar**

Run: `make test-node`. Expected: PASS.

- [ ] **Step 5: Commit**

`feat: catálogo e template 2D gerados do HOF PRO`

---

### Task 3: Plano, catálogo e efeitos (Python puro)

**Files:**
- Create: `src/hof3d/catalog.py`, `src/hof3d/plan.py`, `src/hof3d/effects.py`, `plans/reference-demo.json`, `plans/tests/{vazio,ponto_desconhecido,sem_point_key,quantidade_texto,sem_testa_mento,duplicado}.json`, `tests/test_catalog.py`, `tests/test_plan.py`, `tests/test_effects.py`

**Interfaces:**
- Consumes: `templates/catalog.json`, `templates/canonical-2d.json` (Task 2).
- Produces:
  - `catalog.load_catalog(path: Path | None = None) -> Catalog`. `Catalog` é uma dataclass com `region(key) -> dict | None`, `treatment(key) -> dict | None`, `bilateral: frozenset[str]`, `point_label(region, point_key) -> str` (devolve `""` se não houver) e `volume_gain(treatment) -> float`.
  - `plan.PlanPoint`: dataclass congelada com `region, side, point_key, treatment, amount: float, unit, x, y, index: int`. O `index` é a posição do ponto no plano.
  - `plan.load_plan(path: Path) -> dict`: o JSON do `PlanOut`, com `points[i]["amount"]` sempre `float`; aceita número, `"0.3"` e `"0,3"`; valor inválido vira `0.0`.
  - `plan.assign_sides(points: list[dict], bilateral: frozenset[str]) -> list[dict]`: porte fiel do `assignSides` do `regions.js` (centro = média de `x` dos pontos de `testa` e `mento`, ou 0,5 se não houver nenhum).
  - `plan.match_points(plan: dict, template: list[dict], catalog: Catalog) -> tuple[list[PlanPoint], list[dict]]`: devolve os pontos casados e os avisos no formato do manifest.
  - `effects.falloff(d: float, r: float) -> float`
  - `effects.volume_radius(region: str, ml: float) -> float`
  - `effects.volume_amplitude(region: str, treatment: str, ml: float, gain: float) -> float`
  - `effects.toxin_radius(units: float) -> float`
  - `effects.toxin_attenuation(units: float) -> float`
  - `effects.MAX_TOTAL_DISPLACEMENT = 0.6` (cm): teto da soma dos deslocamentos num vértice.

Valores fixos dos efeitos, em cm. São ilustrativos e escolhidos pelo assistente, no espírito do `simulate.js`:

```
falloff(d, r)            = (1 - (d/r)^2)^2 se d < r, senão 0
volume_radius            = (0.9 + 0.6*sqrt(ml)) * (0.8 se region == "boca" senão 1)
volume_amplitude         = min(teto, (0.12 + 0.35*sqrt(ml)) * gain), com teto 0.55 na boca e 0.45 nas outras regiões; 0 se ml <= 0
toxin_radius(u)          = 1.2 + 0.15*sqrt(u)
toxin_attenuation(u)     = 0 se u <= 0, senão min(0.85, 0.25 + 0.06*u)
```

Regras do `match_points`:
- O casamento é por `(region, side, point_key)`; o lado sai de `assign_sides`.
- `point_key` vazio gera aviso `ponto_sem_nome` e o ponto é descartado.
- Chave fora do template gera aviso `ponto_sem_casamento` e o ponto é descartado.
- Tratamento fora do catálogo gera aviso `tratamento_desconhecido`; o ponto é casado com `treatment` original e `unit = ""` (a Tarefa 5 não aplica efeito e a Tarefa 6 desenha o marcador cinza `#8b8696`).
- Dois pontos do plano no mesmo lugar geram dois `PlanPoint`.

`plans/reference-demo.json`: `PlanOut` com `id: 1`, `patient_id: 1`, `photo_id: null`, `title: "Demonstração"`, `notes: "Plano fictício sobre o rosto de referência."`, datas de 2026-12-22, `totals` coerentes e `x`, `y` do `MODEL_TEMPLATE`. Pontos com quantidade maior que zero:
- botox: os 5 de testa com 2 U, `procero` com 4 U, os 4 corrugadores com 4 U, os 6 periorbitais com 2 U;
- preenchimento: `vermelhao_superior` e `vermelhao_inferior` com 0,5 ml cada, `malar` lateral e medial dos dois lados com 0,3 ml, `pogonio` com 0,5 ml.

Os outros pontos do `MODEL_TEMPLATE` entram com `amount: 0` e `treatment: "preenchimento"`.

- [ ] **Step 1: Escrever os testes**

`tests/test_plan.py`:
- `test_demo_casa_todos`: `reference-demo` dá 75 pontos casados e 0 avisos.
- `test_quantidade_texto`: `"0,3"` vira `0.3`, `"0.3"` vira `0.3` e `"abc"` vira `0.0`.
- `test_lados_iguais_ao_js`: para cada ponto do `reference-demo`, o lado de `assign_sides` é igual ao lado da linha correspondente do `MODEL_TEMPLATE` (ler `vendor/hof_pro/modelFace.js` com regex nas linhas `['região', 'lado', 'chave', x, y]`).
- `test_sem_testa_mento_usa_meio`: com dois pontos `malar` em `x = 0.4` e `x = 0.6`, os lados são `D` e `E`.
- `test_ponto_desconhecido_avisa`: 1 aviso `ponto_sem_casamento` com `region` e `point_key`, e o ponto fora da lista.
- `test_sem_point_key_avisa`: 1 aviso `ponto_sem_nome`.
- `test_duplicado_vira_dois`: dois `PlanPoint` com o mesmo `(region, side, point_key)` e `index` diferente.
- `test_vazio`: listas vazias, sem erro.
- `test_amount_zero_casa`: ponto com `amount: 0` aparece em `matched`.

`tests/test_effects.py`:
- `test_falloff`: `falloff(0, 1) == 1`, `falloff(1, 1) == 0`, `falloff(2, 1) == 0`, `0 < falloff(0.5, 1) < 1`.
- `test_volume_cresce_e_tem_teto`: a amplitude cresce de 0,1 para 0,5 ml; com 200 ml é igual a 0,45 (ou 0,55 na boca); `volume_amplitude(..., 0) == 0`.
- `test_ganho_por_produto`: com 0,5 ml, skinbooster dá menos amplitude que preenchimento (gain 0,3 contra 1).
- `test_toxina`: `toxin_attenuation(0) == 0`, `toxin_attenuation(4) == pytest.approx(0.49)`, `toxin_attenuation(100) == 0.85`.

`tests/test_catalog.py`:
- `test_catalogo`: 19 regiões (14 bilaterais), `treatment("botox")["unit"] == "U"`, `"malar" in bilateral`, `"testa" not in bilateral`, `point_label("glabela", "procero") == "Prócero"`.

- [ ] **Step 2: Rodar e ver falhar**

Run: `make test-py`. Expected: FAIL (`ModuleNotFoundError` ou `AttributeError`).

- [ ] **Step 3: Implementar `catalog.py`, `plan.py`, `effects.py` e as fixtures**

- [ ] **Step 4: Rodar e ver passar**

Run: `make test-py`. Expected: PASS.

- [ ] **Step 5: Commit**

`feat: leitura do plano, casamento de pontos e efeitos`

---

### Task 4: Cabeça no Blender e pontos em 3D

**Files:**
- Create: `src/hof3d/geometry.py`, `src/hof3d/head.py`, `scripts/bake_template3d.py`, `templates/canonical-3d.json`, `tests/test_geometry.py`, `tests_blender/test_head.py`
- Modify: `Makefile` (alvo `bake`)

**Interfaces:**
- Consumes: `vendor/mediapipe/canonical_face_model.obj`, `vendor/hof_pro/canonical-face.json`, `templates/canonical-2d.json`.
- Produces:
  - `geometry.read_obj(path) -> tuple[list[tuple[float,float,float]], list[tuple[int,...]]]`: só as linhas `v` e `f`, com índices de vértice a partir de 0 (descarta `vt`/`vn` de `f a/b/c`), na ordem do arquivo.
  - `geometry.to_blender(v) -> tuple`: `(x, y, z)` do OBJ (Y para cima, Z para a câmera) vira `(x, -z, y)`.
  - `geometry.fit_image_map(landmarks_xy: list[tuple], verts_xz: list[tuple]) -> ImageMap`: ajuste linear por mínimos quadrados, separado por eixo, de `x_img` para `X` e de `y_img` para `Z` da cena. Retorna uma dataclass com `to_scene(x, y) -> (X, Z)` e `residual_max: float`.
  - `head.build_head(collection_name: str = "HOF") -> bpy.types.Object`: objeto `Cabeca`.
    - Os 468 vértices do rosto ficam na ordem do OBJ, convertidos com `to_blender`.
    - Inclui casca de crânio e pescoço; a forma é decisão de quem constrói.
    - A subdivisão Catmull-Clark nível 2 é aplicada na malha (não fica como modificador).
    - Sombreamento suave e material `Argila` com `diffuse_color` igual a `(0.62, 0.62, 0.62, 1)`.
    - Grava `obj["landmarks"]`: lista plana de 468×3 floats com a posição original de cada vértice canônico, para as alças de expressão.
  - `head.landmark(obj, i: int) -> Vector`.
  - `templates/canonical-3d.json`: `{"points":[{"region","side","point_key","position":[X,Y,Z],"normal":[nx,ny,nz]}]}` com os 75 pontos. Cada ponto sai de um raio lançado de `Y = -50` na direção `+Y`, no `(X, Z)` dado por `to_scene`. Se o raio errar, usa o ponto mais próximo da superfície (`BVHTree.find_nearest`).

- [ ] **Step 1: Escrever os testes**

`tests/test_geometry.py`:
- `test_read_obj`: 468 vértices; todas as faces com índices entre 0 e 467.
- `test_fit_image_map`: com `canonical-face.json` contra os vértices convertidos, `residual_max < 0.01` cm.
- `test_lado_d_negativo`: o vértice 33 (canto externo do olho D) tem `X < 0` depois de `to_blender`, e `x_img < 0.5` no JSON.

`tests_blender/test_head.py`:
- `test_cabeca_existe`: objeto `Cabeca` com mais de 5000 vértices e `len(obj["landmarks"]) == 468*3`.
- `test_bake_igual_versionado`: regerar o 3D em memória dá posições a menos de 0,01 cm das do `canonical-3d.json`.
- `test_pontos_na_superficie`: cada ponto está a menos de 0,05 cm da superfície (`find_nearest`).
- `test_platisma_no_pescoco`: os pontos de `platisma` têm `Z` menor que o do vértice 152 (queixo).
- `test_frente_para_menos_y`: a normal do ponto `nariz.C.ponta` tem `ny < -0.7`.

- [ ] **Step 2: Rodar e ver falhar**

Run: `make test-py && make test-blender`. Expected: FAIL.

- [ ] **Step 3: Implementar `geometry.py`, `head.py` e `bake_template3d.py`, depois rodar `make bake`**

- [ ] **Step 4: Rodar e ver passar**

Run: `make test-py && make test-blender`. Expected: PASS.

- [ ] **Step 5: Conferir o visual**

Renderize uma imagem de frente e uma de perfil da cabeça (Workbench, 768×1024) para `/tmp/hof3d_head_*.png` e abra as duas com a ferramenta de leitura de imagem. A cabeça deve parecer cabeça: sem buraco visível entre rosto e casca e com o pescoço contínuo. Se não parecer, ajuste a casca antes de seguir.

- [ ] **Step 6: Commit**

`feat: cabeça a partir do mesh canônico e pontos em 3D`

---

### Task 5: Volume, expressões e toxina (shape keys)

**Files:**
- Create: `src/hof3d/expressions.py`, `src/hof3d/shapes.py`, `tests/test_expressions.py`, `tests_blender/test_shapes.py`

**Interfaces:**
- Consumes: `head.build_head`, `head.landmark` (Task 4); `effects.*`, `plan.PlanPoint` (Task 3); `templates/canonical-3d.json`.
- Produces:
  - `expressions.EXPRESSIONS: dict[str, list[Handle]]`, com as chaves `"franzir"`, `"surpresa"` e `"sorriso"`. `Handle` é uma dataclass com `landmark: int`, `radius: float` (cm) e `offset: tuple[float,float,float]` (cm, eixos da cena).
    - Alças mínimas de `franzir`: 107 e 336 (cabeça das sobrancelhas, para dentro e para baixo) e 9 (prócero, para baixo).
    - De `surpresa`: 70, 105, 107, 300, 334 e 336 para cima, e 151 levemente para cima.
    - De `sorriso`: 61 e 291 (cantos da boca, para cima, para fora e para trás), 50 e 280 (bochechas para cima) e 145 e 374 (pálpebra inferior para cima).
    - Os valores exatos são decisão de quem constrói, mas o lado D sempre espelha o E (`offset.x` com sinal trocado).
  - `shapes.apply_plan(obj, points: list[PlanPoint], points3d: dict[tuple[str,str,str], dict], catalog) -> dict`. Cria as shape keys `Basis`, `volume`, `franzir`, `franzir_depois`, `surpresa`, `surpresa_depois`, `sorriso` e `sorriso_depois`.
    - Devolve `{"volume_max": float, "toxin_points": int, "volume_points": int}`.
    - `volume`: soma, em cada vértice, `normal * amplitude * falloff(dist, raio)` dos pontos em ml com `amount > 0`. A soma tem teto `MAX_TOTAL_DISPLACEMENT`.
    - `<expr>`: soma das alças com `falloff`.
    - `<expr>_depois`: o deslocamento de `<expr>` em cada vértice vezes `1 - max_p(toxin_attenuation(u_p) * falloff(dist_p, toxin_radius(u_p)))`, considerando os pontos de toxina com `amount > 0`.
    - Ponto sem `unit` não tem efeito.
    - Use numpy com `foreach_get` e `foreach_set` (a malha tem milhares de vértices).
  - `shapes.vertex_displacement(obj, key_name: str) -> numpy.ndarray`: deslocamento de cada vértice em cm em relação a `Basis`, usado nos testes.

- [ ] **Step 1: Escrever os testes**

`tests/test_expressions.py`:
- `test_expressoes_espelhadas`: para cada alça com landmark do lado D existe a do lado E (pares tirados do `SIDES` de `vendor/hof_pro/template.js`, por exemplo 107↔336, 61↔291 e 50↔280) com o mesmo raio e `offset.x` de sinal trocado.

`tests_blender/test_shapes.py` (com o `reference-demo`):
- `test_shape_keys_criadas`: as 8 chaves existem.
- `test_volume_no_labio`: o deslocamento de `volume` perto de `boca.C.vermelhao_superior` é maior que 0,1 cm; perto de `testa.C.frontal_central` é menor que 0,005 cm.
- `test_volume_teto`: com o plano `duplicado` mais 200 ml num ponto, o maior deslocamento é no máximo 0,6 cm, e nenhuma face perto do ponto inverte a normal em relação a `Basis`.
- `test_toxina_reduz_franzir`: perto de `glabela.C.procero`, `franzir_depois` é no máximo 70% de `franzir`.
- `test_sem_toxina_igual`: perto de `malar` D (sem toxina no demo), `sorriso_depois` fica a menos de 0,01 cm de `sorriso`.
- `test_amount_zero_sem_efeito`: plano em que todos os pontos têm `amount 0` dá `volume` com deslocamento máximo de 0 e `<expr>_depois` igual a `<expr>`.

- [ ] **Step 2: Rodar e ver falhar**

Run: `make test-py && make test-blender`. Expected: FAIL.

- [ ] **Step 3: Implementar `expressions.py` e `shapes.py`**

- [ ] **Step 4: Rodar e ver passar**

Run: `make test-py && make test-blender`. Expected: PASS.

- [ ] **Step 5: Conferir o visual**

Renderize de frente `franzir` e `franzir_depois` com valor 1 e o `volume` com valor 1 em `/tmp/` e abra as imagens. A expressão deve ser legível no cinza e o volume do lábio deve aparecer sem deformar o rosto.

- [ ] **Step 6: Commit**

`feat: volume, expressões e efeito da toxina em shape keys`

---

### Task 6: Cena, render e manifest

**Files:**
- Create: `src/hof3d/scene.py`, `src/hof3d/render.py`, `scripts/build.py`, `tests_blender/test_build.py`
- Modify: `src/hof3d/__init__.py`, `Makefile` (alvo `build`, que gera `out/reference-demo`)

**Interfaces:**
- Consumes: Tarefas 3, 4 e 5.
- Produces:
  - `hof3d.build_scene(plan_path: str | Path, reset: bool = True) -> dict`.
    - Com `reset`, limpa a cena: apaga a coleção `HOF` e os objetos dela, e mais nada do usuário.
    - Monta a cabeça, aplica o plano e cria os marcadores e as câmeras.
    - Devolve `{"points": int, "warnings": list, "summary": dict}`.
    - Fica pronta para o Claude chamar pelo MCP numa sessão com janela.
  - `hof3d.render_all(out_dir: str | Path, plan_path: str | Path, still_samples: int = 8, video: bool = True) -> Path`: renderiza tudo, grava `cena.blend` (cópia, com `bpy.ops.wm.save_as_mainfile(copy=True)`) e o `manifest.json`, e devolve o caminho do manifest.
  - `scene.add_markers(points, points3d, catalog) -> list[Object]`.
    - Esferas de raio 0,22 cm, com material na cor do tratamento ou `#8b8696` se ele for desconhecido.
    - Coleção `HOF_Marcadores`.
    - Posição: a do ponto mais `normal * 0.15`.
    - Pontos repetidos no mesmo lugar se afastam 0,3 cm na tangente horizontal.
  - `scene.set_phase(obj, phase: str, expression: str | None, weight: float)`.
    - `antes`: `volume` em 0 e `<expr>` com o peso.
    - `depois`: `volume` em 1 e `<expr>_depois` com o peso.
    - Os marcadores acompanham o volume: na fase `depois`, somam o deslocamento de `volume` no vértice mais próximo.
  - Câmeras `Cam_frente`, `Cam_34d` e `Cam_perfil_d`, ortográficas e enquadrando a cabeça inteira com o pescoço.
    - `34d`: girada 45° para o lado D do paciente.
    - `perfil_d`: 90° para o lado D.
  - Workbench: luz `STUDIO`, cor `MATERIAL`, cavidade ligada, fundo cinza-claro liso.
  - Arquivos: os 6 neutros (marcadores visíveis), as 6 expressões de frente no pico (marcadores escondidos) e `antes.mp4` e `depois.mp4` (marcadores escondidos).
    - Sequência do vídeo: 12 quadros neutros; depois, para cada expressão na ordem `franzir`, `surpresa`, `sorriso`: 18 quadros subindo, 12 parados no pico, 18 descendo e 6 neutros.
    - Total: 174 quadros.
  - `screen` no manifest: `world_to_camera_view`, com `y` invertido para origem no topo.
    - `visible` é `false` quando um raio da câmera até o ponto bate na cabeça antes (tolerância de 0,05 cm) ou quando o ponto sai do quadro.
  - `scripts/build.py -- --plan <arquivo> --out <pasta> [--no-video] [--samples N]`: põe `src/` no `sys.path`, chama `build_scene` e `render_all` e imprime o caminho do manifest. Sai com código 1 e mensagem em português se o plano não existir.

- [ ] **Step 1: Escrever os testes**

`tests_blender/test_build.py` (rodar `build_scene` e `render_all(..., video=True)` uma vez num `setup` do módulo, em pasta temporária, com o `reference-demo`):
- `test_arquivos_do_manifest_existem`: todo `file` de `images` e `videos` existe e tem mais de 0 bytes; há 12 imagens, 2 vídeos e o `cena.blend`.
- `test_manifest_campos`: `version == 1`, `disclaimer` igual ao aviso fixo, 75 pontos, `warnings == []`, `videos[0]["frames"] == 174`.
- `test_lado_d_na_esquerda`: em `antes_frente.png`, todo ponto com `side == "D"` tem `screen.x < 0.5`, e todo `_d` de região central também.
- `test_perfil_esconde_lado_e`: em `antes_perfil_d.png`, nenhum ponto com `side == "E"` tem `visible: true`.
- `test_frente_mostra_tudo_do_rosto`: em `antes_frente.png`, todos os pontos fora de `platisma`, `mandibula`, `masseter` e `temporas` têm `visible: true`.
- `test_amount_zero_tem_marcador`: o número de objetos em `HOF_Marcadores` é igual ao de pontos do manifest (75).
- `test_reset_nao_apaga_do_usuario`: um cubo `MeuCubo` criado antes de `build_scene(reset=True)` continua na cena.
- `test_plano_inexistente`: `scripts/build.py` com `--plan nao_existe.json`, rodado como subprocesso do Blender, sai com código 1.

- [ ] **Step 2: Rodar e ver falhar**

Run: `make test-blender`. Expected: FAIL.

- [ ] **Step 3: Implementar `scene.py`, `render.py`, `build.py` e `__init__.py`**

- [ ] **Step 4: Rodar e ver passar**

Run: `make test-blender && make build`. Expected: PASS, e `out/reference-demo/manifest.json` gerado.

- [ ] **Step 5: Conferir o visual**

Abra com a ferramenta de leitura de imagem `antes_frente.png`, `depois_frente.png`, `antes_perfil_d.png`, `antes_franzir.png` e `depois_franzir.png`. Os marcadores devem estar visíveis e coloridos, a cabeça enquadrada inteira, a diferença de lábio visível entre antes e depois e o franzir mais fraco depois. Extraia um quadro do meio do vídeo para conferir que não está preto (por exemplo, renderize o quadro 60 com `--no-video`, ou use `qlmanage -t` no `.mp4`).

- [ ] **Step 6: Commit**

`feat: cena, render de imagens e vídeos e manifest`

---

### Task 7: Página local

**Files:**
- Create: `viewer/index.html`, `viewer/app.js`, `viewer/style.css`, `viewer/fixtures/make_fixture.py`, `viewer/fixtures/demo/manifest.json`, `viewer/fixtures/demo/*.png`, `viewer/tests/e2e.sh`
- Modify: `Makefile` (alvos `viewer` e `test-viewer`, com `PLANO ?= fixtures/demo` repassado ao `e2e.sh`)

**Interfaces:**
- Consumes: só o formato do manifest descrito no topo deste plano. Não depende das Tarefas 4 a 6: desenvolva contra `viewer/fixtures/demo/`.
- Produces:
  - `make viewer`: `python3 -m http.server 8765` na raiz do repositório.
  - URL: `http://localhost:8765/viewer/?plano=reference-demo` lê `../out/reference-demo/manifest.json`; `?plano=fixtures/demo` lê `fixtures/demo/manifest.json`, relativo a `viewer/`. Regra: nome com `/` é relativo a `viewer/`; sem `/`, fica em `../out/<nome>/`.
  - `viewer/tests/e2e.sh [plano]`: roteiro `agent-browser` (padrão `fixtures/demo`) que sobe o servidor, roda as checagens, fecha tudo e sai com código diferente de zero na primeira falha.
  - Atributos estáveis para teste:
    - `data-testid="aviso"`, `"comparar-<view>"`, `"expressao-<expr>"`, `"video-antes"`, `"video-depois"`, `"lista-pontos"`, `"marcador"` (um por ponto visível em cada imagem neutra exibida), `"avisos"` e `"erro"`.
    - Cada marcador tem `aria-label` e `title` iguais a `"<label> · <treatment_label> <amount> <unit>"`, com `amount` em formato pt-BR (`0,5`).

`make_fixture.py` gera, só com a biblioteca padrão (`zlib`, `struct`), PNGs cinza de 768×1024 com os nomes do manifest e um `manifest.json` com 6 pontos, um deles com `visible: false` em `antes_perfil_d.png`, 1 aviso e os vídeos apontando para arquivos que não existem.

Conteúdo da página:
- cabeçalho com o título do plano e o aviso fixo sempre visível;
- para cada vista, antes e depois lado a lado, com os marcadores sobre as duas imagens;
- as três expressões, antes e depois;
- os dois vídeos lado a lado, com um único botão de tocar e pausar que mantém os dois no mesmo tempo (`currentTime` do `depois` segue o `antes`);
- se um vídeo falhar ao carregar, o lugar mostra `Vídeo indisponível`;
- lista de pontos agrupada por região, na ordem do manifest, com tratamento e quantidade; ao passar o mouse num item ou focá-lo, o marcador correspondente fica destacado;
- avisos do manifest, se houver;
- se o manifest não carregar, mostra só `data-testid="erro"` com `Não encontrei o resultado do plano "<nome>". Rode make build e recarregue.`

Visual: use as skills `impeccable` (e `design-taste-frontend` se precisar) para acertar hierarquia, espaçamento e estados. Siga a identidade do HOF PRO (leia `frontend/src/styles` e `frontend/src/theme.js` no worktree do HOF PRO, só para leitura), com cores dos tratamentos vindas do manifest. Tem que funcionar em tela de 1280 px e em 390 px.

- [ ] **Step 1: Gerar a fixture e escrever `e2e.sh`**

Checagens do roteiro (comandos do `agent-browser`: confira `agent-browser --help` para `open`, `snapshot`, `eval`, `screenshot`, `set viewport`):
- abre `?plano=fixtures/demo`; `aviso` contém o texto exato do aviso fixo;
- existem `comparar-frente`, `comparar-34d` e `comparar-perfil_d` e as 3 expressões;
- `lista-pontos` tem 6 itens;
- o ponto com `visible: false` não tem marcador na comparação `perfil_d`;
- o `title` de um marcador bate com o formato, incluindo a vírgula decimal;
- `avisos` mostra 1 aviso;
- os dois vídeos mostram `Vídeo indisponível`;
- `?plano=nao-existe` mostra `erro` com o texto exato e nenhum `marcador`;
- em 390 px de largura, nada sai da tela na horizontal (`document.documentElement.scrollWidth <= 390`);
- salva capturas de tela em `/tmp/hof3d_viewer_{1280,390}.png`.

- [ ] **Step 2: Rodar e ver falhar**

Run: `make test-viewer`. Expected: FAIL (página não existe).

- [ ] **Step 3: Implementar `index.html`, `app.js` e `style.css`**

- [ ] **Step 4: Rodar e ver passar**

Run: `make test-viewer`. Expected: PASS. Abra as duas capturas com a ferramenta de leitura de imagem e corrija o que estiver feio ou quebrado.

- [ ] **Step 5: Commit**

`feat: página local de antes e depois`

---

### Task 8: Claude pelo MCP, documentação e teste da ponte

**Files:**
- Create: `.mcp.json`, `.claude/commands/montar-cena.md`, `scripts/bridge_smoke.py`, `COMO_USAR.md`, `README.md`
- Modify: `Makefile` (alvo `test-ponte`)

**Interfaces:**
- Consumes: `hof3d.build_scene`, `hof3d.render_all` (Task 6).
- Produces:
  - `.mcp.json`: `{"mcpServers":{"blender":{"command":"uvx","args":["mcp-for-blender"],"env":{"DISABLE_TELEMETRY":"true"}}}}`.
  - `scripts/bridge_smoke.py --port 9876 --plan plans/reference-demo.json`.
    - Conecta em `localhost:9876` e envia `{"type":"ping"}`; espera `status == "success"`.
    - Envia `{"type":"execute_code","params":{"code": ...}}` com código que põe `<repo>/src` no `sys.path`, importa `hof3d` com `importlib.reload` e chama `build_scene` com o plano. Imprime o resultado como JSON.
    - Sai com código 0 se o resultado trouxer `points == 75`.
    - Uma mensagem JSON por envio. A resposta é lida até formar um JSON válido, com timeout de 120 s.
  - `make test-ponte`:
    - abre o Blender com janela (`open -na Blender --args --factory-startup` não serve, porque desliga o addon; use `"$BLENDER" &`, que respeita as preferências do usuário com o addon ligado e a partida automática do servidor);
    - espera a porta 9876 por até 60 s, roda `bridge_smoke.py` e fecha o Blender que abriu (pelo PID).
  - `.claude/commands/montar-cena.md`: comando `/montar-cena [arquivo do plano]`. Ele orienta o Claude a:
    - conferir o servidor com `get_scene_info`;
    - rodar pelo `execute_blender_code` o mesmo trecho do `bridge_smoke.py` (`sys.path`, `reload`, `build_scene`);
    - conferir com `get_viewport_screenshot`;
    - quando pedido, rodar `render_all` para `out/<nome>/` e dizer a URL da página.
    - Também lembra que é ilustrativo e que não se usa foto de paciente.
  - `COMO_USAR.md`, em português, curto:
    - instalar (os comandos da Tarefa 1);
    - abrir o Blender e ver o servidor ligado (tecla `N`, aba **MCP for Blender**);
    - abrir o Claude Code nesta pasta e aprovar o servidor `blender` do `.mcp.json`;
    - usar `/montar-cena plans/reference-demo.json`;
    - pedidos de exemplo: "aumente o volume do lábio e renderize de novo", "mostre o perfil", "renderize tudo";
    - rodar sem janela: `make build`;
    - ver a página: `make viewer` e abrir a URL;
    - usar o vídeo cinza no Wan 2.2 Animate depois (Replicate ou placa alugada): só com o seu rosto ou foto de banco de imagem.
  - `README.md`: o que é, estrutura, todos os alvos do Makefile, licenças (GPL-3.0 do `mcp-for-blender` fora deste código, Apache-2.0 do mesh) e o nome do módulo do addon anotado na Tarefa 1.

- [ ] **Step 1: Escrever `bridge_smoke.py` e o alvo `test-ponte`**

- [ ] **Step 2: Rodar**

Run: `make test-ponte`. Expected: `points: 75`, código 0, e o Blender fecha. Se o servidor não subir sozinho, confira se o addon está ligado nas preferências (o instalador da Tarefa 1 deveria ter ligado) e documente a correção no `COMO_USAR.md`.

- [ ] **Step 3: Escrever `.mcp.json`, o comando, `COMO_USAR.md` e `README.md`**

- [ ] **Step 4: Conferir o caminho real do MCP**

Com o Blender aberto (servidor ligado), na raiz do projeto:
Run: `claude -p "Use a ferramenta execute_blender_code do servidor blender para rodar: import sys; sys.path.insert(0, '$(pwd)/src'); import hof3d; print(hof3d.build_scene('$(pwd)/plans/reference-demo.json')['points'])" --mcp-config .mcp.json --strict-mcp-config --allowedTools mcp__blender__execute_blender_code --max-turns 4`
Expected: a resposta contém `75`. Feche o Blender depois.

- [ ] **Step 5: Commit**

`feat: integração com o Claude via mcp-for-blender e documentação`

---

### Task 9: Validação final

**Files:**
- Modify: só correções que a validação exigir.

- [ ] **Step 1: Suíte completa**

Run: `make env && make test && make build && make test-viewer PLANO=reference-demo && make test-ponte`. Expected: tudo passa. O `make test` roda `test-py`, `test-node`, `test-blender` e `test-viewer` com a fixture.

- [ ] **Step 2: Página com o resultado real**

Rode o `e2e.sh` contra `reference-demo`. As mesmas checagens valem, com estas adaptações:
- 75 itens na lista;
- os vídeos tocam (`readyState >= 2` e `duration` próximo de 7,25 s);
- nenhum aviso.

Abra as capturas.

- [ ] **Step 3: Conferir licenças e privacidade**

`grep -ri telemetry .mcp.json` mostra `DISABLE_TELEMETRY`. Nenhum arquivo do repositório contém dado de paciente, e `~/.claude.json` e as configurações globais não ganharam o servidor `blender`.

- [ ] **Step 4: Commit final**

`chore: validação final do protótipo`
