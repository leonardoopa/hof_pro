# Celular: agenda fácil de mexer e telas que se explicam

Pedido: depois do teste no celular, a agenda ficou ruim de mexer; o projeto todo precisa ser mais intuitivo.

## O que o teste mostrou

Medido em 390 × 664, a área que o Safari deixa livre num iPhone.

| Tela | Problema |
|---|---|
| Agenda | Cabeçalho de 230 a 350 px com quatro jeitos de trocar a data. A grade gasta a tela com horas vazias: cabem uns dois atendimentos |
| Agenda | O fundo inteiro da grade é botão: um toque para rolar abre "Novo agendamento" |
| Agenda | Tocar num atendimento abre um formulário comprido, com "Compareceu" e "Faltou" pequenos e "Cancelar horário" fora da tela |
| Agendamento | Lista com todos os pacientes, sem busca, e três seletores de data e hora |
| Ficha | A faixa violeta com o nome ocupa 5/6 da tela em toda etapa. Em Intercorrências o botão de emergência nasce cortado. Das sete abas aparecem duas e meia |
| Outras | Ação principal só com ícone, longe do polegar; perfil, tema e sair sem texto |

## Regras que passam a valer no celular

1. A ação principal da tela fica no polegar, acima da barra de baixo, com palavra.
2. Todo gesto tem um botão à vista que faz o mesmo.
3. Tocar mostra; só um botão com nome muda alguma coisa.
4. O que se toca tem 44 px ou mais.

No computador a aparência continua a mesma. A janela do agendamento e o formulário são os mesmos nos dois.

## Caminhos considerados

**Agenda no celular**

- Ajustar a grade de horas (cabeçalho menor, horas mais baixas). Menor mudança, mas a hora vazia continua gastando tela e o toque para rolar continua ambíguo.
- **O dia como lista, com o tempo livre como linha.** Escolhido: só aparece o que existe, e o livre vira um botão com nome.
- Grade com arrastar e pinça. Depende de gesto que ninguém ensina.

**Ficha no celular**

- Encolher o cabeçalho e manter as abas roladas. Resolve a altura, não o que está escondido.
- **Uma tela de entrada com as sete etapas e o estado de cada uma; dentro da etapa, cabeçalho de uma linha.** Escolhido.
- Barra de etapas embaixo. Disputa lugar com a barra do app.

## Agenda

- Cabeçalho em duas linhas, igual em Dia e Semana: "Agenda" e a escolha Dia/Semana; a semana (tocar abre o calendário do aparelho), as setas de semana e "Hoje".
- Faixa com os sete dias, presa no alto ao rolar. Passar o dedo na faixa troca a semana; na lista, o dia.
- O dia em lista: atendimentos em ordem, "Livre das 12:00 às 14:00" entre eles e a marca do agora. O livre vai das 8h às 20h, em trechos de meia hora ou mais, e só de agora em diante. Dia que passou não oferece horário.
- Atendimento que passou sem registro traz "Compareceu" e "Faltou" na própria linha.
- "Agendar" fixo no polegar. Sai na primeira hora livre do dia aberto.
- Depois de salvar, a agenda vai para o dia do agendamento e diz quando ficou.
- Tablet (grade em tela de toque): o primeiro toque marca a meia hora e mostra "Agendar 14:30"; o segundo abre o formulário.

## Janela do agendamento

Título com o nome; dia, hora, procedimento, situação e observação. Primeiro "Abrir ficha", depois o que a situação pede: pedir confirmação e "Já confirmou", ou "Compareceu" e "Faltou". Embaixo, em linhas: mudar horário ou dados, ligar, cancelar horário. O formulário só abre quando se pede.

## Formulário

- Paciente por busca (nome, telefone ou CPF), com os abertos há pouco já à mão. Quem não está na lista entra como paciente novo a partir do que foi digitado.
- Dia, início e duração. Mudar o início leva o fim junto. Os horários livres daquele dia aparecem para tocar.
- Aviso na hora quando o horário escolhido já tem alguém, antes de salvar. Quem decide continua sendo o servidor.
- Procedimento com sugestões; observações recolhidas; botão de salvar sempre à vista.

## Ficha no celular

- `/pacientes/:id` mostra quem é, os alertas, próximo horário, última aplicação e as sete etapas com o estado de cada uma. A primeira que falta vem marcada como próximo passo.
- Dentro da etapa: voltar, nome da etapa, paciente e alertas clínicos em poucas linhas. Voltar leva à entrada da ficha.
- No computador o endereço sem etapa continua abrindo a anamnese.

## Outros ajustes

- "Agendar" com palavra em Hoje; "Novo paciente", "Novo orçamento" e a ação do estoque no polegar.
- Pacientes: a lista começa mais alto. Folha "Mais": perfil, tema e sair com texto. Financeiro: filtros em uma linha que rola.
- Entrar leva à tela pedida, e não sempre a Hoje. Sessão vencida diz o que houve; sem conexão ao abrir, a conta continua e há "Tentar de novo".

### O que o percurso completo mostrou depois

Feito com uma conta nova, do cadastro ao orçamento, em 390 × 664:

- **Planejamento:** os cinco tratamentos cabem à vista, sem rolar de lado. O botão em destaque é o próximo passo do plano: salvar, marcar como aplicado ou começar outro. Ao salvar, a tela diz quantos termos faltam assinar e leva até eles.
- **Anamnese:** "Faltam 15 perguntas de saúde" vira botão e leva à primeira sem resposta, à descrição vazia ou à assinatura.
- **Hoje e Retornos:** revisão e retorno são agendados na própria linha; valor em aberto abre o orçamento. Tocar numa tarefa do fim da fila não joga mais a página para o alto.
- **Paciente numa janela:** agendamento e orçamento usam a mesma busca. O nome inteiro digitado já vale como escolha.
- **Folha "Mais":** "Sair" ficava embaixo do dedo que abre a folha. No lugar dele há "Fechar".
- **Menus de reticências:** um componente só, que abre para cima perto da barra de baixo.
- **Protocolo de oclusão:** recarregar a página no meio da emergência não perde os sinais marcados nem o cronômetro. Fica só na aba do navegador e some ao sair.
- **Conta nova:** um "Novo paciente" só, no primeiro dos primeiros passos.

## Fora daqui

Arrastar para mudar horário, horário de trabalho configurável, lembrete automático e notificação no aparelho.

## Como conferir

Contas da lista do dia e dos horários livres em `grid.check.mjs`; fluxos no celular (390 px, toque) e no computador nos testes de navegador; capturas em 390 × 664 nos dois temas.
