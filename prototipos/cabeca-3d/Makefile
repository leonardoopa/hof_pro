# HOF PRO 3D: atalhos para ambiente, catálogo, testes, montagem e visualizador.
# Todos os alvos rodam a partir da raiz do repositório.

BLENDER ?= /Applications/Blender.app/Contents/MacOS/Blender
# Opções comuns do Blender em lote: sem janela, sem preferências do usuário,
# e código de saída 1 se o script Python lançar exceção.
BLENDER_BATCH = $(BLENDER) -b --factory-startup --python-exit-code 1

# Filtro opcional para os testes do Blender: make test-blender FILTRO=smoke
FILTRO ?=
# Pasta do manifest que o visualizador e o teste de ponta a ponta usam.
PLANO ?= fixtures/demo
# Plano que o make build monta: plans/$(PLANO_BUILD).json -> out/$(PLANO_BUILD)
# (ex.: make build PLANO_BUILD=livre-demo).
PLANO_BUILD ?= reference-demo
# Porta do servidor da página: make viewer PORTA=8766 (o teste usa HOF3D_PORTA=8766 make test-viewer).
PORTA ?= 8765

.PHONY: env catalog bake test test-py test-node test-blender build viewer test-viewer test-ponte

env:
	@BLENDER="$(BLENDER)" bash scripts/check_env.sh

catalog:
	node scripts/export_catalog.mjs && node scripts/gen_template2d.mjs

bake:
	$(BLENDER_BATCH) -P scripts/bake_template3d.py

test: test-py test-node test-blender test-viewer

test-py:
	uv run --with pytest pytest -q

test-node:
	node tests/node/template.check.mjs

test-blender:
	$(BLENDER_BATCH) -P tests_blender/run.py -- $(FILTRO)

build:
	$(BLENDER_BATCH) -P scripts/build.py -- --plan plans/$(PLANO_BUILD).json --out out/$(PLANO_BUILD)

viewer:
	python3 scripts/serve.py $(PORTA)

test-viewer:
	bash viewer/tests/e2e.sh $(PLANO)

# Ponte do addon: sobe o Blender com o servidor MCP e roda scripts/bridge_smoke.py.
test-ponte:
	bash scripts/test_ponte.sh
