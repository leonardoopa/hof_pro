# HOF PRO

Sistema para cirurgiões-dentistas que fazem harmonização facial: ficha do paciente, anamnese assinada, termos, planejamento dos pontos no rosto (unidades / ml), fotos de evolução, intercorrências, estoque, agenda, retornos, financeiro e relatórios.

## Stack

| Camada | Tecnologia |
| --- | --- |
| Modelos, migrations, admin, hash de senha | Django 5 |
| API REST (`/api`, docs em `/docs`) | FastAPI + JWT |
| Banco | PostgreSQL 16 (via `psycopg`); SQLite como alternativa de desenvolvimento e nos testes |
| Front | React 19 + Vite, React Router, MediaPipe Face Landmarker (alinhamento das fotos, no navegador) |

Django e FastAPI rodam no **mesmo processo**: `backend/config/asgi.py` monta o Django (admin, estáticos) dentro do app FastAPI. FastAPI usa o ORM do Django, então há um único modelo de dados e um único conjunto de migrations.

## Rodando

### Com Docker (recomendado)

```bash
cp .env.example .env   # opcional: sem ele valem os mesmos valores de desenvolvimento
docker compose up --build
```

O projeto tem um único arquivo de configuração (`.env` na raiz, modelo em `.env.example`) e um único `requirements.txt` (na raiz). Com Docker não é preciso instalar nada além do Docker: as imagens instalam o `requirements.txt` e o `package.json` sozinhas.

O cadastro só abre com convite. Com tudo no ar, gere o seu e abra o link que o comando mostra (sem Docker, rode `../.venv/bin/python manage.py invite "eu"` em `backend/`):

```bash
docker compose exec backend python manage.py invite "eu"
```

O sistema fica em http://localhost:5173. A conta nova oferece carregar dados de demonstração, com pacientes fictícios marcados "(Demo)". A API fica em http://localhost:8000/docs e o admin Django em http://localhost:8000/admin/.

O compose sobe três serviços: PostgreSQL, backend (espera o banco e aplica as migrations) e frontend. Código de `backend/` e `frontend/` é montado nos containers, então editar recarrega sozinho.

- A primeira subida baixa as imagens base (PostgreSQL, Python e Node).
- Senha do banco e chave do Django têm valores de desenvolvimento. Para trocar, edite `DB_PASSWORD` e `DJANGO_SECRET_KEY` no `.env`. A senha fica gravada no volume na primeira subida; para trocar depois use `docker compose down -v`, que apaga banco e fotos: faça backup antes.
- Parar: `docker compose down`. Apagar também banco e fotos: `docker compose down -v`.

### Sem Docker

Backend (SQLite, sem servidor de banco):

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp .env.example .env   # e, no .env, troque DB_ENGINE=postgres por DB_ENGINE=sqlite
cd backend
../.venv/bin/python manage.py migrate
../.venv/bin/uvicorn config.asgi:application --reload --port 8000
```

Frontend:

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173 (proxy de /api para :8000)
```

Para usar o PostgreSQL com o backend fora do Docker: `docker compose up -d db` sobe só o banco em `localhost:5432`; deixe `DB_ENGINE=postgres` no `.env` da raiz e rode `migrate`.

### Testes

- Backend no SQLite, sem servidor de banco: `cd backend && ../.venv/bin/python -m pytest`.
- Backend no PostgreSQL, como na CI: com o banco do compose no ar (`docker compose up -d db`), `cd backend && TEST_DB_ENGINE=postgres DB_ENGINE=postgres DB_PASSWORD=hofpro-dev ../.venv/bin/python -m pytest`. Se você trocou a senha no `.env`, use a sua. O pytest cria e apaga um banco próprio (`test_hofpro`); o de desenvolvimento não é tocado.
- Front, contas e textos sem tela (pontos, agenda, dinheiro, contraste das cores): `cd frontend && npm test`.
- Front no navegador (Playwright): `cd frontend && npx playwright install --only-shell chromium && npm run test:e2e`. A suíte sobe o próprio backend (porta 8001) e o próprio frontend (porta 5174), com banco e fotos descartáveis, e falha se as portas estiverem ocupadas; troque com `E2E_BACKEND_PORT` e `E2E_FRONTEND_PORT`. A detecção do rosto fica bloqueada nos testes, então eles não dependem de internet e não cobrem o alinhamento com o MediaPipe de verdade.

