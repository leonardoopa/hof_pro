---
name: HOF PRO
description: Moldura lavanda, folha branca de trabalho e um campo violeta onde mora o rosto em traço.
colors:
  # tema claro, o padrão
  frame: "#e2d6f5"
  frame-muted: "#5a4f6e"
  bg: "#ffffff"
  surface: "#ffffff"
  surface-soft: "#f7f3fc"
  field: "#573e83"
  field-text: "#ffffff"
  field-muted: "#dccff2"
  field-line: "#7b66a2"
  field-face: "#cbb6f2"
  line: "#e6e0ef"
  line-strong: "#cfc4e0"
  text: "#2a2236"
  muted: "#645a77"
  primary: "#6c509c"
  primary-strong: "#573e83"
  primary-soft: "#ece4f7"
  on-primary: "#ffffff"
  ok: "#3a6b43"
  ok-soft: "#e2efe1"
  warn: "#80570c"
  warn-soft: "#f9ecd0"
  danger: "#a83742"
  danger-soft: "#f8e1e3"
  t-botox: "#7a55b8"
  t-preenchimento: "#c9446a"
  t-bioestimulador: "#96670f"
  t-skinbooster: "#00826a"
  t-outro: "#77717f"
  on-t: "#ffffff"
  studio: "#f8f5fd"
  studio-low: "#ebe4f7"
  # tema escuro
  frame-dark: "#120e18"
  frame-muted-dark: "#aba1bd"
  bg-dark: "#1b1526"
  surface-dark: "#221b30"
  surface-soft-dark: "#2a2239"
  field-dark: "#3a2d5c"
  field-text-dark: "#eee9f6"
  field-muted-dark: "#c9bce4"
  field-line-dark: "#5a4b80"
  field-face-dark: "#b9a2e8"
  line-dark: "#352c47"
  line-strong-dark: "#4d4164"
  text-dark: "#eee9f6"
  muted-dark: "#aba1bd"
  primary-dark: "#b9a2e8"
  primary-strong-dark: "#d0c0f5"
  primary-soft-dark: "#31284a"
  on-primary-dark: "#1d1530"
  ok-dark: "#92c78c"
  ok-soft-dark: "#22331f"
  warn-dark: "#e3b65c"
  warn-soft-dark: "#3b2f16"
  danger-dark: "#f2939a"
  danger-soft-dark: "#42232a"
  t-botox-dark: "#9d7fdd"
  t-preenchimento-dark: "#d96a88"
  t-bioestimulador-dark: "#b98a2e"
  t-skinbooster-dark: "#16a097"
  t-outro-dark: "#8f889c"
  on-t-dark: "#1d1530"
  studio-dark: "#2b2440"
  studio-low-dark: "#1f182c"
typography:
  display:
    fontFamily: "Jost, Figtree, system-ui, sans-serif"
    fontSize: "46px"
    fontWeight: 300
    lineHeight: 1.06
    letterSpacing: "-0.012em"
  display-compact:
    fontFamily: "Jost, Figtree, system-ui, sans-serif"
    fontSize: "34px"
    fontWeight: 300
    lineHeight: 1.06
    letterSpacing: "-0.012em"
  headline:
    fontFamily: "Jost, Figtree, system-ui, sans-serif"
    fontSize: "25px"
    fontWeight: 400
    lineHeight: 1.2
  title:
    fontFamily: "Jost, Figtree, system-ui, sans-serif"
    fontSize: "21px"
    fontWeight: 400
    lineHeight: 1.25
  figure:
    fontFamily: "Jost, Figtree, system-ui, sans-serif"
    fontWeight: 300
    lineHeight: 1.05
    fontFeature: "tnum"
  body:
    fontFamily: "Figtree, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  body-small:
    fontFamily: "Figtree, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Figtree, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: 1.5
  caption:
    fontFamily: "Figtree, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "12px"
    fontWeight: 600
    lineHeight: 1.5
  logo:
    fontFamily: "Jost, Figtree, system-ui, sans-serif"
    fontWeight: 200
    lineHeight: 1
    letterSpacing: "0.18em"
rounded:
  xs: "8px"
  sm: "12px"
  md: "16px"
  modal: "20px"
  lg: "24px"
  sheet: "32px"
  pill: "999px"
