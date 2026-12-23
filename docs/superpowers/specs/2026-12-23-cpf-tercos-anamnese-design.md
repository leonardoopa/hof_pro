# Ajustes: ordem das abas, CPF, terço completo, fossa piriforme e anamnese pré-procedimento

Data: 2026-12-23. Status: aprovado (o usuário aprovou as escolhas e pediu para implementar).

## Intenção

Cinco ajustes pedidos pela profissional que usa o HOF PRO (dentista, harmonização facial) para refletir como ela atende:

1. O prontuário e os termos são feitos antes do planejamento.
2. O paciente precisa ter CPF no cadastro.
3. Ela cobra terços completos com preço fechado (ex.: "Botox — Terço superior completo"), não só por unidade.
4. Falta a região Fossa Piriforme no terço médio (preenchimento).
5. A anamnese precisa das perguntas da ficha "Avaliação pré-procedimento" que ela usa no papel.

## Objetivos

### 1. Ordem das abas do paciente
`Anamnese → Prontuário / Termos → Planejamento → Evolução → Resumo e Orientações → Intercorrências → Histórico`
(`frontend/src/pages/PatientWorkspace.jsx`, `STEPS`). Rotas não mudam. Qualquer texto, atalho ou teste que suponha a
ordem antiga acompanha.

### 2. CPF do paciente
- Campo `cpf` no `Patient` (11 dígitos, guardado só com dígitos; vazio permitido).
- **Opcional** (pacientes antigos não têm). Quando preenchido: valida os dígitos verificadores; rejeita sequências
  repetidas (`000.000.000-00` etc.); a mesma profissional (owner) não pode ter dois pacientes ativos ou arquivados
  com o mesmo CPF (mensagem: "Já existe um paciente com este CPF.").
- Entrada com máscara `000.000.000-00` no cadastro e na edição; exibido formatado nos dados do paciente.
- API: `PatientIn`/`PatientPatch` aceitam `cpf` com ou sem pontuação; `PatientOut` devolve só dígitos (o front formata).
- **LGPD:** "Ocultar dados" (`PatientHiddenData`) guarda e limpa o CPF junto com nome, nascimento, telefone, e-mail e
  observações; "Mostrar dados" devolve. Paciente oculto não aparece em busca por CPF.
- Busca da lista de pacientes passa a achar também por CPF (com ou sem pontuação), pelo mesmo `GET /patients?q=` de
  hoje. *(Decisão do assistente: o nome já trafega nesse parâmetro e o log de acesso do HOF PRO no Caddy está
  desligado por isso; o CPF segue a mesma regra.)*
- **Mostrar dados com CPF já em uso:** se, enquanto o paciente estava oculto, outro paciente da mesma profissional
  foi cadastrado com o mesmo CPF, "Mostrar dados" devolve tudo **sem o CPF** e a resposta traz o aviso "O CPF deste
  paciente já está em outro cadastro; confira antes de preencher." Unicidade garantida no banco por restrição única
  parcial (owner, cpf) com cpf não vazio. *(Decisão do assistente.)*
- **Termo de consentimento impresso/assinado:** mostra "Paciente: Nome · CPF 000.000.000-00" quando houver CPF
  (`backend/api/routers/consent.py`). O hash do termo não muda (usa o id do paciente). *(Decisão do usuário.)*
- Auditoria: o CPF não vai para o log de auditoria em texto puro.

### 3. Preço fechado por terço completo (Financeiro)
- `PriceItem` ganha o tipo de preço: **por unidade** (atual) ou **terço completo** (valor fechado).
  - Terço completo tem `group` ∈ {`superior`, `medio`, `inferior`} e **não** tem região; o valor é o total do terço
    (centavos), não por U/ml.
  - Um preço de terço completo ativo por (owner, tratamento, terço).
- Cadastro de preço: no seletor de região, cada grupo (Terço superior, Terço médio, Terço inferior) ganha a opção
  "Terço superior completo" / "Terço médio completo" / "Terço inferior completo" no topo do grupo. Escolhida essa
  opção, o campo de valor vira "Preço do terço completo (R$)" e o nome sugerido vira "Botox — Terço superior completo".
  Pescoço não tem "completo" (uma região só).
- Lista de preços mostra "Terço superior completo" na coluna de região e o valor como fechado (sem "/U").
- **Orçamento gerado do plano** continua por unidade (uma linha por tratamento + região). Em seguida, para cada
  (tratamento, terço) em que:
  - existe preço de terço completo ativo, e
  - o orçamento tem linhas desse tratamento em **2 ou mais regiões** daquele terço,
  aparece uma **sugestão** no orçamento em rascunho:
  "Trocar por *Botox — Terço superior completo*: R$ 1.200 (no lugar de R$ 1.050)" com o botão **Trocar**.
  - Trocar: remove as linhas daquele tratamento naquele terço e põe uma linha "Botox — Terço superior completo",
    quantidade 1, unidade "terço", preço = valor fechado. **Desfazer** volta as linhas anteriores (enquanto o modal
    estiver aberto e o orçamento em rascunho).
  - Cada linha gerada do plano guarda `treatment` e `region` (colunas novas, opcionais, em `BudgetItem`); linha
    adicionada à mão fica sem eles. A sugestão usa essas colunas, nunca o texto da descrição (que ela pode editar).
    *(Decisão do assistente.)*
  - A sugestão é calculada no front a partir das linhas (com `treatment`/`region`) e dos preços de terço completo
    ativos, ao gerar e ao reabrir um rascunho; nada novo guardado além das duas colunas. A linha de terço completo
    guarda `treatment` e `group` (`region` vazia) para o Desfazer e para não sugerir de novo.
  - Orçamento aprovado/recusado/cancelado não muda (regra atual).