### Produção

Roda na VPS da comunidade, em https://hof.comunidadedodesconto.com.br, atrás do Caddy do amazon_pay (que faz o HTTPS): `docker-compose.prod.yml` sobe PostgreSQL, backend e Caddy (frontend compilado + proxy da API), e o `docker-compose.vps.yml` liga esse Caddy à rede do amazon_pay. Passo a passo, backup diário (`deploy/backup.sh`), restauração e servidor só do HOF PRO: [docs/DEPLOY.md](docs/DEPLOY.md). O merge na `main` dispara testes e deploy automático (`.github/workflows/ci-cd.yml`, segredos em docs/DEPLOY.md); pull requests para `main` e `staging` rodam só os testes.

## O que existe

### A página pública

- **Página pública** (`/`, `frontend/src/landing/`): o que é o produto, para quem ainda não tem conta. Quem já tem sessão vai direto para `/hoje`.
  - A visitante marca pontos no retrato, e a rolagem mostra o que esses pontos viram: plano, baixa no estoque, termo assinado, orçamento, retorno e a ficha completa. Lotes, saldos e preços da demonstração são de exemplo (`journey.js`).
  - `story/` tem as cenas presas ao rosto; `stage/storyline.js` diz onde a câmera e a luz estão em cada ponto da rolagem; `portrait/` desenha o retrato em WebGL, sem biblioteca, e volta para a foto quando não há WebGL; `sections/` tem o que vem depois da história. As regras de movimento estão no [DESIGN.md](DESIGN.md).
  - O relevo do retrato (`portrait/relief.js`) é gerado por `cd frontend && node scripts/face-relief.mjs`, a partir dos marcos da foto e do modelo canônico do MediaPipe. Rode de novo só se trocar a foto de referência ou os marcos dela.
  - Os preços (R$ 39,90 por mês, R$ 399,99 por ano) e o WhatsApp que recebe as assinaturas (`SALES_PHONE`) estão em `sales.js`. "Assinar" abre a conversa com o pedido escrito; `npm test` falha enquanto não houver número. Não há cobrança automática: o pagamento é combinado na conversa, e a conta nasce de um convite (veja "A conta e o aplicativo").
  - Os depoimentos de `testimonials.js` são fictícios e só aparecem em desenvolvimento. Para publicar, preencha `REAL` com frases autorizadas por quem usa; sem elas, a seção não aparece em produção, e `npm test` falha se um nome de exemplo for para o pacote.
  - As telas mostradas (`frontend/public/landing/`) são capturas do sistema com pacientes "(Demo)", nos dois temas. Mudou a tela? Capture de novo e refaça as medidas tiradas em cima da imagem: os recortes de `sections/Day.jsx`, as paradas (`STOPS`) de `sections/Occlusion.jsx` e o lugar do cronômetro em `sections/occlusion.css`.

### O dia

- **Hoje** (`/hoje`, tela inicial, `GET /api/today`): a fila do dia numa lista só.
  - Os atendimentos vêm em ordem. O item aberto mostra o rosto com os pontos do plano, os alertas clínicos e o que falta antes de começar (anamnese, termos, plano, foto do dia, intercorrência em acompanhamento), cada falta com o caminho para resolver.
  - Dali se abre a ficha, se pede a confirmação pelo WhatsApp e se registra quem confirmou, compareceu ou faltou, com "Desfazer".
  - Depois vem o que cabe entre um atendimento e outro: confirmar o próximo dia com agenda, rever a toxina aplicada há 12 a 30 dias (lembrete de atendimento, não recomendação clínica), retornos vencidos, pendências graves, validade de lotes e valores em aberto. Revisão e retorno são agendados ali mesmo, e o valor em aberto abre o orçamento.
