# Planejamento só no rosto de referência, ponto criado pelo toque

Data: 2026-12-22. Status: aprovado pelo usuário.

## Intenção

A profissional quer planejar sobre um rosto limpo, sem pontos prontos: toca numa região, a imagem amplia, toca de novo e
o ponto nasce ali; só então escolhe o tratamento e a quantidade. A foto do paciente não serve mais para planejar: as
fotos ficam para o antes e depois (aba Evolução, que não muda).

## Objetivos

- A tela de planejamento abre direto no rosto de referência (`MODEL_FACE`), sem a tela "Tirar foto / Enviar foto /
  Rosto simétrico".
- Sem pontos prontos: some o botão "Sugerir pontos" e as posições sugeridas (bolinhas vazadas) dentro da região ampliada.
- Fluxo de toque:
  1. visão geral: só o rosto; regiões que já têm pontos aparecem marcadas como hoje;
  2. toque numa região → amplia (como hoje);
  3. toque dentro da região ampliada → cria um ponto ali (ponto sem nome, `point_key` vazio);
  4. se nenhum tratamento foi escolhido na sessão, o ponto nasce **pendente** e abre a escolha de tratamento; ponto
     pendente impede salvar o plano (mensagem clara);
  5. depois da primeira escolha, cada toque cria um ponto com o último tratamento e a dose inicial dele
     (`treatmentOf(...).initial`);
  6. painel de baixo: ponto selecionado com tratamento trocável, − quantidade +, remover; e o aviso
     "Próximos pontos: <tratamento> <dose>" que troca com um toque.
- Arrastar ponto, Esc, "Todas as regiões", lado D/E, lotes, técnica/profundidade, orçamento, "Marcar como aplicado" e
  observações continuam iguais.
- Plano antigo salvo com `photo_id`: abre no rosto de referência com as mesmas coordenadas (só há plano de teste em
  produção, já no rosto de referência).

## Fora do escopo / removido

- "Simular resultado" (simulação sobre a foto) e o painel de simetria: removidos, com o código sem uso
  (`planning/simulate.js`, `planning/SymmetryPanel.jsx`, `planning/symmetry.js` e `symmetry.check.mjs` no `npm test`).
- Câmera, envio e troca de foto na tela de planejamento.
- Backend: sem mudança (`photo_id` já é opcional; o front passa a mandar sempre `null`).
- Mantidos porque a Evolução usa: `CameraCapture.jsx`, `faceLandmarks.js` (MediaPipe).

## Abordagens

- **Ajustar a tela atual (escolhida):** preserva zoom, lista de pontos, lotes, orçamento e aplicação.
- Reescrever a tela: jogaria fora partes que continuam iguais.
- Mudar backend: desnecessário.

Fluxo de tratamento escolhido pelo usuário: **repetir o último tratamento** (opção B), em vez de pedir a cada ponto.

## Visual

Painel de baixo e escolha de tratamento revisados com a skill `impeccable` (hierarquia, estados, alvo de toque no
celular), seguindo os tokens do HOF PRO.

## Testes

- E2E do planejamento atualizado: abre no rosto sem botões de foto; tocar região amplia; tocar cria ponto pendente e abre
  a escolha; após escolher, novos toques repetem o tratamento; trocar o tratamento do ponto e dos próximos; salvar com
  ponto pendente é bloqueado; plano antigo com `photo_id` abre no rosto.
- `npm test`, `npm run build`, pytest do backend (inalterado).
- Validação no navegador com `agent-browser`, 1280 px e 390 px.
