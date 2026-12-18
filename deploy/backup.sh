#!/usr/bin/env bash
# Backup do banco (pg_dump no formato custom, lido pelo pg_restore) e das fotos dos pacientes (tar.gz).
# Rodar no servidor, na pasta do projeto:  ./deploy/backup.sh
# Agendar (todo dia às 3h):  crontab -e  e acrescentar
#   0 3 * * * cd "$HOME/hof_pro" && ./deploy/backup.sh >> "$HOME/hofpro-backups/backup.log" 2>&1
#
# Nada é apagado aqui: a clínica guarda dados por 5 anos. Copie BACKUP_DIR para fora do servidor
# (outro disco, outro provedor); backup que fica só no servidor some junto com ele.
set -euo pipefail
umask 077 # dados de pacientes: só o dono do servidor lê os arquivos

cd "$(dirname "$0")/.."
ENV_FILE="${ENV_FILE:-.env.production}"
set -a
# shellcheck disable=SC1090
. "./$ENV_FILE"
set +a

STAMP="$(date +%Y%m%d-%H%M%S)"
DEST="${BACKUP_DIR:-$HOME/hofpro-backups}"
DB="${DB_NAME:-hofpro}"
COMPOSE=(docker compose -f docker-compose.prod.yml)
extras="${COMPOSE_EXTRA:-}"
for extra in ${extras//,/ }; do COMPOSE+=(-f "$extra"); done
COMPOSE+=(--env-file "$ENV_FILE")
mkdir -p "$DEST"

# Arquivo pela metade nunca fica com nome de backup pronto.
trap 'rm -f "$DEST/$DB-$STAMP.dump.part" "$DEST/media-$STAMP.tar.gz.part"' EXIT

# Banco: o dump sai do contêiner pela saída padrão e só ganha o nome final depois que o pg_restore o lê inteiro.
"${COMPOSE[@]}" exec -T db pg_dump -U "${DB_USER:-hofpro}" -d "$DB" --format=custom > "$DEST/$DB-$STAMP.dump.part"
"${COMPOSE[@]}" exec -T db pg_restore --list < "$DEST/$DB-$STAMP.dump.part" > /dev/null
mv "$DEST/$DB-$STAMP.dump.part" "$DEST/$DB-$STAMP.dump"

# Fotos (pacientes, etiquetas) e assinaturas em arquivo ficam no volume de mídia.
"${COMPOSE[@]}" exec -T backend tar -C /data -czf - media > "$DEST/media-$STAMP.tar.gz.part"
mv "$DEST/media-$STAMP.tar.gz.part" "$DEST/media-$STAMP.tar.gz"

echo "Backup ok: $DEST/$DB-$STAMP.dump e $DEST/media-$STAMP.tar.gz"
