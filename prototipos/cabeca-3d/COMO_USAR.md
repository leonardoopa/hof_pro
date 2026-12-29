# Como usar

Passo a passo para montar a cabeça 3D cinza de um plano do HOF PRO, com o Claude Code e o Blender.

> Ilustração gerada a partir do plano. Não é previsão de resultado.
>
> Nunca use foto de paciente aqui. O projeto só trabalha com planos fictícios (`plans/reference-demo.json`, `plans/livre-demo.json`) e fixtures de teste.
>
> Plano real do HOF PRO entra só em `plans/local/`, que o `.gitignore` ignora (o JSON traz `patient_id` e texto livre). Antes de salvar, apague `notes` e `title` do arquivo. Nunca use plano feito sobre foto de paciente: não funciona (`ponto_livre_em_foto`) e não deve ser guardado aqui.

## 1. Instalar (uma vez)

```bash
brew install --cask blender && brew install uv && npm install -g agent-browser && agent-browser install && uvx mcp-for-blender==2.7.0 install-addon
make env        # confere tudo e diz o que falta
```

O instalador do addon copia o módulo `blender_mcp` para `~/Library/Application Support/Blender/5.3/scripts/addons/blender_mcp.py`.

**Ligar o addon (uma vez).** Copiar o arquivo não liga o addon. Ligue de um destes dois jeitos:

- Pela janela: abra o Blender, **Edit > Preferences > Add-ons**, procure **MCP for Blender** e marque a caixa. Feche o Blender normalmente para ele salvar as preferências.
- Sem janela, sem mexer em mais nada nas preferências:

  ```bash
  /Applications/Blender.app/Contents/MacOS/Blender -b --python-expr "import bpy; bpy.ops.preferences.addon_enable(module='blender_mcp'); bpy.ops.wm.save_userpref()"
  ```

Nas preferências do addon, deixe **Allow Telemetry** desligado (é o padrão). O `.mcp.json` já manda `DISABLE_TELEMETRY=true` para o servidor.

## 2. Abrir o Blender e ver o servidor ligado

1. Abra o Blender normalmente (sem `--factory-startup`, que desliga o addon).
2. No viewport 3D aperte `N` e abra a aba **MCP for Blender**.
3. O servidor sobe sozinho (partida automática) na porta 9876. Com ele ligado, a aba mostra o botão **Disconnect**; se estiver parado, o botão é **Connect to MCP server**: clique nele.

Se a aba não aparece ou a porta 9876 não abre, o addon não está ligado: volte ao passo "Ligar o addon". Confira a ponte sem usar o Claude com `make test-ponte`.

## 3. Abrir o Claude Code nesta pasta

```bash
cd prototipos/cabeca-3d   # a partir da raiz do repositório hof_pro
claude
```

Na primeira vez, o Claude Code pergunta se confia no servidor `blender` do `.mcp.json`: aprove. O servidor roda com `uvx mcp-for-blender==2.7.0` e a telemetria desligada. A configuração vale só para esta pasta; nada é alterado no Claude Code global.

O servidor oferece várias ferramentas (inclusive de geração em nuvem, como `generate_3d` e `render_cloud`). Este projeto só precisa de `get_scene_info`, `execute_blender_code` e `look`. Não envie nada de paciente para serviços externos.

## 4. Montar a cena

```text
/montar-cena plans/reference-demo.json
```

O Claude confere o servidor, monta a cena pelo `execute_blender_code` (`hof3d.build_scene`), diz quantos pontos entraram (75 no plano de demonstração) e mostra o viewport.

Pedidos de exemplo depois de montar:

- "aumente o volume do lábio e renderize de novo"
- "mostre o perfil"
- "renderize tudo"

Renderizar tudo grava `out/<nome>/` (12 imagens 768x1024, 2 vídeos 720x960, `cena.blend` e `manifest.json`) e trava o Blender por alguns segundos.

## 5. Rodar sem janela

```bash
make build                          # plans/reference-demo.json -> out/reference-demo (cerca de 5 s)
make build PLANO_BUILD=livre-demo   # plans/livre-demo.json -> out/livre-demo
```

