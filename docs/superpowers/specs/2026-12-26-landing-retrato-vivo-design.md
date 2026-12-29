# Landing "Retrato vivo"

Data: 2026-12-26. Substitui a parte visual de `2026-12-26-landing-page-design.md`; preço, depoimentos, rota e limites de lá continuam valendo.

O responsável pediu: trocar o rosto em traço da página pública pelo retrato simétrico que o sistema já usa, e uma experiência de rolagem no nível de `landing-page-money-flow.vercel.app`. Pediu também para aprovar spec e plano sem esperar por ele. As escolhas marcadas como **(nossa)** podem ser corrigidas.

## Para quê

A página atual explica bem, mas é uma folha com um desenho ao lado. Quem abre precisa ver, nos primeiros segundos, algo que nenhuma agenda ou prontuário mostra: um rosto de verdade em que se trabalha. A rolagem conta o que acontece depois do toque.

## O que a referência ensina

Um objeto (lá, o celular) atravessa a página inteira. A tela fica presa, a rolagem move a câmera, as peças saem do objeto e os números correm. Ela não é um laço infinito: é uma história longa e contínua. **(nossa leitura de "scroll infinito")**

## Caminhos considerados

- **A. Retrato vivo (escolhido, nossa).** A foto do sistema ganha relevo com os 468 marcos do rosto e vira um objeto 3D: gira pouco, recebe luz, mostra a malha. Os pontos continuam tocáveis. Testado antes de escolher: o rosto continua o mesmo.
- **B. Cabeça 3D modelada.** Pesada, e o resultado não é o retrato pedido. O protótipo do Blender segue em espera.
- **C. Vídeo pré-gravado controlado pela rolagem.** Muitos megabytes, e os pontos deixam de responder ao toque.

## Ideia central

O rosto é simétrico, e a página também. O retrato abre no eixo da tela, com o título repartido dos dois lados. A rolagem quebra a simetria para mostrar cada etapa e a refaz no fim, com a ficha completa em volta do rosto. O fecho repete a abertura, com os pontos que a visitante marcou.

## O retrato

- Fonte: `frontend/public/reference-face.webp`, sem retoque. Só mudam ângulo, luz e enquadramento.
- Relevo gerado por script a partir de `reference-face.json` (lugar na foto) e `canonical-face.json` (profundidade), gravado como dado pequeno. Fora do rosto, uma forma de crânio e pescoço.
- WebGL puro, sem biblioteca. Sem WebGL, com contexto perdido ou antes de carregar, aparece a própria foto no mesmo enquadramento, e tudo segue funcionando.
- Giro até 20 graus para os lados e 8 para cima ou para baixo. Foto até 1,45 vez a altura da tela.
- A luz tem piso: nenhuma parte do rosto some no preto.
- Os pontos são HTML, projetados pela mesma conta do relevo. Toque acha o ponto mais perto em até 48 px; cada ponto também é um botão com nome.
- Com mouse, o rosto acompanha o ponteiro de leve (até 6 graus). Na chegada, a luz sobe e a malha passa uma vez, em até 2,4 s. Depois disso nada se mexe sozinho.

## A história (uma tela presa, sete cenas)

Cada cena tem fundo, câmera e luz próprios. Textos de título e apoio são os já aprovados na versão atual, salvo onde indicado.

1. **Início.** Campo violeta. Retrato no centro com quase toda a altura. Título à esquerda ("O prontuário da harmonização") e à direita ("começa no rosto."), na altura dos olhos. Embaixo, frase à esquerda e "Criar conta" à direita. Bandeja de tratamentos no eixo.
2. **Plano.** O fundo clareia para o estúdio. A câmera chega perto, o rosto vai para a direita e vira para o texto. A malha desce com a rolagem, e cada ponto acende junto com a sua linha na lista.
3. **Estoque.** O rosto passa para a esquerda. Um fio sai do ponto e puxa a etiqueta do lote; o saldo corre do valor de antes para o de depois.
4. **Termo.** A folha do termo sobe em perspectiva sobre o rosto e a assinatura se escreve com a rolagem.
5. **Orçamento.** Rosto de frente, com as linhas dos terços. Os valores somam até o total.
6. **Retorno.** Os meses passam até a data de cada produto, e a luz atravessa o rosto como dias passando. A mensagem do WhatsApp aparece pronta, sem ser enviada.
7. **Ficha.** Volta o violeta e o rosto de frente. As cinco peças saem do rosto em 3D e se arrumam em volta dele, metade de cada lado. Título novo: "Tudo isso saiu de 4 pontos no rosto.", com o número real de pontos (singular com um; sem pontos, "Marque um ponto no rosto e a ficha se monta aqui.").