spacing:
  space-1: "4px"
  space-2: "8px"
  space-3: "12px"
  space-4: "16px"
  space-5: "20px"
  space-6: "24px"
  space-8: "32px"
  space-10: "40px"
  space-12: "56px"
components:
  button:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.sm}"
    padding: "9px 18px"
    height: "42px"
  button-hover:
    backgroundColor: "{colors.surface-soft}"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.sm}"
    padding: "9px 18px"
    height: "42px"
  button-primary-hover:
    backgroundColor: "{colors.primary-strong}"
  button-primary-on-field:
    backgroundColor: "{colors.field-text}"
    textColor: "{colors.field}"
    rounded: "{rounded.sm}"
    padding: "9px 18px"
    height: "42px"
  button-soft:
    backgroundColor: "{colors.primary-soft}"
    textColor: "{colors.primary-strong}"
    rounded: "{rounded.sm}"
    padding: "9px 18px"
    height: "42px"
  button-ghost:
    textColor: "{colors.muted}"
    rounded: "{rounded.sm}"
    padding: "9px 18px"
    height: "42px"
  button-ghost-hover:
    backgroundColor: "{colors.primary-soft}"
    textColor: "{colors.primary-strong}"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "10px 13px"
    height: "44px"
  chip:
    backgroundColor: "{colors.primary-soft}"
    textColor: "{colors.primary-strong}"
    typography: "{typography.caption}"
    rounded: "{rounded.pill}"
    padding: "3px 10px"
  chip-ok:
    backgroundColor: "{colors.ok-soft}"
    textColor: "{colors.ok}"
  chip-warn:
    backgroundColor: "{colors.warn-soft}"
    textColor: "{colors.warn}"
  chip-danger:
    backgroundColor: "{colors.danger-soft}"
    textColor: "{colors.danger}"
  filter:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.muted}"
    typography: "{typography.body-small}"
    rounded: "{rounded.pill}"
    padding: "5px 14px"
    height: "34px"
  filter-selected:
    backgroundColor: "{colors.primary-soft}"
    textColor: "{colors.primary-strong}"
  nav-item:
    textColor: "{colors.frame-muted}"
    rounded: "{rounded.sm}"
    padding: "8px 12px"
    height: "44px"
  nav-item-active:
    backgroundColor: "{colors.field}"
    textColor: "{colors.field-text}"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.md}"
    padding: "{spacing.space-5}"
  modal:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.modal}"
    padding: "{spacing.space-6}"
    width: "520px"
  field:
    backgroundColor: "{colors.field}"
    textColor: "{colors.field-text}"
---

# Design System: HOF PRO

## Overview

**Creative North Star: "O Retrato na Moldura"**

O HOF PRO é uma moldura lavanda, uma folha branca e um retrato. A moldura guarda a navegação e não sai do lugar. A folha é onde se trabalha: fundo liso, fios finos, texto ameixa. O retrato é o rosto em traço fino, que mostra de quem é o atendimento e o que foi feito, pelos pontos coloridos. Só ele ganha um campo violeta cheio.

O sistema tem um gesto forte, o campo violeta com o rosto, e o resto fica quieto em volta. Por isso a folha não empilha cartões nem usa sombra: a hierarquia vem do tamanho da letra fina do logotipo, do espaço e dos fios. O resumo chega em frase, com o número dentro, antes de chegar em lista.

Os dois temas têm o mesmo peso, e o papel sai sempre em cores claras.

**Key Characteristics:**
- Moldura lavanda cheia em volta de uma folha branca de canto arredondado.
- Campo violeta só com o rosto dentro: em traço no sistema, em retrato na página pública.
- Letra do logotipo, fina e grande, em títulos, nomes e números lidos de longe; Figtree no resto.
- Frase com o número dentro no lugar de bloco de número.
- Folha plana: sombra só no que flutua.
- Cinco cores de tratamento, conferidas para daltonismo, sempre com o nome ao lado.

## Colors

Uma família só, da lavanda à ameixa, com as cores vivas reservadas aos tratamentos. Cada nome é o da variável em `frontend/src/styles/tokens.css`, que é a fonte dos valores; o final `-dark` marca o tema escuro.

