#!/usr/bin/env bash
# Backup do banco (arquivo .bak do SQL Server) e das fotos dos pacientes (tar.gz).
# Rodar no servidor, na pasta do projeto:  ./deploy/backup.sh
# Agendar (todo dia às 3h):  crontab -e  e acrescentar
#   0 3 * * * cd /opt/hof_pro && ./deploy/backup.sh >> /var/log/hofpro-backup.log 2>&1
#
# Nada é apagado aqui: a clínica guarda dados por 5 anos. Copie BACKUP_DIR para fora do servidor
# (outro disco, outro provedor); backup que fica só no servidor some junto com ele.
set -euo pipefail

cd "$(dirname "$0")/.."
ENV_FILE="${ENV_FILE:-.env.production}"
set -a
# shellcheck disable=SC1090
. "./$ENV_FILE"
set +a

STAMP="$(date +%Y%m%d-%H%M%S)"
DEST="${BACKUP_DIR:-$HOME/hofpro-backups}"
DB="${DB_NAME:-hofpro}"
COMPOSE=(docker compose -f docker-compose.prod.yml --env-file "$ENV_FILE")
mkdir -p "$DEST"

# Banco: o .bak é gerado dentro do contêiner e copiado para fora. A senha vai por variável, não na linha de comando.
"${COMPOSE[@]}" exec -T sqlserver mkdir -p /var/opt/mssql/backup
"${COMPOSE[@]}" exec -T -e SQLCMDPASSWORD="$DB_PASSWORD" sqlserver /opt/mssql-tools18/bin/sqlcmd -C -b -S localhost -U sa \
  -Q "BACKUP DATABASE [$DB] TO DISK = N'/var/opt/mssql/backup/$DB-$STAMP.bak' WITH INIT, CHECKSUM"
"${COMPOSE[@]}" cp "sqlserver:/var/opt/mssql/backup/$DB-$STAMP.bak" "$DEST/$DB-$STAMP.bak"
"${COMPOSE[@]}" exec -T sqlserver rm -f "/var/opt/mssql/backup/$DB-$STAMP.bak"

# Fotos (pacientes, etiquetas) e assinaturas em arquivo ficam no volume de mídia.
"${COMPOSE[@]}" exec -T backend tar -C /data -czf - media > "$DEST/media-$STAMP.tar.gz"

echo "Backup ok: $DEST/$DB-$STAMP.bak e $DEST/media-$STAMP.tar.gz"