- **Agenda** (`/agenda`, app `scheduling`, `/api/appointments`): por dia e por semana, com a marca do agora e o dia aberto no endereço. No computador é uma grade de horas; no celular, uma lista em que o tempo livre também é uma linha. Passar o dedo troca o dia ou a semana, e os botões fazem o mesmo. Tocar num agendamento mostra quem é e o que dá para fazer (abrir a ficha, pedir confirmação, registrar quem veio, mudar, ligar, cancelar). O formulário busca o paciente por nome, telefone ou CPF, aceita um novo (nome e telefone, que depois vira cadastro), oferece os horários livres do dia e avisa do conflito antes de salvar. Situações: agendado, confirmado, realizado, cancelado e faltou, com "Desfazer". Quem recusa o conflito é o servidor (409).
- **Confirmação pelo WhatsApp**: link `wa.me` com a mensagem pronta, enviado pela própria profissional. A mensagem não cita o procedimento, porque é dado de saúde saindo do sistema.
- **Menu com contadores** (`GET /api/nav-counts`): Retornos (vencidos), Pendências (prioridade alta) e Estoque (lotes vencidos ou vencendo) mostram quantos itens pedem ação. A aba do navegador nunca mostra o nome do paciente.
- **Busca rápida** (⌘K ou Ctrl+K, em qualquer tela): paciente por nome, telefone ou CPF, etapa da ficha ("ana evolução") e telas do menu. Os abertos há pouco ficam só na sessão do navegador, pelo número da ficha, sem nome.

### O paciente

- **Pacientes**: lista com busca por nome, telefone, e-mail ou CPF (sem resultado, ela oferece cadastrar quem foi digitado), quantos estão sem anamnese, cadastro, edição, arquivamento e ocultação de dados. O CPF é opcional, validado e único por profissional. Nada é apagado.
- **Ficha** (`GET /api/patients/{id}/overview`): em qualquer etapa ficam à vista os alertas clínicos (alergia, gestação ou lactação, anticoagulante e outros dez), tirados das respostas "sim" da anamnese atual, o próximo horário, que se marca dali, e a última aplicação. No celular, `/pacientes/:id` abre nas sete etapas, e dentro de cada uma o cabeçalho ocupa pouco; no computador, abre na anamnese. Sem anamnese, a ficha diz que ela não foi preenchida, e não "sem alertas". Cada etapa mostra se está feita ou se falta algo, na ordem do atendimento: Anamnese, Prontuário / Termos, Planejamento, Evolução, Resumo e Orientações, Intercorrências, Histórico.
- **Anamnese**: cinco perguntas pré-procedimento, opcionais (texto e escolhas), e 15 de saúde em sim/não, todas semeadas por migration e editáveis no admin Django. "Sim" exige descrição, e o aviso do que falta leva até a pergunta. Cada alteração salva vira uma versão que não muda mais, com autor, data e a pergunta como foi feita; a tela mostra o histórico e o que mudou em cada versão. Anamnese salva antes deste recurso começa na versão 1, com o estado em que estava: o que já tinha sido sobrescrito não volta. Pergunta desativada sai do formulário, e a resposta já dada segue guardada e visível no histórico. Ao fim do formulário, o **paciente assina a versão salva**: declaração de veracidade, nome e assinatura desenhada no canvas (PNG), com data, IP e hash SHA-256 das respostas, da declaração e da assinatura (`POST /api/patients/{id}/anamnesis/signature`). Uma assinatura por versão; alterar a anamnese cria versão nova, que pede assinatura nova, e o histórico mostra qual versão foi assinada.
- **Prontuário / Termos**: só os termos dos tratamentos do plano mais recente (com quantidade) aparecem, e a API recusa assinar um procedimento fora do plano (409); o de uso de imagem vale sempre. Termos versionados, assinatura desenhada no canvas (PNG), hash SHA-256 do conteúdo, data/hora e IP; autorização de uso de imagem separada e revogável; documento imprimível. O **cartão de rastreabilidade** traz, por aplicação, região, nome do ponto, produto, lote, validade e quantidade.
- **Planejamento facial**:
  - os pontos ficam sempre no mesmo **rosto de referência** (`frontend/public/reference-face.webp`). As fotos do paciente servem só para o antes e depois. Plano antigo, feito sobre foto, abre no rosto de referência com os pontos que tinha;
  - **o plano começa vazio e o ponto nasce do toque**: tocar numa região amplia essa região ("Ir para região" faz o mesmo pelo teclado), e ali cada toque cria um ponto. O primeiro pergunta o tratamento (Botox, Preenchimento, Bioestimulador, Skinbooster, Outro) e os seguintes repetem a última escolha. Ponto sem tratamento impede salvar;
  - cada ponto tem tratamento, quantidade, técnica, profundidade e lote, e pode ser arrastado ou removido. O lote sai do estoque ou é cadastrado ali mesmo em "Novo lote" (com produto novo, se preciso), já entrando no estoque;
  - são 20 regiões:
    - terço superior: testa, glabela, têmporas, periorbital (pés de galinha);
    - terço médio: olheiras, nariz (inclui bunny lines), zigomático, malar, submalar, nasolabial, fossa piriforme, sorriso gengival (LLSAN);
    - terço inferior: boca, marionete, DAO, mento (inclui mentual), pré-jowl, mandíbula, masseter;
    - pescoço: platisma;
  - a região mostra um alerta de risco quando o estudo em `docs/IMPLEMENTACAO-FOTO-PONTOS-ANTES-DEPOIS.md` tem fonte para ele. Doses de referência não aparecem até serem validadas por profissional;
  - totais ao vivo: unidades (toxina), ml (demais) e número de áreas;
  - **sessões anteriores**: o mapa de cada sessão do paciente fica a um toque. "Usar estes pontos" traz os pontos de uma sessão com quantidade, técnica e profundidade, mas sem o lote; "Ver por baixo" mostra a sessão antiga sob os pontos de agora;
  - o botão em destaque é o próximo passo do plano: salvar o que mudou, marcar como aplicado ou começar outro. O que se muda enquanto ele salva continua por salvar. "Gerar orçamento" leva o plano ao Financeiro. "Marcar como aplicado" dá baixa no estoque e trava o plano; "Novo plano a partir deste" abre outro com os mesmos pontos.