O que a visitante marca vale em todas as cenas. Sem pontos, cada cena mostra "Marque um ponto no rosto para ver esta etapa.".

## Depois da história

- **O dia.** A tela Hoje chega deitada em perspectiva, a câmera passa por três lugares dela (a fila, a alergia, o que falta antes de começar) e termina de frente, com a agenda no celular ao lado.
- **Oclusão.** Cronômetro em tamanho de cartaz que corre com a rolagem, ao lado da captura do protocolo. A página não descreve a conduta.
- **Segurança.** Os quatro fatos atuais, em lista grande.
- **Depoimentos.** Só em desenvolvimento, como hoje, sem rosto ao lado do nome: a foto da modelo não pode parecer a de quem fala.
- **Preço.** R$ 39,90 é o maior texto da página.
- **Dúvidas.** As seis atuais.
- **Fecho.** O retrato de novo no eixo, com os pontos marcados, "Comece pelo" à esquerda, "próximo paciente." à direita e "Criar conta".

Decisão posterior do responsável (2026-12-27): a conta só é criada depois do pagamento. Onde este desenho diz "Criar conta", a página diz "Assinar" e abre o WhatsApp; o cadastro passou a pedir convite.

O cabeçalho acompanha a página, muda de cor com o fundo e mostra "Criar conta" depois da abertura.

## Movimento

- Rolagem nativa, com `position: sticky`. Nada sequestra a roda do mouse nem trava o teclado.
- Sem GSAP **(nossa)**: a suavização são poucas linhas, e as cenas leem o progresso por variável de CSS. Menos peso e nenhuma dependência nova.
- Só se desenha quando algo mudou e o palco está à vista.
- Com movimento reduzido: as mesmas cenas, sem câmera correndo, giro, malha ou peças voando. Cada cena aparece pronta, por troca de opacidade.

## Celular

Até 900 px, o rosto fica preso na metade de cima e o conteúdo da cena na de baixo. Cada cena cabe em 390×664 sem cortar texto. Listas longas mostram as primeiras linhas e "e mais N".

## Limites

- DESIGN.md vale inteiro: Jost fina nos títulos, nada menor que 12 px, sem rótulo em caixa alta, sem `·`, sem seta em botão, sem degradê em texto, sem cartão dentro de cartão, cores de tratamento só para tratamento, claro e escuro com o mesmo cuidado.
- Violeta só com o rosto dentro, como hoje. O retrato passa a poder ocupar esse campo na página pública; a regra entra no DESIGN.md.
- Sem dose sugerida, sem promessa de resultado, sem antes e depois encenado.
- Nenhum link ou botão dentro de cena escondida.
- Alvo de toque de 44 px, contraste AA, foco visível e nunca coberto.

## Não faz parte

Vídeo, som, laço infinito, cobrança de assinatura, política de privacidade e mudanças dentro do sistema.

## Pronto quando

- A página roda em claro e escuro, em 1440×900, 1024×768, 820×1180, 390×664 e 320×568, sem rolagem lateral e sem texto cortado.
- Marcar um ponto muda estoque, orçamento, retorno e a ficha final.
- Sem WebGL e com movimento reduzido, tudo continua legível e tocável.
- `npm test`, o build, o detector do Impeccable e a suíte do Playwright passam; a conferência visual foi feita com o agent-browser.
