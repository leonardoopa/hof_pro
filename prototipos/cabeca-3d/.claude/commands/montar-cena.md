---
description: Monta a cabeça 3D cinza de um plano do HOF PRO no Blender aberto
argument-hint: "[arquivo do plano, ex.: plans/reference-demo.json]"
allowed-tools: mcp__blender__get_scene_info, mcp__blender__execute_blender_code, mcp__blender__look
---

Monte no Blender aberto a cena do plano `$ARGUMENTS`, qualquer caminho de plano que o usuário passar (se vier vazio, use `plans/reference-demo.json`).

Use só as ferramentas do servidor MCP `blender`. A raiz do projeto é a pasta atual do Claude Code (`pwd`); nos trechos abaixo, troque `<RAIZ>` pelo caminho absoluto dela e `<PLANO>` pelo caminho absoluto do plano.

1. **Conferir o servidor.** Chame `get_scene_info`. Se falhar ou não responder, pare e diga ao usuário: abra o Blender, aperte `N` no viewport 3D, aba **MCP for Blender**, e confira se o servidor está ligado na porta 9876 (veja `COMO_USAR.md`).

2. **Montar a cena.** Chame `execute_blender_code` com este código (é o mesmo de `scripts/bridge_smoke.py`):

   ```python
   import importlib, json, sys
   _src = "<RAIZ>/src"
   if _src not in sys.path:
       sys.path.insert(0, _src)
   for _nome in [n for n in sys.modules if n == "hof3d" or n.startswith("hof3d.")]:
       del sys.modules[_nome]
   import hof3d
   importlib.reload(hof3d)
   _resultado = hof3d.build_scene("<PLANO>")
   print(json.dumps(_resultado, ensure_ascii=False, default=str))
   ```

   O retorno traz `points` (quantos pontos entraram), `warnings` e `summary`. Os códigos de aviso são `ponto_sem_casamento` (chave fora do template, ponto descartado), `tratamento_desconhecido`, `ponto_livre_em_foto` (ponto livre em plano com foto de paciente, descartado) e `coordenada_invalida` (ponto livre com `x`, `y` inválido, descartado). Conte ao usuário quantos pontos entraram e liste os avisos em português. O plano `plans/reference-demo.json` tem 75 pontos e nenhum aviso; `plans/livre-demo.json` é a demonstração com 12 pontos livres, também sem aviso.

   Pontos livres (`point_key` vazio, clicados no **Rosto simétrico** do HOF PRO, `photo_id` nulo) são suportados e aparecem como `Ponto livre · <região>`. Planos reais exportados do HOF PRO ficam em `plans/local/` (ignorado pelo git; veja `COMO_USAR.md`).

3. **Conferir o resultado.** Tire uma imagem do viewport com `look` (`mode: "viewport"`, `shading: "solid"`, que é instantâneo). Em servidores mais antigos a ferramenta se chama `get_viewport_screenshot`. Descreva em uma ou duas frases o que aparece (cabeça cinza, marcadores coloridos nos pontos).

4. **Só quando o usuário pedir para renderizar** ("renderize", "gere as imagens", "renderize tudo"), rode pelo `execute_blender_code`, com a cena já montada:

   ```python
   import hof3d
   print(hof3d.render_all("<RAIZ>/out/<nome>", "<PLANO>"))
   ```

   `<nome>` é o caminho do plano sem `plans/` e sem `.json` (para `plans/reference-demo.json`, `reference-demo`; para `plans/local/ana.json`, `local/ana`). Isso grava as imagens, os vídeos, `cena.blend` e `manifest.json` em `out/<nome>/` e trava o Blender por alguns segundos; avise antes. Depois diga a URL da página: `http://127.0.0.1:8765/viewer/?plano=<nome>` (se `<nome>` tiver `/`, use `?plano=../out/<nome>`, porque nome com `/` é relativo a `viewer/`; suba com `make viewer`; se a porta 8765 estiver ocupada, use `make viewer PORTA=8766` e troque a porta na URL). Para imagens mais rápidas, `render_all(..., video=False)` pula os vídeos.

Pedidos como "aumente o volume do lábio e renderize de novo" ou "mostre o perfil": edite o arquivo do plano (a quantidade do ponto, por exemplo), rode o passo 2 de novo e depois o passo 4. Para ver outro ângulo sem renderizar tudo, use `look` com `mode: "camera"` depois de ativar a câmera `Cam_perfil_d`, `Cam_34d` ou `Cam_frente`.

Lembretes que valem para tudo o que você mostrar ou escrever:

- O resultado é ilustrativo. Aviso fixo, exatamente: `Ilustração gerada a partir do plano. Não é previsão de resultado.`
- Nunca use foto de paciente, nem peça ao usuário para anexar uma, nem monte plano feito sobre foto (`ponto_livre_em_foto`). Aceite qualquer caminho de plano que o usuário passar (por exemplo `plans/livre-demo.json` ou `plans/local/<nome>.json`), mas não copie plano real para fora de `plans/local/`, não o commite e não mostre `patient_id`, `title` ou `notes` na resposta.