- **Checagem antes de "Marcar como aplicado"** (`GET /api/plans/{id}/apply-check`): avisa, sem bloquear, anamnese não preenchida, termo do tratamento não assinado, toxina aplicada há menos de `TOXIN_MIN_INTERVAL_DAYS` dias (padrão 84, com o total de unidades no período), preenchedor em zona de maior risco vascular (nariz, glabela, testa, nasolabial, malar), ponto sem lote e intercorrência em acompanhamento.
- **Evolução**: fotos por arquivo ou pela câmera, com guia de pose (frontal, perfil direito, perfil esquerdo e outra). A comparação tem o divisor na própria foto, pelo mouse ou pelo teclado, alinha as duas pelos olhos, diz o tempo entre elas e avisa quando estão trocadas. As fotos das etiquetas dos produtos ficam à parte e abrem ampliadas para ler lote e validade.
- **Arte de antes e depois** ("Publicar", dentro da Evolução): imagem em 4:5, 1:1 ou 9:16, montada no navegador. O servidor só libera (`POST /api/patients/{id}/image-exports`, auditado) com a autorização de uso de imagem assinada e não revogada e com nome e CRO no perfil. O crédito da profissional faz parte da imagem e não pode ser retirado; o nome do paciente nunca sai. As travas seguem a Resolução CFO-196/2019.
- **Resumo e Orientações** (`GET /api/patients/{id}/guidance`): a folha que o paciente leva para casa, gerada do plano escolhido: o resumo do plano, o rosto com os pontos, os cuidados de cada tratamento, quando procurar o consultório, o próximo horário e as linhas de assinatura. Os textos são cadastrados no admin Django, e a tela avisa quando um tratamento está sem texto. Com dados ocultos, a folha sai sem o rosto e sem o texto livre.
- **Intercorrências** (app `safety`): registro de evento adverso (oclusão vascular, nódulo, edema, hematoma, ptose, infecção, alergia, assimetria) ligado à aplicação, que traz região, ponto e lote. O botão "Suspeita de oclusão vascular" abre o protocolo na tela: cronômetro desde o início, passos sem dose, checklist de sinais (alteração visual, dor ocular ou sinal neurológico vira aviso de emergência) e as referências (Cohen et al., Aesthet Surg J 2015; guia CMAC, JCAD 2021; força-tarefa ASDS). O protocolo em andamento fica só na aba do navegador (`sessionStorage`): atravessa um recarregar da página e some ao sair da conta. A hialuronidase usada sai do saldo do lote, como numa aplicação. Desfecho, data e número da notificação à Anvisa ficam no registro, e "Copiar resumo para o Notivisa" gera o texto para colar no formulário. O sistema não envia nada à Anvisa.
- **Histórico** (`GET /api/patients/{id}/timeline?limit=`): linha do tempo única com plano, aplicação, termo, intercorrência, agendamento, foto, versão de anamnese, orçamento e pagamento, com o que ainda vai acontecer à parte. Com dados ocultos, nenhum item leva nome, texto livre nem foto. A leitura é auditada.
- **Ficha completa** (`/pacientes/:id/ficha`, `GET /api/patients/{id}/record`): anamnese, sessões com o mapa do rosto, produto e lote de cada ponto, termos e intercorrências num documento só, para imprimir ou salvar em PDF pelo navegador. As fotos entram só quando pedidas. Com dados ocultos, sai sem nome, texto livre, fotos e mapas, e mantém a rastreabilidade. A leitura é auditada.

