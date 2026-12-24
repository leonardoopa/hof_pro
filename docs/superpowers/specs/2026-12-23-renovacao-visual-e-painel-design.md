# Renovação visual, tela Hoje e recursos da pesquisa

Data: 2026-12-23. Status: em implementação. O responsável pediu o projeto mais bonito, com recursos escolhidos a partir
de pesquisa na internet, e a branch pronta para testar, sem rodada de perguntas. As escolhas abaixo são do assistente e
estão ditas uma a uma para poderem ser recusadas.

## Intenção

O HOF PRO funciona, mas parece um painel genérico: tudo é cartão branco com tabela, a primeira tela é uma lista de nomes
e o que o produto tem de único, o mapa do rosto, só aparece numa aba. A renovação faz o rosto virar o índice do sistema e
põe na frente o que a profissional precisa ver no minuto antes de atender.

## O que a pesquisa mostrou

| Achado | Fonte | O que vira |
| --- | --- | --- |
| Apps de injetáveis repetem a última sessão e abrem mapas antigos com um toque | [Zenoti](https://www.zenoti.com/thecheckin/injectable-filler-clinic-management-guide), [Injector Planner](https://apps.apple.com/app/id6754227858) | Sessões anteriores no planejamento |
| O preparo do atendimento (alertas, consentimento pendente, histórico) fica num painel do dia | Zenoti, [Injekt](https://apps.apple.com/app/id6758218555) | Tela Hoje e alertas clínicos no cabeçalho |
| Triagem antes de aplicar: gestação, doença neuromuscular, alergia, infecção, medicação | [Pabau](https://pabau.com/templates/anti-wrinkle-treatment-note/), [PMC8279269](https://pmc.ncbi.nlm.nih.gov/articles/PMC8279269) | Os alertas saem da anamnese que já existe |
| Antes e depois: só com autorização prévia, nome e inscrição do profissional na imagem, sem promessa, sem procedimento em andamento | [Resolução CFO-196/2019](https://website.cfo.org.br/wp-content/uploads/2019/01/Resolu%c3%a7%c3%a3o-CFO-196-2019.pdf) | Arte de antes e depois com as travas da norma |
| Instalar no celular pede só manifesto e ícones | [MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_Installable) | App instalável, sem guardar dado de paciente no aparelho |

Não há consenso formal para a revisão da toxina em 15 dias, nem prova firme de que lembrete por WhatsApp reduz falta. Os
dois entram como organização do atendimento, sem número prometido.

## Identidade: evoluir, não trocar

A paleta lavanda e o logotipo "HOF" fino vêm do mockup do responsável. Mudam o compromisso e o acabamento:

- **Trilho lavanda** na navegação e tinta ameixa nos textos, no lugar do branco com cinza.
- **Jost**, a fonte do logotipo, nos títulos de página (peso 300) e nos nomes (400). **Figtree** no resto da interface.
  As duas passam a ser servidas pelo próprio site: hoje o navegador da clínica chama o Google a cada visita.
- **Rosto em traço fino** (`planning/lineFace.js`): o retrato de referência desenhado em linha, no mesmo sistema de
  coordenadas da foto. É a assinatura visual: identifica paciente, sessão e relatório pelos pontos coloridos.
- **Cores dos tratamentos** refeitas: as atuais falham no teste de daltonismo e de distinção entre preenchimento e
  bioestimulador. As novas passam nos dois temas. Claro: botox `#7a55b8`, preenchimento `#d9607f`, bioestimulador
  `#b9851c`, skinbooster `#0f938b`, outro `#8b8696`. Escuro: `#9d7fdd`, `#d96a88`, `#b98a2e`, `#16a097`, `#8f889c`.
- Saem as barras coloridas na lateral de cartão, o link azul do navegador em botões e os cartões dentro de cartões.

## Escopo

1. **Casca.** Navegação em três grupos (dia, acompanhamento, gestão) com contador em Retornos, Pendências e Estoque;
   busca rápida; menu do usuário. No celular, barra inferior com nome em cada item e "Mais" para o resto.
2. **Entrar e criar conta.** Rosto em traço que se desenha uma vez, com os pontos entrando depois.
3. **Hoje** (`/hoje`, nova tela inicial). Uma fila só: atendimentos do dia em ordem e, depois deles, o que cabe entre um
   e outro (confirmar o próximo dia, revisão da toxina, retornos vencidos, pendências graves, lotes, valores em aberto).
   Item escolhido abre ao lado: rosto com os pontos do plano, alertas, o que falta antes de começar e as ações. Trocar de
   paciente move os pontos sobre o mesmo rosto.
4. **Ficha do paciente.** Alertas clínicos sempre visíveis; abas com estado (feito, atenção); próximo horário e última
   aplicação no cabeçalho.
5. **Sessões anteriores no planejamento.** Mapas pequenos por sessão, "Usar estes pontos" (sem lote) e "Ver por baixo".
   Fica atrás de um botão: o rosto continua ocupando a tela, como o responsável pediu.
6. **Arte de antes e depois** em 4:5, 9:16 e 1:1, montada no navegador.
7. **Meu perfil.** Nome, título e CRO, que assinam documentos e a arte.
8. **Agenda.** Visão de dia (padrão no celular) e semana, linha do agora, confirmação por WhatsApp.
9. **Relatórios.** Evolução de seis meses e mapa do mês no rosto, sempre com a tabela.
10. **Ficha completa** para imprimir ou salvar em PDF.
11. **Instalar no celular.**
12. **Acabamento das outras telas**, tabelas legíveis no celular e correções: idade calculada em UTC adianta um dia no
    Brasil; busca e listas sem estado de carregamento.

## Regras

- **Alertas** saem das respostas "sim" da versão atual da anamnese, na ordem: alergias, gestante-lactante,
  infeccao-ativa, coagulacao, reacao-previa, autoimune, doenca-sistemica, medicamentos, oncologico, isotretinoina,
  queloide, herpes, preenchimento-permanente. `fumante` e `procedimentos-previos` não são alerta. Alergia em vermelho, o
  resto em âmbar: é destaque de leitura, não classificação de risco. Anamnese ausente não é "sem alertas": a tela diz que
  não foi preenchida.
- **Dados ocultos:** nome vira "Dados ocultos", sem telefone, sem detalhe de alerta e sem mapa.
- **Revisão da toxina:** pacientes cuja última toxina foi há 12 a 30 dias, sem agendamento de hoje em diante e sem
  atendimento realizado depois do décimo dia. Texto na tela: "lembrete de atendimento, não recomendação clínica".
- **Mensagem de confirmação** não cita o procedimento: é dado de saúde indo para fora do sistema.
- **Arte de antes e depois:** exige autorização de uso de imagem assinada e não revogada, nome e CRO preenchidos. O
  servidor confere e grava na auditoria antes de liberar o arquivo. Nome do profissional e CRO saem na imagem e não podem
  ser retirados. Nome do paciente nunca sai. A foto só é alinhada e recortada. A tela lembra que foto do procedimento em
  andamento não pode ser publicada.
- **Nenhuma migração.** Tudo é derivado do que já está guardado.

## Fora do escopo

Aniversário, NPS, indicação, envio automático, calculadora de dose, IA (decisões anteriores do README). Kit de
emergência e modelos de plano ficam para depois porque pedem dado novo no banco. Troca de senha também fica.

## Pronto quando

- As 12 partes funcionam no computador (1280 px ou mais) e no celular (390 px), nos temas claro e escuro.
- pytest em SQLite e PostgreSQL, `npm test`, build e Playwright passam.
- Contraste AA, foco visível, teclado e movimento reduzido conferidos.
- README descreve o que existe, e `DESIGN.md` registra o sistema visual.

## Ajuste de 2026-12-23: mais ousado em todo o projeto

Pedido do responsável depois do primeiro desenho. Um movimento só, levado até o fim, e o resto quieto em volta dele:

- **O rosto em traço ganha um campo violeta.** Ele deixa de ser ilustração dentro de um cartão branco e passa a ocupar, grande,
  um campo cheio na cor `--field`. Só o rosto usa esse campo: Hoje, cabeçalho da ficha, sessões anteriores, relatórios, login.
- **Moldura lavanda, folha branca.** Trilho e barras formam uma moldura lavanda de verdade; o trabalho acontece numa folha
  branca com fios finos, sem cartão sobre fundo cinza.
- **Letra do logotipo em tamanho cheio.** Título de tela em Jost 300 com 46 px (34 px no celular); hora, dia e valor que se
  leem de longe usam a mesma letra. Rótulo, botão e tabela continuam em Figtree.
- **Frase no lugar de blocos de números.** Relatórios, financeiro, retornos e pendências abrem com uma frase que traz o número
  dentro, em vez de uma fileira de caixas.
- Fica igual: nome, logotipo, matiz lavanda, retrato de referência, fluxo e textos das telas.
