# Landing page do HOF PRO

Data: 2026-12-26. O responsável respondeu preço e depoimentos e pediu para criar; as escolhas marcadas como **(nossa)** podem ser corrigidas.

## Para quê

Hoje quem abre o endereço sem sessão cai no login. A página pública explica o produto para cirurgiões-dentistas com CRO que fazem harmonização facial e leva ao cadastro.

## Decisões

- Preço: R$ 39,90 por mês ou R$ 399,99 por ano (responsável).
- O produto está em fase de testes (responsável). A página diz que o uso é grátis nesse período **(nossa: o sistema não tem cobrança de assinatura)**.
- Depoimentos de exemplo, para fechar o visual. Só existem em desenvolvimento; a versão compilada não os inclui. Os reais entram depois, em `frontend/src/landing/testimonials.js`.
- Ação principal: "Criar conta" **(nossa)**.
- Rota `/`, no mesmo React. Quem já tem sessão segue para `/hoje`, como antes.

## Caminhos considerados

- **A. Um ponto, o caminho inteiro (escolhido, nossa recomendação).** O rosto fica fixo; quem visita marca pontos nele, e a folha que rola ao lado mostra o que esses mesmos pontos viram: lote, termo, orçamento e retorno. Mostra o que agenda e prontuário comum não fazem. Custa mais em animação.
- **B. Um dia no consultório.** Uma linha do tempo com as telas. Mais simples, mas o diferencial só aparece no meio.

## Limites

- Nenhum cliente, número de uso ou resultado clínico inventado em produção.
- Nada de dose sugerida: as quantidades da demonstração são as iniciais do próprio sistema e aparecem como exemplo.
- Identidade do DESIGN.md: campo violeta só com o rosto, Jost fina, sem rótulo sobre título, claro e escuro.
- Telas mostradas são capturas do sistema com os pacientes "(Demo)".

## Pronto quando

A página funciona em 390 × 664 e em 1440 × 900, nos dois temas, só com o teclado e com movimento reduzido; os testes existentes passam; a versão compilada não contém os depoimentos de exemplo.