### A clínica

- **Retornos** (`GET /api/returns?within_days=`): quem está perto de voltar para reaplicação, por paciente e tipo de produto. O intervalo vem de `Product.return_interval_days` ou, sem ele, do padrão do tipo (toxina 120 dias, bioestimulador 180, preenchedor 365, skinbooster 90; "outro" só com intervalo próprio). Ponto aplicado sem lote também conta, com o padrão do tipo. São valores de partida configuráveis, **não recomendação clínica**. "Próximo" = vence em até 30 dias. Paciente com agendamento futuro não cancelado sai da fila. O retorno é agendado na própria linha. A tela gera a mensagem e o link `wa.me`; o envio é do dentista (nada é enviado pelo sistema).
- **Pendências do prontuário** (`GET /api/compliance`): anamnese ausente, procedimento aplicado sem termo, ponto aplicado sem lote, intercorrência em acompanhamento e plano parado há mais de 30 dias, por prioridade, com link para a etapa certa.
- **Estoque**: produtos (marca, unidade, registro Anvisa), cadastrados já com o primeiro lote, e lotes com validade e saldo; alerta de vencimento (30 dias). "Marcar como aplicado" dá baixa atômica nos lotes: bloqueia lote vencido, unidade incompatível e saldo insuficiente. Ajuste de saldo pede motivo e fica no histórico do lote.
- **Recall por lote** (`GET /api/inventory/lots/{id}/patients`, no Estoque): quem recebeu o lote, com data, região e contato, para alerta da Anvisa ou recolhimento do fabricante. Paciente com dados ocultos aparece como tal. A consulta é auditada.
- **Financeiro** (app `finance`, `/api/finance`): tabela de preços por tratamento e região ou por terço completo do rosto; orçamento manual ou gerado do plano (`from-plan`; item sem preço entra com valor 0 e aviso), com sugestão de trocar as linhas de um terço pelo preço fechado; aprovação, pagamentos por forma, **estorno por lançamento negativo** (pagamento nunca é editado nem apagado), saldo e resumo mensal. Dinheiro em centavos inteiros.
- **Relatórios** (`/relatorios?mes=AAAA-MM`): o mês dito em uma frase e mostrado no rosto, por região; pacientes, aplicações e valores recebidos dos últimos seis meses (`GET /api/reports/overview`); pacientes atendidos, produtos e lotes do mês (`GET /api/reports/monthly?month=AAAA-MM`), que também conta os pontos aplicados sem lote; uso por período e pacientes sem aplicação há N dias. Exportação em CSV. Pacientes com dados ocultos ficam fora da lista.

### A conta e o aplicativo

