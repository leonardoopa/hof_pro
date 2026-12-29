# Cabeça 3D ligada ao plano do HOF PRO (Blender + Claude via MCP)

Data: 2026-12-22. Status: aprovado (o usuário delegou a aprovação ao assistente depois do brainstorming).

## Intenção

Reproduzir o fluxo do post de Jonathan Santana, em que o Claude anima um rig facial no Blender e um modelo de vídeo
"veste" o render cinza com um rosto real, só que ligado ao produto: o plano facial do HOF PRO vira uma cabeça cinza em 3D,
com os pontos de aplicação nos mesmos lugares da tela de planejamento e um efeito ilustrativo de antes e depois.

O resultado prova duas coisas:

1. o plano do HOF PRO (regiões, pontos, tratamento, quantidade) mapeia 1:1 para uma cabeça 3D;
2. o Claude consegue montar e ajustar essa cena no Blender pelo `mcp-for-blender`, e a saída (vídeo cinza) está pronta
   para servir de vídeo-guia ao Wan 2.2 Animate num passo futuro.

Público do protótipo: o próprio usuário (dono do produto), avaliando se a ideia merece entrar no HOF PRO.

## Objetivos

- Ler um plano no formato `PlanOut` da API do HOF PRO (`GET /plans/{id}`) e montar a cena no Blender.
- Cabeça construída a partir do mesh canônico do MediaPipe Face Mesh, o mesmo modelo cujos índices o `template.js` usa.
- Cada ponto do plano aparece no lugar correspondente da cabeça, colorido pelo tratamento (mesmas cores do `regions.js`).
- Efeito ilustrativo:
  - produtos em ml (preenchimento, bioestimulador, skinbooster, outro) incham a região, proporcional à quantidade;
  - toxina (U) reduz o movimento das expressões na região tratada, proporcional às unidades.
- Saídas: imagens (frente, 3/4 D, perfil D; antes e depois), dois vídeos cinza de expressões (antes e depois), a cena
  `.blend` e um `manifest.json` descrevendo tudo.
- O Claude conduz pelo MCP: monta a cena chamando o módulo e ajusta a pedido (câmera, intensidade, refazer render).
- O mesmo módulo roda sem interface (`blender -b`), o que permite testes automáticos e resultado reproduzível.
- Página web local que mostra o resultado e é testada com o `agent-browser` (Vercel).

## Fora do escopo

- Render realista (Wan 2.2 Animate, HappyWan). O vídeo cinza sai pronto para isso; a chamada fica para depois.
- Qualquer mudança no repositório `hof_pro` (sem botão "Exportar para 3D", sem deploy).
- Ajustar a cabeça ao rosto de um paciente. A cabeça é genérica (mesh canônico).
- Simular rugas finas. O mesh tem 468 vértices; a toxina aparece como menos movimento, não como pele lisa.
- Controles manuais de rig no Blender (opção C da conversa).

## Antiobjetivos (falha mesmo que funcione)

- Qualquer coisa que pareça promessa de resultado. Página e documentação dizem que é ilustrativo.
- Foto ou dado de paciente real. Só o plano de demonstração feito no rosto de referência.
- Telemetria do `mcp-for-blender` ligada.
- Alterar configuração global do Claude Code ou de outros clientes MCP. A configuração do MCP fica no projeto.
- Rodar instalador remoto via `curl | sh`.

## Restrições

- Mac Apple M5, 16 GB. Blender 5.3.1 via `brew install --cask blender`. `uv` via `brew install uv`.
- `mcp-for-blender` é GPL-3.0. Fica neste repositório separado e não entra no HOF PRO. Instalação do addon por
  `uvx mcp-for-blender install-addon`. Servidor MCP com `DISABLE_TELEMETRY=true`.
- Mesh canônico do MediaPipe (`canonical_face_model.obj`) é Apache-2.0: vai copiado com a licença e a origem anotadas.
- `template.js` e `regions.js` do HOF PRO vão copiados (com o commit de origem anotado) para que a posição dos pontos
  seja a mesma do produto por construção.
- Pasta: `~/Desktop/dev/hof_pro_3d`, repositório git local próprio, sem remoto.
- Subagentes com escopo pequeno, cerca de 20 a 25 minutos cada.

