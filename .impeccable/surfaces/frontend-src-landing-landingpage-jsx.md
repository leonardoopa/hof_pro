---
version: 1
slug: "frontend-src-landing-landingpage-jsx"
primary_target: "frontend/src/landing/LandingPage.jsx"
related_targets: []
---

# Landing page

Scope: página pública em `/`, para quem não tem sessão. Visitor mode: Persuade.
Audience and job: cirurgiã-dentista com CRO que faz harmonização e atende quase sozinha; precisa entender em segundos o que é, por que não é mais uma agenda, e assinar. A assinatura é combinada pelo WhatsApp; a conta só é criada depois do pagamento, pelo link de convite.
Proof: o próprio produto, com a demonstração no retrato e capturas do sistema com pacientes "(Demo)". Sem clientes nem números inventados; depoimentos de exemplo só em desenvolvimento.
Constraints: identidade do DESIGN.md; sem dose sugerida; claro e escuro; de 320 a 1440 px sem rolagem lateral; movimento reduzido; sem WebGL. Retrato sem retoque.
Unresolved: política de privacidade e termos de uso ainda não existem.

## Direction contract

THESIS: Retrato vivo. Um rosto de verdade em que se trabalha: a visitante marca um ponto e a rolagem mostra o que ele vira. O rosto é simétrico, e a página também; a rolagem quebra a simetria para mostrar cada etapa e a refaz no fim. Recusa o herói com captura de tela, a folha com um desenho ao lado e a grade de recursos com ícone.

OWN-WORLD: Campo violeta de parede com o retrato do planejamento, que gira pouco, recebe luz e mostra a malha. Ao sair da abertura o violeta se apaga e a cena vira mesa de trabalho; ele volta na ficha completa e no fecho. Peças brancas de papel, nos dois temas, saem dos pontos. Jost 300 em tamanho de cartaz, Figtree no resto, pontos nas cores dos tratamentos com aro branco. O preço é a maior letra das seções.

STORY: Ela toca no rosto e a rolagem segue o ponto: plano, estoque, termo, orçamento, retorno e a ficha completa em volta do rosto. Depois o dia inteiro numa tela, o protocolo de oclusão, a segurança, o preço, as dúvidas, e o fecho com os pontos que ela marcou.

FIRST VIEWPORT: Violeta de borda a borda, com o cabeçalho só em texto. O retrato no eixo, do alto da tela até a bandeja que escolhe o tratamento. O título se reparte dos dois lados, na altura dos olhos, em até 76 px; embaixo, uma frase à esquerda da bandeja e "Assinar" à direita. Até 900 px, título, frase e botão em cima, no eixo, e o rosto com a bandeja embaixo. Assinatura de interação: o ponto marcado segue por toda a página.

MOTION: A rolagem nativa move a câmera, a luz, as peças e os números; voltar desfaz. A única coisa que anda sozinha é a chegada, em 2,4 s: a luz sobe e a malha passa uma vez. O texto espera a câmera e fica parado enquanto se lê. Com movimento reduzido, as mesmas cenas prontas, trocadas por opacidade em 0,3 s. Regras em DESIGN.md, "Movimento".

FORM: Palco preso com o retrato e sete cenas; depois, seções em rolagem comum, com o dia e a oclusão também presos. seed: none (pinned): o responsável pediu o retrato do sistema no lugar do traço e uma rolagem no nível da página de referência. Desenho em `docs/superpowers/specs/2026-12-26-landing-retrato-vivo-design.md`.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
