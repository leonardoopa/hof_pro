#!/usr/bin/env bash
# Atualiza a produção para um commit da main. Roda no servidor: o GitHub Actions chama por SSH a cada merge
# na main, e também serve para rodar à mão (por exemplo, para voltar uma versão):
#   bash deploy/deploy.sh <commit> [pasta do projeto, padrão ~/hof_pro]
#
# Ordem: confere o servidor, faz backup, troca o código, reconstrói e sobe, e espera a API responder.
# Se falhar antes de subir, os contêineres continuam como estavam. Se a API não responder depois,
# o script mostra os logs e o comando para voltar ao commit anterior.
# Nunca mostra o .env.production: lê dele só COMPOSE_EXTRA e HTTP_PORT.
set -euo pipefail

# Tudo dentro de uma função: o bash lê a função inteira antes de executar, então trocar o próprio
# arquivo no "git checkout" não atrapalha o script que já está rodando.
main() {
  local sha="${1:?informe o commit a publicar}"
  local app_dir="${2:-$HOME/hof_pro}"
  local env_file=".env.production"

  cd "$app_dir"
  if [[ ! -f "$env_file" ]]; then
    echo "Falta $app_dir/$env_file. Crie a partir de .env.production.example (docs/DEPLOY.md)." >&2
    exit 1
  fi
  # Alteração feita à mão no código do servidor não é sobrescrita: o deploy para e avisa.
  if [[ -n "$(git status --porcelain --untracked-files=no)" ]]; then
    echo "Há alterações locais no código do servidor. Confira com 'git status' antes de publicar." >&2
    exit 1
  fi

  # Um deploy por vez, também entre o GitHub Actions e quem rodar à mão. A trava some quando o script termina.
  # (flock vem no Linux; sem ele, como no macOS de quem testa, segue sem trava.)
  exec 9> "${TMPDIR:-/tmp}/hofpro-deploy.lock"
  if command -v flock >/dev/null && ! flock -n 9; then
    echo "Outro deploy do HOF PRO está em andamento neste servidor." >&2
    exit 1
  fi

  # Valor de uma variável do .env.production, sem executar o arquivo (vazio se não existir).
  env_value() { sed -n "s/^$1=//p" "$env_file" | tail -n 1 | tr -d "[:space:]\"'"; }

  local compose=(docker compose -f docker-compose.prod.yml) extra
  for extra in $(env_value COMPOSE_EXTRA | tr ',' ' '); do compose+=(-f "$extra"); done
  compose+=(--env-file "$env_file")
  local port
  port="$(env_value HTTP_PORT)"
  port="${port:-80}"
  local previous
  previous="$(git rev-parse HEAD)"

  git fetch --prune --quiet origin
  if ! git cat-file -e "${sha}^{commit}" 2>/dev/null; then
    echo "O commit $sha não existe no repositório remoto." >&2
    exit 1
  fi
  if ! git merge-base --is-ancestor "$sha" origin/main; then
    echo "O commit $sha não está na main: só a main vai para produção." >&2
    exit 1
  fi

  # Backup antes de mexer em qualquer coisa. Na primeira subida ainda não há banco rodando.
  if [[ -n "$("${compose[@]}" ps --status running -q db 2>/dev/null)" ]]; then
    ./deploy/backup.sh
  else
    echo "Banco ainda não está rodando (primeira subida): sem backup."
  fi

  git -c advice.detachedHead=false checkout --quiet --detach "$sha"
  echo "Código: ${previous:0:7} -> ${sha:0:7}"

  # Reconstrói só o que mudou. O backend aplica as migrations ao subir.
  "${compose[@]}" up -d --build --remove-orphans

  local attempt
  for attempt in $(seq 1 60); do
    if curl -fs -o /dev/null "http://127.0.0.1:${port}/api/health"; then
      echo "Produção no ar em ${sha:0:7}."
      # Só imagens sem nome deste projeto (builds antigos). Volumes, banco, fotos e outros projetos não são tocados.
      docker image prune -f --filter "label=com.docker.compose.project=hofpro" >/dev/null
      return 0
    fi
    sleep 5
  done

  echo "A API não respondeu em 5 minutos. Últimas linhas do backend:" >&2
  "${compose[@]}" logs --tail 80 backend >&2 || true
  echo "Para voltar ao código anterior: bash deploy/deploy.sh $previous $app_dir" >&2
  echo "Migrations já aplicadas não são desfeitas; se preciso, restaure o backup (docs/DEPLOY.md)." >&2
  exit 1
}

main "$@"