## Abordagens consideradas

- **A. Módulo Python + Claude via MCP (escolhida).** Pacote `hof3d` roda dentro do Blender e faz o trabalho
  determinístico. O Claude chama o módulo pelo `execute_blender_code` do MCP e ajusta a cena. Testável e reproduzível.
- **B. Claude monta tudo ao vivo, sem módulo.** Mais parecido com o post, mas cada sessão gera uma cena diferente;
  não dá para testar nem repetir.
- **C. Three.js no navegador.** Integraria fácil no HOF PRO, mas perde o fluxo Blender + Claude e o clay render.

O usuário escolheu, nesta ordem: cabeça ligada às regiões e pontos do HOF PRO; efeito ilustrativo de antes e depois
(opção B do "o que a cabeça faz"); protótipo isolado com página local (opção 1). A abordagem A foi escolha do assistente,
com o "como" delegado pelo usuário.

## Desenho

### Entrada

`PlanOut` em JSON: `points[]` com `region`, `point_key`, `treatment`, `amount`, `unit`, `x`, `y` (e `side` não existe
no `PlanOut`; ver abaixo). Campos extras são ignorados.

Fixture principal `plans/reference-demo.json`: plano de demonstração sobre o rosto de referência, com toxina em testa,
glabela e periorbital, e preenchimento em lábios, malar e mento. As quantidades são só de demonstração. Escrito à mão a
partir do `MODEL_TEMPLATE` (`modelFace.js`), com `id`, `patient_id`, datas e `totals` fictícios. *(Decisão do
assistente: a ferramenta só lê arquivo; não chama a API do HOF PRO, não precisa de login nem de paciente.)*

Fixtures de teste: plano vazio; plano com `point_key` desconhecido; plano com `point_key` vazio.

### Casamento dos pontos (2D do HOF PRO para 3D)

1. Projetar os 468 vértices do mesh canônico numa vista frontal ortográfica e normalizar para 0..1, como se fosse a
   saída do MediaPipe numa foto. O HOF PRO já tem essa projeção em `frontend/src/planning/fixtures/canonical-face.json`
   (usada pelo `template.check.mjs`); ela vai copiada junto com o `template.js`.
2. Rodar o `template.js` copiado (em Node) sobre esses pontos. Sai a lista de pontos sugeridos, cada um com `region`,
   `side`, `point_key`, `x`, `y`.
3. Para cada ponto do template, lançar um raio de frente para trás e pegar o ponto na superfície da cabeça. Grava-se
   `templates/canonical-3d.json` (gerado uma vez, versionado, com teste que regenera e compara).
4. Ponto do plano casa com o template por `(region, side, point_key)`. O `PlanOut` não traz `side`; ele é recalculado
   com o `assignSides` copiado do `regions.js` (regiões bilaterais: x menor que o centro médio dos pontos de testa e mento
   é o lado D; demais regiões: C). Ponto sem casamento não é desenhado e entra em `manifest.warnings`.

Convenção: "D" é o lado direito do paciente, que fica à esquerda da imagem frontal. Um teste confere isso na cena.

### Cabeça

- Mesh canônico (só o rosto) mais uma casca simples de crânio e pescoço gerada a partir da borda do rosto, para que os
  pontos de mandíbula e platisma caiam numa superfície e a cabeça pareça cabeça no perfil.
- Subdivisão para suavizar. Material cinza fosco. Render no Workbench (visual "clay").

### Efeitos (ilustrativos)

- **Volume (ml):** shape key `volume`. Cada ponto empurra os vértices ao longo da normal, com queda suave em torno do
  ponto. Raio e amplitude crescem com a raiz da quantidade e usam os ganhos por produto do `simulate.js`
  (preenchimento 1, bioestimulador 0,6, skinbooster 0,3, outro 0,8), com teto para não deformar o rosto.
- **Expressões:** shape keys `franzir` (glabela), `surpresa` (testa e sobrancelhas sobem) e `sorriso` (cantos da boca,
  bochechas e olhos apertando).
- **Toxina (U):** para cada expressão existe uma versão `_depois` em que o deslocamento perto de cada ponto com toxina é
  multiplicado por `1 - atenuação`, com atenuação crescente nas unidades e teto (nunca congela 100%).