- **Cadastro por convite**: a conta só nasce depois do pagamento. A assinatura é combinada pelo WhatsApp, e o responsável cria um convite no admin Django (`/admin/accounts/invite/`) ou com `python manage.py invite "Dra. Ana"` e envia o link. Cada convite vale para uma conta. Desmarcar "vale" cancela um convite que ainda não foi usado; não bloqueia a conta já criada. Sem convite válido, `/cadastro` e `POST /api/auth/register` recusam.
- **Login** por e-mail e senha (JWT, 12 h), com pausa de 15 minutos depois de 5 tentativas erradas. Quando a sessão vence, entrar de novo devolve à mesma tela. Cada profissional só enxerga os próprios pacientes.
- **Meu perfil** (`PATCH /api/auth/me`, auditado): nome, título e CRO, que assinam os documentos e a arte de antes e depois. O e-mail é só leitura.
- **Instalável** no celular e no computador pelo manifesto (`frontend/public/manifest.webmanifest`), com atalhos para Hoje, Agenda e Pacientes. Não há service worker, de propósito: nada de paciente é guardado para abrir sem internet, e sem conexão o app não abre.
- **Visual**: tema claro e escuro com alternador, e impressão sempre em cores claras. As cores e medidas ficam em `frontend/src/styles/tokens.css`; as regras para telas novas, em [DESIGN.md](DESIGN.md).
- **Base do assistente** (app `assistant`, `/api/assistant`): só a camada de ações, sem LLM e sem tela. `GET /actions` lista o catálogo; leitura executa na hora; escrita (`create_appointment`, `reschedule_appointment`, `cancel_appointment`) vira proposta que só grava em `POST /proposals/{id}/confirm` (idempotente, vence em 10 minutos, auditada). O dono vem sempre da sessão. Um assistente de chat futuro deve chamar estas ações.

## Decisões e limites

- **Nada se apaga** (decisão do responsável pelo projeto, 2026-11-06). A API não tem rota DELETE, o admin não oferece exclusão e o ORM recusa apagar registro (`apps/audit/retention.py`). Paciente sai da lista por **arquivamento**, com volta. Produto é desativado. Lote lançado errado tem o saldo ajustado com motivo.
- **Ocultar dados** tira nome, nascimento, contato, CPF, observações e fotos das telas e dos documentos, e fecha o planejamento. Tudo fica guardado e "Mostrar dados" devolve (o CPF só não volta se outro cadastro já o usa). Anamnese, termos assinados e rastreabilidade continuam visíveis. Nas telas o nome de quem assinou não aparece; o documento impresso do termo continua com ele, porque é a prova da assinatura. Como o dado continua guardado, isto **não é anonimização para a LGPD**: o sistema não atende um pedido de eliminação feito pelo paciente, e a guarda sem prazo final precisa de validação com assessoria jurídica.
- Editar ainda sobrescreve o valor anterior no cadastro e no rascunho de plano, que não têm histórico. Plano aplicado e assinatura não mudam. Quem tem acesso direto ao banco ou aos arquivos de foto ainda pode apagá-los; backup é tarefa da implantação.
- "Valor do ml" é a **quantidade** aplicada em cada ponto, sem preço. Orçamentos e recebimentos, quando existirem, ficam no Financeiro.
- Toxina é dosada em **unidades (U)**; preenchimento, bioestimulador, skinbooster e outro, em **ml**.
- **Não há simulação do resultado.** A primeira versão era um efeito de imagem sobre a foto do paciente e saiu quando os pontos passaram para o rosto de referência. Simular o tratamento por IA (anotado no esboço) exige um modelo generativo e revisão clínica.
- Fotos de pacientes são dados sensíveis (LGPD). Ficam em `backend/media`, sem rota pública, e só saem por `/api/photos/{id}/file` com token. O upload é regravado como JPEG, o que remove EXIF/GPS.
- O MediaPipe só alinha as fotos do antes e depois e roda no navegador: a foto não vai para nenhum serviço. Só o runtime WASM (jsDelivr) e o modelo (Google Storage) são baixados; para uso sem depender desses endereços, hospede os dois (`frontend/src/planning/faceLandmarks.js`). As fontes das telas já são servidas pelo próprio site.
- O intervalo de toxina (84 dias) vem de literatura de uso terapêutico; para estética não achamos consenso brasileiro. É aviso, não bloqueio, e a clínica ajusta em `TOXIN_MIN_INTERVAL_DAYS`. O protocolo de oclusão não mostra dose de hialuronidase pelo mesmo motivo das doses de referência: falta validação por profissional.
- Sem refresh token e sem troca de senha pela tela. O limite de tentativas de login fica em memória: com vários processos, precisa de armazenamento compartilhado.

## Decisões da agenda e dos relatórios