### Primary
- **Violeta de ação** (`primary`, #6c509c): botão principal, seleção, foco e a linha do rosto quando ele está na folha. `primary-strong` é a versão para texto (link, rótulo escolhido) e para o botão sob o cursor. `primary-soft` é o fundo de etiqueta, filtro escolhido e aviso informativo.
- **Violeta do campo** (`field`, #573e83): a área do rosto. Dentro dela o texto é `field-text`, o apoio é `field-muted`, os fios são `field-line` e o traço do rosto é `field-face`. No claro, `field` coincide com `primary-strong`; no escuro, não. Um não substitui o outro.

### Neutral
- **Lavanda da moldura** (`frame`, #e2d6f5): trilho, barra de cima, barra de baixo e a barra do próprio navegador. O texto apoiado nela é `frame-muted`.
- **Folha** (`bg` e `surface`, #ffffff): iguais no claro. No escuro, `surface` fica um degrau acima, para janela, menu e campo de formulário.
- **Névoa** (`surface-soft`, #f7f3fc): linha sob o cursor e campo só de leitura.
- **Ameixa** (`text`, #2a2236) e **Ameixa de apoio** (`muted`, #645a77): texto principal e texto que explica.
- **Fios** (`line`, #e6e0ef, e `line-strong`, #cfc4e0): o primeiro separa linhas e seções; o segundo contorna botão e campo.
- **Estúdio** (`studio`, #f8f5fd, e `studio-low`, #ebe4f7): fundo atrás do retrato no planejamento.
- **Papel** (`paper` e os `paper-*`): o que continua branco no tema escuro, com os mesmos valores do claro. Na página pública, a bandeja dos tratamentos, a etiqueta do lote, o termo e as peças da ficha.

### Tratamentos
- **Botox** (`t-botox`, #7a55b8), **Preenchimento** (`t-preenchimento`, #c9446a), **Bioestimulador** (`t-bioestimulador`, #96670f), **Skinbooster** (`t-skinbooster`, #00826a) e **Outro** (`t-outro`, #77717f): o ponto no rosto e a bolinha da legenda. Número escrito sobre a cor usa `on-t`. No campo violeta e sobre a foto, o ponto leva aro branco e as cores são sempre as do tema claro.

### Estados
- **Certo** (`ok`, #3a6b43), **Atenção** (`warn`, #80570c) e **Perigo** (`danger`, #a83742): texto na cor forte sobre o fundo `-soft` do mesmo estado.

### Named Rules
**Regra do campo do rosto.** A área violeta existe para o rosto em traço e só aparece com ele dentro: o atendimento aberto em Hoje, o alto da ficha, as sessões anteriores, a intercorrência com a região marcada, o mês em Relatórios, a prévia da busca rápida e a tela de entrada. Não serve de fundo para aviso, destaque ou cabeçalho comum. Na página pública (`/`), quem ocupa o campo é o retrato, na abertura, na ficha completa e no fecho; entre elas o campo se apaga, porque ali a cena é de trabalho. Dentro do sistema continua sendo o traço. Há duas exceções: no planejamento a faixa da ficha encolhe sem o rosto, porque o retrato grande está logo abaixo; e a arte de antes e depois pode sair com fundo violeta, porque ali o rosto é a foto. A mesma cor em marca pequena quer dizer "você está aqui": item atual do menu, linha escolhida que comanda o campo.

**Regra da cor de tratamento.** As cores `t-` dizem qual é o tratamento e mais nada: não viram estado, botão nem enfeite, e vêm com o nome do tratamento por perto.

**Regra da variável.** Componente não traz cor escrita à mão: usa a variável de `tokens.css`. É isso que faz o tema escuro e a impressão saírem certos. Os dois blocos escuros, o da escolha da pessoa e o do sistema, têm de ser iguais. `npm test` confere essa igualdade, a dos tokens de papel com o tema claro, o contraste mínimo de 4,5:1 nos dois temas e a letra mínima de 12 px.

## Typography

**Display Font:** Jost (com Figtree e a fonte do sistema como reserva)
**Body Font:** Figtree (com a fonte do sistema como reserva)

**Character:** A Jost fina é a letra do logotipo em tamanho cheio: geométrica, leve e calma. A Figtree faz o trabalho miúdo: rótulo, botão, tabela, aviso. As duas são servidas pelo próprio site, sem pedir nada a outro servidor.

### Hierarchy
- **Display** (300, 46px, 1.06; `display-compact`, 34px, até 900 px de largura): o título da tela, um por tela. O nome do paciente aberto no campo violeta usa a mesma letra, em tamanho fluido.
- **Headline** (400, 25px, 1.2): título de seção na folha e título de período, como o mês e a semana.
- **Title** (400, 21px, 1.25): nome de paciente e assunto de uma linha de lista.
- **Figure** (300, algarismos de mesma largura, 1.05; de 22 a 40 px conforme o lugar): hora, dia, valor e quantidade lidos de longe.
- **Body** (400, 15px, 1.5): texto. Parágrafo com até 78 caracteres por linha.
- **Body small** (400, 14px, 1.5): tabela e detalhe de uma linha.
- **Label** (500, 13px, 1.5): rótulo de campo e estado.
- **Caption** (500 ou 600, 12px, 1.5): etiqueta, contador e cabeçalho de tabela. É o menor tamanho permitido.

### Named Rules
**Regra do número de longe.** A classe `.figure` é do número que identifica a linha ou que se lê com o braço esticado: hora, dia, valor, quantidade, contagem do gráfico. Número dentro de tabela comum, texto corrido ou formulário fica em Figtree, com algarismos de mesma largura (`.num`) quando forma coluna.

**Regra da Jost grande.** A Jost nunca desce de 20 px. Rótulo, botão, célula de tabela e parágrafo são sempre Figtree.

**Regra da frase.** A tela que resume abre com uma frase que traz o número dentro, no modelo "5 pacientes atendidos e 30 aplicações em dezembro, até hoje.". A lista que explica vem depois. Não há fileira de blocos com número grande e rótulo embaixo.

## Layout

No computador, um trilho de 236 px à esquerda guarda logotipo, busca, menu em três grupos e a conta. A folha ocupa o resto, com 40 px de margem em cima e de 24 a 48 px dos lados, conforme a largura. O campo violeta encosta na borda da folha, como faixa ou coluna inteira; só as miniaturas do rosto (sessões anteriores e intercorrências) ficam soltas dentro da folha.

Tudo parte de um eixo à esquerda. Uma seção se separa da outra por espaço e por um título, com um fio quando precisa; linhas de lista têm de 44 a 72 px de altura. O espaço segue a escala de 4 px do arquivo de variáveis.

Três larguras mudam a composição:
- **900 px:** o trilho vira barra em cima e barra embaixo, com quatro telas e "Mais".
- **700 px:** tabela vira lista (`.table.stack`), com nome e valor principal na primeira linha e o resto embaixo.
- **560 px:** janela sobe da base da tela e ocupa a largura toda.

A página não rola de lado em 390 px. Em tela de toque, os alvos têm 44 px e os campos usam letra de 16 px, para o iPhone não aproximar a tela.

### Named Rules
**Regra do polegar.** No celular, a ação principal de uma tela de lista fica presa acima da barra de baixo, à direita, com ícone e palavra (`.btn.thumb`); a página ganha espaço no fim para a última linha não ficar atrás dela. Se a tela vazia já traz a ação no meio, ela não se repete ali.

**Regra do toque.** Tocar mostra; só um botão com nome muda alguma coisa. Todo gesto (passar o dedo na agenda, por exemplo) tem um botão à vista que faz o mesmo. Nada que encerre ou apague aparece embaixo do dedo que acabou de tocar.

**Regra da folha.** O trabalho acontece na folha, e a moldura só navega. Seção é título e fio. `.card` existe para um objeto separado de verdade e nunca vai dentro de outro cartão.

**Regra do papel claro.** O tema escuro vale só na tela, dentro de `@media screen`. Documento para imprimir usa a peça `Sheet` (`frontend/src/components/Sheet.jsx`), sai em cores claras com qualquer tema escolhido, mantém a cor dos pontos e deixa menu, barra e botões de fora. Os documentos montados no servidor (`backend/api/printing.py`) repetem a mesma folha.

## Elevation & Depth

Plano por padrão. A profundidade vem da troca de superfície (moldura, folha, campo) e dos fios. Sombra só marca o que está solto por cima do resto; no escuro, as mesmas três sombras ficam pretas e mais fortes.

### Shadow Vocabulary
- **Rente** (`box-shadow: 0 1px 4px rgba(42, 34, 54, 0.14)`): parte escolhida dentro de um controle e botão solto sobre a imagem.
- **Solta** (`box-shadow: 0 8px 28px rgba(66, 46, 104, 0.14)`): aviso que aparece e some.
- **Alta** (`box-shadow: 0 24px 64px rgba(42, 34, 54, 0.26)`): janela e menu aberto.

### Named Rules
**Regra da sombra que flutua.** Sombra só em menu, janela, aviso e controle solto sobre imagem. Folha, seção e cartão parados não têm sombra.

## Shapes

Cantos suaves, que crescem com o tamanho da peça: 8 px no detalhe, 12 px em botão, campo, item de menu e aviso, 16 px em cartão e linha de lista escolhida, 20 px na janela, 24 px na folha do celular e 32 px no canto da folha do computador. Etiqueta, filtro e contador são pílulas.

A forma que se repete é a linha: fio de 1 px entre linhas da lista, borda de 1 px em botão e campo, traço de ponta redonda no rosto. O ponto de aplicação é sempre um círculo cheio com aro. Lista vazia usa contorno tracejado, para parecer espaço a preencher.

## Components

### Buttons
Firmes e baixos, sem relevo.
- **Shape:** cantos de 12 px, altura mínima de 42 px (34 px na versão pequena, 44 px em tela de toque).
- **Primary:** fundo violeta de ação e texto claro, 9px por 18px de margem interna.
- **Hover / Focus:** o principal escurece para `primary-strong`; os outros ganham borda violeta e fundo névoa. O foco pelo teclado é um contorno de 2 px afastado 2 px. Ao apertar, o botão desce 1 px.
- **Secondary / Ghost:** o comum tem borda e fundo de folha; o suave (`soft`) tem fundo `primary-soft`; o discreto (`ghost`) só tem texto. `danger` é o comum com texto vermelho.
- **No campo violeta:** o principal vira branco com texto violeta, e os outros, um véu branco sobre o violeta.
- Cada superfície tem um botão principal: um na folha e, se houver item aberto, um no campo. A ação de linha mais usada fica à vista; as outras vão para as reticências (`ActionMenu`), que abrem para cima quando não cabem embaixo.
- Quando a tela tem uma sequência, o botão em destaque é o próximo passo dela, e muda junto: no planejamento, salvar, marcar como aplicado, começar outro.

### Chips
- **Style:** pílula de 12 px com peso 600, fundo suave e texto forte do mesmo tom. Estados `ok`, `warn` e `danger`.
- **State:** o filtro (`.filter`) é uma pílula com borda; escolhido, perde a borda e ganha `primary-soft`, com `aria-pressed`.
- **No celular:** os filtros da tela (`.filters.scroll`) e os atalhos de um campo (`.shortcuts`) ficam numa linha só, que rola de lado até a borda e se apaga nela, para se ver que continua.

### Cards / Containers
- **Corner Style:** 16 px.
- **Background:** folha, com fio de 1 px.
- **Shadow Strategy:** nenhuma, pela regra da sombra que flutua.
- **Internal Padding:** 20 px.

### Inputs / Fields
- **Style:** fundo de folha, borda `line-strong`, 12 px de canto, 44 px de altura, rótulo de 13 px em cima.
- **Focus:** borda violeta e anel de 3 px na mesma cor, a 26%.
- **Error / Disabled:** borda vermelha e a mensagem embaixo, com ícone; desligado perde opacidade. O aviso do que falta diz o quê e leva até lá.
- **Paciente:** toda janela que pergunta de quem é usa `PatientField`: os abertos há pouco, a busca por nome, telefone ou CPF e, depois de escolher, o rosto com os pontos e "Trocar".

### Navigation
- **Style:** item com ícone e nome, 44 px de altura, sobre a moldura. O atual ganha o fundo do campo, com canto de 12 px. Contador só onde algo pede ação, em vermelho.
- **Mobile:** barra embaixo com o nome sob cada ícone; o atual ganha uma pílula atrás do ícone. Na folha "Mais", toda ação tem nome, e "Fechar" fica onde estava o botão que a abriu.

### Lists and tables
- Lista é linha com fio, sem caixa. Em cada linha: o número de longe, o rosto pequeno quando há mapa, o nome, o apoio embaixo e o estado à direita.
- Dado curto que se repete numa linha vira texto com espaço ou vírgula entre as partes.

### Rosto em traço
A assinatura do sistema (`LineFace`). É o retrato de referência desenhado em linha, no mesmo sistema de coordenadas do planejamento, então o ponto cai no lugar exato em qualquer tamanho. Tem quatro tamanhos; nos dois menores entram só as linhas principais, com traço mais grosso. Trocar de paciente move os pontos sobre o mesmo rosto. Com `title`, é uma imagem com nome para o leitor de tela; sem ele, é decoração.

### Retrato da página pública
O mesmo retrato do planejamento, em relevo (`frontend/src/landing/portrait/`): vira até 20 graus para os lados e 8 para cima ou para baixo, recebe luz e mostra a malha. A foto não é retocada; só mudam ângulo, luz e enquadramento. Na história, o ponto é um botão de 44 px que acompanha o lugar no rosto em qualquer ângulo. Sem WebGL aparece a própria foto, de frente, no mesmo enquadramento.

### O que falta
Lista curta (`Checklist`) com o que já está certo e o que falta, cada falta com o caminho ao lado, em texto sublinhado. Aparece antes de começar um atendimento.

### Janela
Uma tarefa curta por vez, 520 px de largura, canto de 20 px, sombra alta. Fecha com Esc e devolve o foco a quem a abriu.

### Movimento
De 0,12 a 0,25 s, com uma curva só (`cubic-bezier(0.2, 0.7, 0.2, 1)`), para mostrar que algo mudou de estado. As exceções são a tela de entrada, em que o rosto se desenha uma vez, e a página pública. Quem pede menos movimento no aparelho não vê animação nenhuma dentro do sistema.

Na página pública, a rolagem conta a história e o movimento é parte do conteúdo:
- **A rolagem manda.** Ela é a do navegador, com o palco preso por `position: sticky`. Câmera, luz, peças e números são função do lugar na página, então voltar desfaz. Com mouse, o retrato ainda acompanha o cursor de leve. Nada prende a roda do mouse nem o teclado.
- **Nada se mexe sozinho,** a não ser a chegada: a luz sobe e a malha passa uma vez pelo rosto, em 2,4 s. Quem abre no meio da página não vê a chegada. Não há laço, vídeo nem som.
- **Cada movimento mostra uma ligação:** a peça sai do ponto que a gerou, a câmera vai até o ponto de que a cena fala. O que não liga nada fica parado.
- **O texto espera a câmera** e fica parado enquanto se lê. Cena escondida não recebe toque nem foco.
- **Com menos movimento,** as mesmas cenas aparecem prontas e trocam por opacidade em 0,3 s, sem giro, malha nem peça voando.
- **Só se desenha** quando algo mudou e o palco está à vista.

## Do's and Don'ts

### Do:
- **Abra** a tela de resumo com uma frase que traz o número dentro.
- **Use** `.violet` somente com um `LineFace` dentro ou, na página pública, com o retrato.
- **Escreva** o estado com palavra ou ícone; a cor só reforça.
- **Separe** os dados de uma linha com espaço, vírgula ou frase.
- **Use** as variáveis de `tokens.css` em toda cor, para os dois temas e o papel saírem certos.
- **Mostre** na tela vazia o que vai aparecer ali e a ação que começa.
- **Escreva** o botão com verbo claro e repita o verbo no aviso: "Salvar" gera "Salvo".
- **Confira** cada tela em 390 × 664 (celular com as barras do navegador à vista), no tema escuro e só com o teclado antes de entregar.

### Don't:
- **Não pinte** uma área de violeta sem o rosto, nem para dar destaque.
- **Não monte** fileira de blocos com número grande e rótulo embaixo, nem grade de cartões iguais com ícone.
- **Não ponha** cartão dentro de cartão, faixa colorida de um lado só em caixa arredondada, texto em gradiente nem sombra dura.
- **Não use** vidro (fundo translúcido com desfoque) em folha, menu ou janela. Só os controles soltos sobre o retrato do planejamento têm, porque a imagem precisa continuar visível.
- **Não escreva** rótulo em CAIXA ALTA, rótulo miúdo por cima do título nem letra abaixo de 12 px.
- **Não junte** dados com `·` ou `|`, não enfeite com travessão e não ponha `→` em botão ou link.
- **Não use** cor de tratamento para estado, botão ou enfeite.
- **Não dependa** só da cor para dizer um estado ou um tratamento.