### 4. Fossa piriforme
- Região nova `fossa_piriforme`, rótulo "Fossa piriforme", grupo `medio`, bilateral (D/E), com o aviso de risco
  "Preenchedor: risco vascular alto (artéria angular)." (texto a ser conferido pela profissional).
- Entra em: `Region` (backend, com migração de choices), `regions.js` (catálogo), seletores de região (planejamento,
  "Ir para região…", preços), orçamento, relatórios que listam regiões.
- No planejamento (só rosto de referência, toque livre): precisa de **posição de âncora** para o toque na visão geral
  abrir a região e para o enquadramento do zoom. Âncora na base da asa do nariz, de cada lado (pontos sugeridos em
  `MODEL_TEMPLATE`/`template.js` para D e E, `point_key` `fossa`), sem atrapalhar o toque em Nariz e Nasolabial.

### 5. Anamnese: "Avaliação pré-procedimento"
- `AnamnesisQuestion` ganha `kind`: `sim_nao` (atual, padrão), `texto`, `escolha_unica`, `escolha_multipla`, e
  `options` (lista de textos, para as de escolha) e `section` (`saude` padrão, `pre_procedimento`).
- Respostas: `AnamnesisAnswer` e `AnamnesisVersionAnswer` passam a guardar, conforme o tipo: `answer` (bool, só
  `sim_nao`), `detail` (texto do "qual?" ou o texto livre), `choices` (lista de opções escolhidas). A versão guarda
  também `question_kind` e as opções como foram perguntadas.
- Perguntas novas (migração de dados, seção `pre_procedimento`, nesta ordem):
  1. "Qual a sua queixa principal?" — `texto`
  2. "Quais são suas expectativas em relação ao procedimento?" — `texto`
  3. "Já realizou algum tratamento estético anteriormente?" — `sim_nao`, detalhe "Se sim, qual?"
  4. "O que você gostaria de melhorar?" — `escolha_multipla`: Volume, Contorno, Hidratação
  5. "Qual resultado você deseja?" — `escolha_unica`: Muito natural; Natural, mas perceptível; Mais volumoso e definido
- Tela da anamnese: nova seção "Avaliação pré-procedimento" **antes** das perguntas de saúde; texto livre em
  `textarea`; escolha única em botões de opção; múltipla em caixas de seleção. Respostas opcionais (não bloqueiam
  salvar), exceto a regra atual do sim/não ("Sim" exige o "qual?").
- Histórico de versões e comparação (`anamnesisVersions.js`) mostram as respostas novas legíveis
  ("Volume, Contorno"; texto livre; "Não respondida").
- **Assinatura:** o hash de versões novas inclui as respostas novas; o hash de versões antigas assinadas continua
  igual (a fórmula para `sim_nao` não muda), para a verificação de assinaturas antigas seguir válida.

## Fora do escopo

- Paciente preencher a anamnese ou o CPF sozinho (link externo).
- Pacote automático sem confirmação; pacotes por região avulsa; pescoço "completo".
- Mudar a cobrança por unidade existente.
- Editar perguntas pela tela (continua pelo admin).

## Antiobjetivos

- Assinaturas antigas da anamnese deixarem de bater o hash.
- Orçamento trocar linhas sozinho, sem a profissional confirmar.
- CPF aparecer em log de auditoria ou e-mail em texto puro.
- Paciente com dados ocultos ser achado pelo CPF.

## Restrições

- Produção ativa (hof.comunidadedodesconto.com.br, PostgreSQL); migrações reversíveis e sem perder dado.
- Repositório público: nada de dado real em fixture.
- Backend Django + FastAPI (`backend/api`), frontend React 19 + Vite; testes: pytest (backend), `npm test` (checks),
  Playwright (E2E).
- Visual seguindo os tokens do HOF PRO, revisado com a skill `impeccable`; 1280 px e 390 px.
- Entrega: um PR para `staging`, commits separados por item.

## Abordagens consideradas

- **Anamnese — tipos de pergunta na estrutura atual (escolhida):** reaproveita versões, histórico e assinatura;
  perguntas futuras sem código. Alternativa descartada: bloco fixo com 5 campos (rígido, histórico e assinatura à parte).
- **Terço completo — tipo de preço no `PriceItem` (escolhida):** um cadastro de preços só. Alternativa descartada:
  tabela de pacotes separada (duplicaria o cadastro).
- **Quando usar o preço fechado — sugestão no orçamento com confirmação (escolhida pelo usuário).** Alternativa
  descartada: automático com regiões configuradas no pacote (exige configurar; erra em planos fora do padrão).
- **Cobrança do terço — preço fechado (escolhida pelo usuário)** em vez de preço por unidade válido para o terço.

Decisões do assistente (o usuário aprovou seguir com elas): CPF opcional e único por profissional; "o que gostaria de
melhorar" com várias opções e "resultado desejado" com uma; fossa piriforme bilateral com aviso de risco a conferir.

## O que fica com quem constrói

- Nomes exatos de campos/colunas e formato das migrações.
- Posição exata da âncora da fossa piriforme no rosto de referência (visualmente na base da asa do nariz).
- Layout fino da seção pré-procedimento e da sugestão no orçamento.