- Agendamento nunca é apagado: cancelar muda o status, e agendamento cancelado não ocupa o horário (reativar exige o horário livre). O conflito é por profissional. Criar, editar e mudar status travam o profissional (`select_for_update`) dentro da transação antes de checar o conflito, para dois pedidos simultâneos não duplicarem o horário no PostgreSQL. O SQLite ignora o bloqueio, e não há teste de concorrência real.
- Novo paciente é um "lead" (nome e telefone no próprio agendamento); "Cadastrar como paciente" cria o cadastro e vincula. Não há checagem de duplicidade com pacientes existentes.
- A grade vai das 7h às 21h e se estende sozinha se houver agendamento fora da faixa. Cancelados ficam ocultos até pedir para mostrar. Não há recorrência, bloqueio de horário, lembrete automático nem integração com calendário externo.
- O relatório mensal reaproveita a consulta de `/reports/usage`; o consumo de produto inclui aplicações de pacientes com dados ocultos (estoque não expõe dado pessoal), mas a lista de pacientes não (a tela avisa).
- Todo CSV exportado neutraliza texto que começa com `=`, `+`, `-` ou `@` (apóstrofo na frente), para o Excel não executar como fórmula.
- Retenção: a clínica precisa guardar os dados e os relatórios das pessoas por 5 anos, então o nome e o telefone do lead permanecem no agendamento (cancelar só muda o status) e nada é apagado automaticamente. Abrir a tela Hoje grava log de acesso, porque ela lista nomes e telefones; listar a agenda ainda não grava (criar e editar gravam), decisão consciente, a rever se a rastreabilidade de leitura for exigida.

## Decisões da rodada de 2026-11-20

- Escopo escolhido pelo responsável: histórico, retornos, financeiro e só a base do assistente; "pendências" foi escolha minha a partir da pesquisa.
- Fica de fora de propósito: LLM, WhatsApp API, voz, bot de paciente, anamnese por link público, calculadora de dose, aniversário/NPS e programa de indicação (base LGPD, ética de publicidade e validação clínica pendentes).
- Pagamento duplicado por clique duplo com valor parcial é indistinguível de dois pagamentos reais (sem chave de idempotência); só o saldo trava. `select_for_update` não age no SQLite: a serialização real vale no PostgreSQL e não tem teste de concorrência.
- A base legal da HOF por dentistas está em disputa judicial (a 8ª Turma do TRF1 anulou a Resolução CFO 198/2019 em 19/08/2026; cabe recurso). Por isso o produto não usa "especialista em HOF" como rótulo nem campo obrigatório. Não substitui orientação jurídica.
- Retenção continua 5 anos, sem purge (decisão do responsável). A pesquisa citou prazos maiores para prontuário (10 anos pelo CFO, 20 pela Lei 13.787/2018); como nada é apagado, não há conflito, mas confirme com assessoria jurídica antes de qualquer rotina de expurgo.

As decisões da renovação visual, da tela Hoje e dos recursos novos de dezembro, com as fontes da pesquisa, estão em [docs/superpowers/specs/2026-12-23-renovacao-visual-e-painel-design.md](docs/superpowers/specs/2026-12-23-renovacao-visual-e-painel-design.md).

## Próximos passos

1. Agenda: lembrete automático por WhatsApp/e-mail, recorrência e bloqueio de horários.
2. Financeiro: parcelamento, pacotes de sessões e chave de idempotência nos pagamentos.
3. Assistente de chat (LLM com tool use sobre `/api/assistant`), depois bot de WhatsApp para pacientes (API oficial, templates aprovados, opt-in).
4. Retornos: editar o intervalo por produto na tela de Estoque (a API já aceita).
5. Simulação por IA a partir do planejamento.
6. Conta: troca e recuperação de senha.
7. Da pesquisa de 2026-11 (ainda não feito): retoque de toxina ligado à sessão original; kit de emergência com conferência mensal no estoque; modelos de plano; anamnese preenchida pelo paciente com confirmação da profissional.
8. Público: no início o produto é só para cirurgiões-dentistas (decisão do responsável, 2026-11-19); o cadastro pede o registro no CRO. Risco a acompanhar: o TRF-1 anulou a Resolução CFO 198/2019 (HOF como especialidade do dentista) em 19/08/2026, e o CFO anunciou recurso.
