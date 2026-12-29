---
version: 1
slug: "frontend-src-today-todaypage-jsx"
primary_target: "frontend/src/today/TodayPage.jsx"
related_targets: []
---

# Hoje

Scope: tela inicial `/hoje`, a fila do dia. Visitor mode: Operate.
Audience and job: a dentista, no minuto antes de atender, precisa saber quem é o próximo, o que foi planejado, o que pode fazer mal a esse paciente e o que falta assinar.
Constraints: dados ocultos mascarados; nenhuma recomendação clínica; nenhum envio automático; funciona a 390 px.
Decision round: o responsável pediu para seguir sem perguntas; não houve página de decisão. A estrutura é a sorteada, não a primeira da lista.

## Direction contract

THESIS: Um dia, uma fila. Tudo o que a profissional tem para fazer hoje é uma lista só, na ordem de fazer. Recusa o painel padrão de blocos de números e grade de cartões.

OWN-WORLD: Moldura lavanda cheia, folha branca, tinta ameixa e um campo violeta onde só o rosto mora. Títulos em Jost 300 de 46 px, o peso do logotipo; interface em Figtree. O rosto em traço fino carrega pontos nas cores dos tratamentos, com aro branco: violeta, rosa, ouro e verde-água. Sem sombra em folha parada. (Amplificado em 2026-12-23, a pedido: "bolder em todo o projeto".)

STORY: Ela abre o app e entende quem é o próximo, vê o plano no rosto, lê alergia e gestação sem procurar, resolve o que falta com um toque e só então cuida do que cabe entre um atendimento e outro.

FIRST VIEWPORT: Trilho à esquerda (232 px). Data como título, contagem do dia ao lado e "Novo agendamento" à direita. Coluna de 400 px com a fila: hora, rosto pequeno com pontos, nome, procedimento, estado, e a marca do agora entre os itens. À direita, ocupando o resto, o item aberto num campo violeta: nome em 44 px, rosto grande com os pontos do plano, alertas, o que falta antes de começar e a ação principal "Abrir ficha". Assinatura de interação: trocar de paciente move os pontos sobre o mesmo rosto.

FORM: Fila de trabalho única com o item aberto ao lado, quarta de sete estruturas listadas. seed:14f2694fb979bc2a

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
