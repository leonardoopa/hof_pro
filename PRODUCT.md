# Product

<!-- impeccable:product-schema 1 -->

> Escrito a partir do README, do código e dos pedidos já registrados. O responsável pediu para seguir sem perguntas
> (2026-12-23), então o que foi inferido está marcado como **(inferido)** e pode ser corrigido a qualquer momento.

## Platform

web

## Users

Cirurgiões-dentistas com CRO que fazem estética facial e atendem sozinhos ou quase sozinhos. No lançamento o produto é só
para eles (decisão do responsável, 2026-11-19).

Situação de uso **(inferido)**: a profissional abre o painel de manhã para ver o dia, consulta a ficha com o paciente na
cadeira (celular ou tablet na mão, às vezes com luva, sala clara) e fecha registro, estoque e financeiro no computador
entre atendimentos ou no fim do dia.

## Product Purpose

Guardar num lugar só o que a harmonização facial exige: anamnese assinada, termos, mapa dos pontos no rosto com
produto, lote e quantidade, evolução em fotos, intercorrências, estoque, agenda, retornos e financeiro. Dá certo quando a
profissional prepara, registra e acompanha cada atendimento sem papel e consegue provar o que foi feito.

## Positioning

O registro nasce no rosto: tocar numa região amplia e marca o ponto, e o mesmo ponto vira baixa de estoque,
rastreabilidade por lote, termo a assinar, orçamento e lembrete de retorno. Agenda ou prontuário comum não liga essas
pontas.

## Operating Context

- Ordem do atendimento: anamnese, prontuário e termos, planejamento no rosto, evolução em fotos, resumo e orientações,
  intercorrências, histórico.
- Toxina é dosada em unidades (U); preenchedor, bioestimulador, skinbooster e "outro", em ml.
- Mensagens ao paciente saem do WhatsApp da própria profissional, por link `wa.me`. O sistema não envia nada sozinho.
- Documentos (termo, rastreabilidade, orientações) são impressos ou salvos em PDF pelo navegador.

## Capabilities and Constraints

- Django 5 e FastAPI no mesmo processo, PostgreSQL em produção, React 19 com Vite no navegador.
- **Nada se apaga.** Não há rota de exclusão; paciente é arquivado, pagamento é estornado, agendamento é cancelado.
- Paciente com dados ocultos aparece sempre como "Dados ocultos", em qualquer tela nova.
- O sistema não sugere dose nem conduta. Prazos de retorno são lembretes de atendimento, não recomendação clínica.
- Fotos de pacientes não vão para nenhum serviço externo; a detecção do rosto roda no navegador.
- Fora de propósito: aniversário e NPS, programa de indicação, envio automático de mensagem, calculadora de dose
  (base legal, ética de publicidade e validação clínica pendentes).
- Não usar "especialista em HOF" como rótulo.
- Publicação de antes e depois segue a Resolução CFO-196/2019: autorização prévia do paciente, nome e número de inscrição
  do profissional na imagem, só casos próprios, sem promessa de resultado nem imagem do procedimento em andamento.

## Brand Commitments

- Nome HOF PRO e logotipo "HOF" em traço muito fino, com letras bem espaçadas.
- Paleta lavanda, vinda do mockup do responsável: evoluir, não trocar.
- Texto em português do Brasil, direto, sem jargão de software e sem promessa de resultado.
- O retrato de referência (`frontend/public/reference-face.webp`, sem fundo; original em `frontend/src/planning/fixtures/reference-face.jpg`) é o rosto do planejamento.

## Evidence on Hand

- Os 478 pontos do rosto de referência estão em `frontend/src/planning/fixtures/reference-face.json`.
- Demonstração só com pacientes fictícios marcados "(Demo)".
- Não há depoimentos, clientes, números de uso nem resultados clínicos. Nenhuma tela pode inventá-los.

## Product Principles

1. O rosto é o índice: o que foi feito se reconhece pelo mapa, antes de ler a tabela.
2. O que protege o paciente aparece sem ser procurado: alergia, gestação, anticoagulante, termo que falta.
3. Avisar, não impedir. A decisão clínica é da profissional; o sistema mostra o que falta e abre a tela certa.
4. Um toque a menos vale mais que uma função a mais.
5. Cada número da tela leva ao registro que o explica.

## Accessibility & Inclusion

- WCAG 2.2 AA para contraste, foco visível e teclado, nos temas claro e escuro.
- Alvos de toque com 44 px nas ações usadas na cadeira **(inferido)**.
- Movimento reduzido respeitado em toda animação.
