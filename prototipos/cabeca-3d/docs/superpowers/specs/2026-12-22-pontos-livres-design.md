# Pontos livres (clicados na foto) na cabeça 3D

Data: 2026-12-22. Status: aprovado pelo usuário.

## Intenção

A profissional não quer pontos fixos: no HOF PRO ela escolhe o tratamento e clica na foto. O HOF PRO já funciona
assim (plano começa vazio; "Sugerir pontos" é opcional; toque livre cria ponto com `point_key` vazio). O protótipo 3D
descartava esses pontos (`ponto_sem_nome`). Ele passa a posicionar ponto livre na cabeça pela coordenada da foto.
O HOF PRO não muda.

## Objetivos

- Plano sem `photo_id` (rosto de referência): ponto sem nome é posicionado na cabeça pela coordenada `x`, `y`.
- Plano com `photo_id` (foto de paciente): ponto sem nome continua sem posição, com aviso
  `ponto_livre_em_foto` ("Ponto livre em foto de paciente: só o rosto de referência é suportado.").
- Região e lado vêm do plano, como hoje (`assign_sides`).
- Página mostra "Ponto livre · <região>".
- Demonstração nova `plans/livre-demo.json` com cerca de 12 pontos colocados à mão no rosto de referência.

## Fora do escopo

- Ponto livre em foto de paciente (exigiria o HOF PRO guardar os pontos do rosto daquela foto).
- Clicar direto na cabeça 3D.

## Abordagens

- **Triangulação dos 75 pares (escolhida).** Os 75 pontos sugeridos dão pares (imagem de referência ↔ template sobre o
  mesh canônico). Triangulação de Delaunay sobre a imagem de referência; ponto livre vira coordenada canônica por
  interpolação baricêntrica no triângulo que o contém (fora da área: triângulo mais próximo, extrapolando), depois raio
  na cabeça, como os pontos do template.
- MediaPipe na imagem de referência (468 pontos): mais preciso, mas exige modelo e Node no build.
- Ajuste afim simples: distorce perto do nariz e da boca.

## Testes de aceitação

- Ponto livre no lugar exato de um ponto sugerido cai a até 0,3 cm da posição 3D desse ponto.
- Ponto livre do lado direito do paciente fica à esquerda na vista frontal.
- Plano com foto e ponto livre gera `ponto_livre_em_foto` e não quebra.
- A página mostra "Ponto livre".
