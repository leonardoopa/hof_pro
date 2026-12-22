# HOF PRO 3D

> Protótipo isolado em `prototipos/cabeca-3d/`: não faz parte do app, não entra no build nem no deploy do HOF PRO. Rode tudo a partir desta pasta.

Protótipo local que transforma um plano facial do HOF PRO em uma cabeça 3D cinza (clay render) no Blender 5.3.1: pontos, volume, efeito de toxina, três vistas, três expressões e antes e depois em imagens, vídeo e uma página local. O Claude Code conduz o Blender pelo MCP.

> Ilustração gerada a partir do plano. Não é previsão de resultado.

Sem foto e sem dado de paciente: o projeto só usa planos fictícios (`plans/reference-demo.json`, `plans/livre-demo.json`) e fixtures de teste (plano real só em `plans/local/`, ignorado pelo git). Passo a passo de uso em [`COMO_USAR.md`](COMO_USAR.md).

## Início rápido

```bash
make env        # confere Blender, uv, node, agent-browser e o addon
make build      # plans/reference-demo.json -> out/reference-demo
make viewer     # http://127.0.0.1:8765/viewer/?plano=reference-demo
make build PLANO_BUILD=livre-demo   # plano com pontos livres -> out/livre-demo (?plano=livre-demo)
```

Pontos livres: no HOF PRO a profissional pode clicar em qualquer lugar do **Rosto simétrico** (rosto de referência) sem escolher um ponto sugerido; o ponto chega com `point_key` vazio. Aqui ele é posicionado na cabeça pela coordenada do clique (triangulação dos 75 pontos sugeridos, `src/hof3d/reference.py`) e aparece na página como `Ponto livre · <região>`. Para usar um plano real, copie a resposta de `plans/<id>` pelo DevTools do HOF PRO para `plans/local/<nome>.json` (pasta ignorada pelo git; apague `notes` e `title`), rode `make build PLANO_BUILD=local/<nome>` e abra `?plano=../out/local/<nome>` (passo a passo em [`COMO_USAR.md`](COMO_USAR.md)). Em plano com foto de paciente (`photo_id` preenchido), o ponto livre é ignorado com o aviso `ponto_livre_em_foto`.

Com o Claude: abra o Blender (addon ligado), rode `claude` nesta pasta, aprove o servidor `blender` do `.mcp.json` e use `/montar-cena plans/reference-demo.json`.

## Alvos do Makefile

| Alvo | O que faz |
| --- | --- |
| `make env` | Confere as ferramentas (Blender 5.3, uv, node 22+, agent-browser, addon) e diz o que falta. |
| `make catalog` | Regera `templates/catalog.json` e `templates/canonical-2d.json` a partir dos arquivos copiados do HOF PRO. |
| `make bake` | No Blender, leva os 75 pontos do template 2D para a cabeça e grava `templates/canonical-3d.json`. |
| `make test` | Roda `test-py`, `test-node`, `test-blender` e `test-viewer`. |
| `make test-py` | pytest dos módulos puros (`tests/`). |
| `make test-node` | Confere o catálogo e o template 2D versionados contra o que o HOF PRO gera hoje (`tests/node/template.check.mjs`). |
| `make test-blender` | Testes dentro do Blender (`tests_blender/`); `make test-blender FILTRO=smoke` filtra por nome. |
| `make build` | Monta e renderiza `plans/$(PLANO_BUILD).json` em `out/$(PLANO_BUILD)/` (imagens, vídeos, `cena.blend`, `manifest.json`); padrão `PLANO_BUILD=reference-demo`, ex.: `make build PLANO_BUILD=livre-demo`. |
| `make viewer` | Sobe a página local em `http://127.0.0.1:8765/viewer/`. Outra porta: `make viewer PORTA=8766`. |
| `make test-viewer` | Teste de ponta a ponta da página com agent-browser (`PLANO=pasta`; outra porta: `HOF3D_PORTA=8766 make test-viewer`). |
| `make test-ponte` | Abre o Blender com janela, espera o servidor MCP na porta 9876, roda `scripts/bridge_smoke.py` (espera `points: 75`) e fecha o Blender que abriu. |

## Estrutura

```text
.mcp.json                      servidor MCP "blender" do projeto (uvx mcp-for-blender==2.7.0, telemetria desligada)
.claude/commands/montar-cena.md  comando /montar-cena [plano]
COMO_USAR.md                   passo a passo com o Claude e o Blender
Makefile
pyproject.toml                 pytest (pythonpath = src)
plans/                         reference-demo.json, livre-demo.json e planos de teste (plans/tests/)
src/hof3d/                     pacote Python: build_scene e render_all
  catalog, plan, effects,      módulos puros (sem bpy)
  geometry, expressions,
  reference                    (reference: ponto livre da foto de referência -> template 2D)
  head, shapes, scene, render  módulos com bpy (rodam só dentro do Blender)
scripts/                       build.py, bake_template3d.py, export_catalog.mjs, gen_template2d.mjs,
                               check_env.sh, serve.py, bridge_smoke.py, test_ponte.sh
templates/                     catalog.json, canonical-2d.json, canonical-3d.json (gerados e versionados)
vendor/mediapipe/              malha canônica do rosto (Apache-2.0), com LICENSE e ORIGEM.md
vendor/hof_pro/                template.js, regions.js, modelFace.js, canonical-face.json copiados do HOF PRO
viewer/                        página local (index.html, app.js, style.css), fixtures e teste e2e
tests/, tests_blender/         testes puros (pytest) e testes dentro do Blender
out/                           saídas geradas (fora do git)
```

## Ponte com o Claude

- Servidor: `uvx mcp-for-blender==2.7.0`, configurado só no `.mcp.json` desta pasta, com `DISABLE_TELEMETRY=true`. Nada é alterado na configuração global do Claude Code.
- Addon do Blender: módulo `blender_mcp`, instalado em `~/Library/Application Support/Blender/5.3/scripts/addons/blender_mcp.py` por `uvx mcp-for-blender==2.7.0 install-addon`. Precisa estar ligado nas preferências (ver `COMO_USAR.md`). O servidor do addon escuta em `localhost:9876`.
- `scripts/bridge_smoke.py` fala direto com esse socket (um JSON por envio, resposta lida até formar JSON válido) e monta o plano pelo mesmo trecho que o `/montar-cena` manda pelo `execute_blender_code`.

## Licenças

- Este código: protótipo interno, mesmo autor do HOF PRO.
- `mcp-for-blender` (servidor MCP e addon `blender_mcp`): GPL-3.0. É instalado com `uvx` e **não** é copiado para este repositório nem para o HOF PRO; este código só conversa com ele pelo socket local.
- Malha canônica do rosto (`vendor/mediapipe/canonical_face_model.obj`): Apache-2.0, do MediaPipe (Google). Licença e origem em `vendor/mediapipe/`.
- Arquivos copiados do HOF PRO (`vendor/hof_pro/`): origem e commit em `vendor/hof_pro/ORIGEM.md`.