### Saídas (`out/<nome-do-plano>/`)

- `cena.blend`.
- Imagens 1024 px em pose neutra: `antes_frente.png`, `antes_34d.png`, `antes_perfil_d.png` e as três de `depois_`.
  Mostram os marcadores dos pontos. Na pose neutra só o volume muda.
- Imagens de expressão, frente, no pico de cada expressão: `antes_franzir.png`, `antes_surpresa.png`,
  `antes_sorriso.png` e as três de `depois_`, sem marcadores. É aqui que a toxina aparece em imagem parada.
  *(Decisão do assistente, levantada na revisão: sem elas metade do plano de demonstração não apareceria nas imagens.)*
- Vídeos H.264 (saída FFMPEG do próprio Blender, sem ffmpeg externo), 24 fps, retrato 3:4: `antes.mp4` e `depois.mp4`,
  mesma sequência de expressões (neutro, franzir, neutro, surpresa, neutro, sorriso, neutro), sem marcadores, para
  servir de vídeo-guia ao Wan.
- `manifest.json`: plano de origem, lista de pontos desenhados (região, ponto, tratamento, quantidade, unidade, cor,
  posição 3D e posição 2D normalizada em cada imagem), avisos, arquivos gerados, versões (Blender, `hof3d`).

### Comando sem interface

`blender -b --python-exit-code 1 -P scripts/build.py -- --plan plans/reference-demo.json --out out/reference-demo`

### Claude pelo MCP

- `.mcp.json` do projeto com `uvx mcp-for-blender` e `DISABLE_TELEMETRY=true`.
- Comando do projeto (`.claude/commands/`) que orienta o Claude: abrir o plano, chamar
  `hof3d.build_scene(...)` via `execute_blender_code`, conferir com `get_scene_info` e screenshot, renderizar.
- `COMO_USAR.md` em português com o passo a passo: abrir o Blender, ligar o servidor do addon, abrir o Claude Code na
  pasta, pedidos de exemplo ("monte a cena do plano de demonstração", "aumente o volume do lábio e renderize de novo").
- Teste de ponte: script que fala direto com o socket do addon (porta local) e executa `hof3d.build_scene`, provando o
  caminho do MCP sem depender de uma sessão interativa. O servidor do addon depende do loop de eventos do Blender e não
  roda em `blender -b`, então esse teste abre o Blender com janela (script de partida liga o addon e o servidor), espera a
  porta, roda o build e fecha o Blender. Fica fora da suíte padrão, num alvo próprio (`make test-ponte`), e é executado
  uma vez na validação final. *(Decisão do assistente.)*

### Página local

- HTML estático (`viewer/`), servido com `python3 -m http.server`, lê `out/<plano>/manifest.json`.
- Mostra: imagens de antes e depois por ângulo, com comparação lado a lado; os dois vídeos tocando sincronizados; lista
  de pontos por região com tratamento e quantidade; marcadores sobre as imagens que mostram o nome do ponto ao passar o
  mouse ou focar; avisos do manifest; aviso fixo de que é ilustrativo e não é previsão de resultado.
- Visual alinhado ao HOF PRO (tipografia e cores do tema), em português.
- Teste com `agent-browser`: abre a página, confere imagens, vídeos, lista de pontos, marcadores e o aviso.

### Testes

- `pytest` sem Blender: leitura do plano, casamento de pontos, cálculo de raio, amplitude e atenuação.
- Node: o template copiado roda sobre o mesh projetado e bate com `templates/canonical-3d.json`.
- Blender sem interface: a cena tem a cabeça, um marcador por ponto casado, as shape keys, lado D à esquerda da
  câmera frontal, volume deslocando vértices perto do lábio e toxina reduzindo o `franzir` na glabela; o render gera os
  arquivos do manifest.
- Ponte do addon: build pelo socket.
- Página: roteiro do `agent-browser`.

## O que fica com quem constrói

- Forma exata das shape keys de expressão, constantes de raio, amplitude, atenuação e tetos.
- Geometria da casca de crânio e pescoço.
- Enquadramento das câmeras, luz do Workbench, duração de cada expressão no vídeo.
- Layout fino da página, dentro do que está descrito acima.
