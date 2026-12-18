# Deploy em produção (por IP)

Este guia sobe o HOF PRO num servidor Linux com Docker, acessado pelo IP público (`http://IP`).

## Antes de começar: limites do acesso por IP

- **Sem HTTPS.** Senha, token, fotos e anamnese trafegam sem criptografia. Use só para teste ou validação, não com pacientes reais. São dados de saúde, sensíveis pela LGPD.
- **Câmera desligada.** O navegador só libera a câmera em HTTPS. "Tirar foto" e a câmera da etiqueta não funcionam; o envio de arquivo de foto funciona.
- **Para ir com pacientes reais**, registre um domínio e siga "Passar para domínio com HTTPS" no fim deste guia. É troca de uma linha.

## O que roda

`docker-compose.prod.yml` sobe três contêineres:

| Contêiner | Função | Porta exposta |
| --- | --- | --- |
| `web` (Caddy) | serve o frontend compilado e repassa `/api` e `/admin` ao backend | `HTTP_PORT` (80) |
| `backend` | Django + FastAPI (uvicorn), aplica migrations e coleta os estáticos ao subir | nenhuma |
| `sqlserver` | SQL Server 2022 Express | nenhuma |

Dados ficam em volumes Docker: `sqlserver_data` (banco), `media_data` (fotos), `static_data` e `caddy_data`.

## 1. Servidor

- Linux x86_64 (amd64). A imagem do SQL Server não existe para ARM.
- Mínimo 2 vCPU, 4 GB de RAM (o SQL Server pede 2 GB) e 40 GB de disco.
- Ubuntu 22.04 ou 24.04.

Instale o Docker (com o plugin compose) seguindo a documentação oficial do Docker para Ubuntu.

Abra só SSH e HTTP no firewall:

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw enable
```

O banco e o backend não publicam porta; não abra a 1433 nem a 8000.

## 2. Código e configuração

```bash
sudo mkdir -p /opt/hof_pro && sudo chown "$USER" /opt/hof_pro
git clone https://github.com/leonardoopa/hof_pro.git /opt/hof_pro
cd /opt/hof_pro
git checkout main
cp .env.production.example .env.production
```

Edite `.env.production`:

- `PUBLIC_HOST`: o IP público do servidor.
- `PUBLIC_ORIGIN`: `http://` + o IP.
- `DJANGO_SECRET_KEY`: gere com `python3 -c "import secrets; print(secrets.token_urlsafe(50))"`.
- `DB_PASSWORD`: 12+ caracteres com maiúscula, minúscula, número e símbolo. Guarde num cofre de senhas; ela fica gravada no volume na primeira subida.

`.env.production` está no `.gitignore`. Não o copie para lugar nenhum público.

## 3. Subir

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
```

A primeira subida baixa as imagens (cerca de 2 GB) e espera o SQL Server aceitar conexões. Acompanhe:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production logs -f backend
```

Pronto quando aparecer `Application startup complete`. Abra `http://IP` e crie a conta em `/cadastro`.

Usuário do admin do Django (`http://IP/admin/`), se precisar:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production exec backend python manage.py createsuperuser
```

## 4. Backup (obrigatório)

```bash
./deploy/backup.sh
```

Gera em `~/hofpro-backups` o `.bak` do banco e um `tar.gz` com as fotos. Agende todo dia:

```bash
crontab -e
# acrescente:
0 3 * * * cd /opt/hof_pro && ./deploy/backup.sh >> /var/log/hofpro-backup.log 2>&1
```

O script não apaga backup antigo (a clínica guarda dados por 5 anos). **Copie a pasta para fora do servidor** (outro disco ou outro provedor): backup que fica só no servidor some junto com ele.

### Restaurar

```bash
C="docker compose -f docker-compose.prod.yml --env-file .env.production"
$C stop backend
$C cp ~/hofpro-backups/hofpro-AAAAMMDD-HHMMSS.bak sqlserver:/var/opt/mssql/backup/restore.bak
# O arquivo copiado chega com o dono do servidor; o SQL Server só lê o que é do usuário mssql.
$C exec -u root sqlserver chown mssql:mssql /var/opt/mssql/backup/restore.bak
$C exec -e SQLCMDPASSWORD="SENHA_DO_BANCO" sqlserver /opt/mssql-tools18/bin/sqlcmd -C -S localhost -U sa \
  -Q "RESTORE DATABASE [hofpro] FROM DISK = N'/var/opt/mssql/backup/restore.bak' WITH REPLACE"
$C exec -T backend tar -C /data -xzf - < ~/hofpro-backups/media-AAAAMMDD-HHMMSS.tar.gz
$C start backend
```

O `tar` devolve as fotos do backup por cima das atuais. Uma foto enviada depois do backup continua no volume, mas sem registro no banco restaurado.

Teste a restauração uma vez, num servidor de teste, antes de precisar dela.

## 5. Atualizar

```bash
cd /opt/hof_pro
./deploy/backup.sh
git pull
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
```

O backend aplica as migrations novas ao subir.

## Passar para domínio com HTTPS

1. Aponte o domínio (registro A) para o IP do servidor.
2. Em `frontend/Caddyfile`, troque a primeira linha `:80 {` pelo domínio, por exemplo `clinica.com.br {`.
3. Em `docker-compose.prod.yml`, no serviço `web`, publique também a 443: `- "443:443"`.
4. No `.env.production`: `PUBLIC_HOST=clinica.com.br` e `PUBLIC_ORIGIN=https://clinica.com.br`.
5. `sudo ufw allow 443/tcp` e suba de novo com `up -d --build`.

O Caddy emite e renova o certificado sozinho. Com HTTPS a câmera volta a funcionar.

## Limites conhecidos

- O limite de tentativas de login fica em memória, por isso o backend roda com um processo só.
- O MediaPipe (detecção do rosto) é baixado de CDN pelo navegador; sem internet, os pontos ficam na posição padrão.
- SQL Server Express limita cada banco a 10 GB. Fotos ficam fora do banco, no volume de mídia, e não contam nesse limite.