`PLANO_BUILD=<nome>` monta `plans/<nome>.json` em `out/<nome>/`; a página abre com `?plano=<nome>`.

### Plano do HOF PRO com pontos clicados (pontos livres)

No HOF PRO, a profissional faz o plano no **Rosto simétrico** (o rosto de referência, sem foto de paciente), escolhe o tratamento e clica na foto onde quiser. Esses pontos chegam sem nome (`point_key` vazio) e aqui viram **pontos livres**: a posição na cabeça sai da coordenada `x`, `y` do clique, casada com os 75 pontos sugeridos do rosto de referência. Na página eles aparecem como `Ponto livre · <região>`. Pontos sugeridos (com nome) e livres podem estar no mesmo plano.

1. No HOF PRO, abra o plano do paciente feito no **Rosto simétrico** (confira que não é um plano sobre foto).
2. Abra o DevTools do navegador (`Cmd+Option+I`) e vá na aba **Network**. Recarregue a página do plano (ou abra o plano de novo), clique na requisição `plans/<id>`, aba **Response**, e copie o conteúdo (é o JSON `PlanOut`). A API exige token Bearer e não há botão de exportar, por isso é por aqui.
3. Salve em `plans/local/<nome>.json` (crie a pasta se faltar; ela é ignorada pelo git). Confira que `photo_id` é `null` e apague `notes` e `title` antes de salvar.
4. Rode `make build PLANO_BUILD=local/<nome>`. Isso monta `plans/local/<nome>.json` em `out/local/<nome>/`.
5. Rode `make viewer` e abra `http://127.0.0.1:8765/viewer/?plano=../out/local/<nome>`. Nome com `/` no `?plano=` é relativo à pasta `viewer/`, então o `../out/` é obrigatório (`?plano=local/<nome>` não acha o resultado).

Limitação: ponto livre só funciona no rosto de referência. Num plano feito sobre **foto de paciente** (`photo_id` preenchido), cada ponto livre é ignorado com o aviso "Ponto livre em foto de paciente: só o rosto de referência é suportado." (os pontos com nome continuam). Ponto livre com coordenada inválida também é ignorado, com aviso.

## 6. Ver a página de antes e depois

```bash
make viewer     # http://127.0.0.1:8765/viewer/?plano=reference-demo
```

Se a porta 8765 estiver ocupada por outro projeto, escolha outra: `make viewer PORTA=8766` e abra `http://127.0.0.1:8766/viewer/?plano=reference-demo`. O teste da página usa a variável própria: `HOF3D_PORTA=8766 make test-viewer`.

## 7. Usar o vídeo cinza no Wan 2.2 Animate (depois)

O `out/<nome>/antes.mp4` e o `depois.mp4` podem servir de vídeo de movimento para o Wan 2.2 Animate, no Replicate ou em placa de vídeo alugada. Teste **só com o seu próprio rosto ou com imagens de banco de imagens**. Nunca com foto ou vídeo de paciente.

## Se algo der errado

| Sintoma | O que fazer |
| --- | --- |
| `make test-ponte` falha com "a porta 9876 não abriu em 60 s" | O addon está desligado: ligue em **Edit > Preferences > Add-ons > MCP for Blender** (ou use o comando sem janela acima) e confira que **Auto-Start Server** está marcado. |
| `make test-ponte` diz que a porta 9876 já está em uso | Há outro Blender com o servidor aberto. Feche-o; o teste não fecha processos que não abriu. |
| O Claude não vê o servidor `blender` | Rode `claude` dentro desta pasta, aprove o servidor do `.mcp.json` e confira que o Blender está aberto. |
| `/montar-cena` falha com `ModuleNotFoundError: hof3d` | O caminho `src/` não entrou no `sys.path`: o comando precisa do caminho absoluto da raiz do projeto. |
| A página mostra "Ponto livre em foto de paciente" | O plano foi feito sobre uma foto (`photo_id` preenchido). Refaça no Rosto simétrico do HOF PRO; ponto livre em foto de paciente não é suportado. |
| Mudei algo em `src/hof3d/` e não pegou | Rode `/montar-cena` de novo: o trecho recarrega o pacote e os módulos dele antes de montar. |
