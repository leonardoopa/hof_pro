# Deploy em produção

O HOF PRO roda na VPS da comunidade, a mesma do amazon_pay e do placar de votos, em
**https://hof.comunidadedodesconto.com.br**. O Caddy do amazon_pay (contêiner `comunidade_caddy`) é o dono
das portas 80/443, emite o certificado HTTPS e repassa o subdomínio para o HOF PRO pela rede Docker dele.

No fim do guia: como subir num servidor só do HOF PRO, acessado pelo IP ou por domínio próprio.

## O que roda

`docker-compose.prod.yml` sobe três contêineres (projeto `hofpro`). Na VPS da comunidade entra também o
`docker-compose.vps.yml`, que põe o `hof_web` na rede `amazon_pay_default`.

| Contêiner | Função | Porta | Teto de memória |
| --- | --- | --- | --- |
| `hof_web` (Caddy) | serve o frontend compilado e repassa `/api` e `/admin` ao backend | `127.0.0.1:8097`, só o próprio servidor | 96 MB |
| `backend` | Django + FastAPI (uvicorn): espera o banco, aplica migrations e coleta os estáticos ao subir | nenhuma | 320 MB |
| `db` | PostgreSQL 16 | nenhuma | 192 MB |

Dados ficam em volumes Docker: `hofpro_postgres_data` (banco), `hofpro_media_data` (fotos e assinaturas),
`hofpro_static_data` e `hofpro_caddy_data`. O log de cada contêiner tem teto de 30 MB (3 arquivos de 10 MB).

O caminho de um acesso: navegador → `comunidade_caddy` (HTTPS) → `hof_web:80` → backend. O IP do cliente chega
até a auditoria do sistema, e o Django sabe que o acesso foi por HTTPS (cookies do admin só trafegam cifrados).
O Caddy do amazon_pay não grava log de acesso do subdomínio: a busca de pacientes leva o nome na URL.
O uvicorn do backend também roda com `--no-access-log` (a busca aceita CPF); erros e logs da aplicação continuam.

## Primeira subida na VPS

Ordem: DNS, Caddy do amazon_pay, HOF PRO, ligar o subdomínio. Cada passo pode ser conferido antes do próximo.

### 1. DNS

No Registro.br, zona de `comunidadedodesconto.com.br`, crie o registro **A** `hof` apontando para o IP da VPS.
Confira antes de seguir (o Let's Encrypt valida pelo próprio nome, e tentativa falha conta no limite dele):

```bash
dig +short A hof.comunidadedodesconto.com.br
```

### 2. Caddy do amazon_pay

O `Caddyfile` e o `docker-compose.yml` do amazon_pay precisam do bloco `{$HOF_ADDRESS}`, que repassa para
`hof_web:80`. Ele entra por PR no repositório do amazon_pay. Enquanto `HOF_ADDRESS` não estiver no `.env` de lá,
o bloco escuta em `:8098`, porta que o compose não publica: fica inerte e não muda nada no site de ofertas.

### 3. HOF PRO

Na VPS, com o usuário que usa o Docker:

```bash
cd ~
git clone https://github.com/leonardoopa/hof_pro.git hof_pro
cd hof_pro
cp .env.production.example .env.production
chmod 600 .env.production
```

Em `.env.production`, preencha `DJANGO_SECRET_KEY` e `DB_PASSWORD` (os comandos para gerar estão no próprio
arquivo). Os outros valores já vêm prontos para a VPS da comunidade. Guarde a senha do banco num cofre de senhas:
ela fica gravada no volume na primeira subida.

Suba a ponta da `main`:

```bash
bash deploy/deploy.sh "$(git rev-parse origin/main)"
```

A primeira subida constrói as imagens (alguns minutos) e termina com `Produção no ar em ...`. Conferir pela porta local:

```bash
curl -s http://127.0.0.1:8097/api/health
```

### 4. Ligar o subdomínio

No `.env` do amazon_pay (`~/amazon_pay/.env`), faça uma cópia e acrescente uma linha:

```bash
cp ~/amazon_pay/.env ~/amazon_pay/.env.bak-$(date +%Y%m%d)
echo 'HOF_ADDRESS=hof.comunidadedodesconto.com.br' >> ~/amazon_pay/.env
cd ~/amazon_pay && docker compose up -d caddy
```

O Caddy reinicia em um ou dois segundos e emite o certificado.

O cadastro só abre com convite. Gere o primeiro e abra o link que o comando mostra:

```bash
cd ~/hof_pro
docker compose -f docker-compose.prod.yml -f docker-compose.vps.yml --env-file .env.production \
  exec backend python manage.py invite "primeira conta"
```

Para quem assinar depois, repita o comando com o nome da pessoa ou crie o convite em `/admin/accounts/invite/`:
ao salvar, a tela mostra o link para enviar. Cada convite vale para uma conta. O link sai com o endereço de
`PUBLIC_ORIGIN`.

Usuário do admin do Django (`/admin/`):

```bash
cd ~/hof_pro
docker compose -f docker-compose.prod.yml -f docker-compose.vps.yml --env-file .env.production \
  exec backend python manage.py createsuperuser
```

## Backup (obrigatório)

```bash
cd ~/hof_pro && ./deploy/backup.sh
```

Gera em `~/hofpro-backups` o dump do banco (`hofpro-AAAAMMDD-HHMMSS.dump`, formato do `pg_restore`) e um `tar.gz`
com as fotos. O dump só ganha o nome final depois de lido inteiro pelo `pg_restore`, e os arquivos ficam legíveis
só pelo dono. O `deploy/deploy.sh` também faz um backup antes de cada atualização. Agende todo dia:

```bash
crontab -e
# acrescente:
0 3 * * * cd "$HOME/hof_pro" && ./deploy/backup.sh >> "$HOME/hofpro-backups/backup.log" 2>&1
```

O script não apaga backup antigo (a clínica guarda dados por 5 anos). **Copie a pasta para fora da VPS** (outro
disco ou outro provedor): backup que fica só no servidor some junto com ele. O disco da VPS é dividido com os
outros sistemas; acompanhe com `df -h /`.

### Restaurar

O site fica fora do ar durante a restauração. O banco volta exatamente ao estado do dump: o que foi gravado depois
dele se perde.

```bash
cd ~/hof_pro
C=(docker compose -f docker-compose.prod.yml -f docker-compose.vps.yml --env-file .env.production)
"${C[@]}" stop hof_web backend
"${C[@]}" exec -T db pg_restore -U hofpro -d hofpro --clean --if-exists --single-transaction \
  < ~/hofpro-backups/hofpro-AAAAMMDD-HHMMSS.dump
"${C[@]}" run --rm --no-deps -T backend tar -C /data -xzf - < ~/hofpro-backups/media-AAAAMMDD-HHMMSS.tar.gz
"${C[@]}" start backend hof_web
```

`--single-transaction`: se algo falhar, o banco fica como estava. O `tar` devolve as fotos do backup por cima das
atuais; uma foto enviada depois do backup continua no volume, mas sem registro no banco restaurado.

## Atualizar

Com o deploy automático configurado (seção abaixo), basta fazer o merge na `main`. À mão, na VPS:

```bash
cd ~/hof_pro
bash deploy/deploy.sh "$(git ls-remote origin refs/heads/main | cut -f1)"
```

O `deploy/deploy.sh`:

- recusa se faltar o `.env.production`, se houver alteração à mão no código do servidor, se o commit não estiver
  na `main` ou se outro deploy estiver rodando;
- faz o backup, troca o código para o commit, reconstrói e sobe;
- espera a API responder em `127.0.0.1:8097` e apaga as imagens antigas deste projeto (só deste);
- se a API não responder em 5 minutos, mostra o log do backend e o comando para voltar ao commit anterior.

O backend aplica as migrations novas ao subir. A cada deploy o backend e o Caddy do HOF PRO reiniciam: o sistema
fica alguns segundos fora do ar. O site de ofertas e o placar não são tocados.

## Deploy automático (GitHub Actions)

O workflow `.github/workflows/ci-cd.yml` roda:

| Quando | O que faz |
| --- | --- |
| Pull request para `main` ou `staging`, e push na `staging` | testes: pytest no PostgreSQL, checagens e build do frontend, Playwright |
| Push na `main` (merge de um PR) | os mesmos testes e, se todos passarem, o deploy em produção |
| "Run workflow" na aba Actions, escolhendo a `main` | refaz o deploy da `main` |

O deploy entra na VPS por SSH e roda o `deploy/deploy.sh` do próprio commit com o commit do merge. Um deploy por
vez, na ordem dos merges. Se um teste falhar, nada é publicado.

### Configurar uma vez

**1. Chave só para o deploy.** No seu computador, sem senha:

```bash
ssh-keygen -t ed25519 -C "deploy hof_pro" -f ~/.ssh/hofpro_deploy -N ""
```

Na VPS, acrescente a chave pública ao `~/.ssh/authorized_keys` do usuário que usa o Docker, com restrições na
frente da linha (o conteúdo de `~/.ssh/hofpro_deploy.pub` vem depois delas):

```text
no-port-forwarding,no-agent-forwarding,no-X11-forwarding,no-pty ssh-ed25519 AAAA... deploy hof_pro
```

Quem usa o Docker equivale a root na VPS: a chave privada fica só no secret do GitHub. Depois de copiá-la para lá,
apague o arquivo do seu computador ou guarde num cofre de senhas.

**2. Identidade da VPS**, para o GitHub só conectar nela:

```bash
ssh-keyscan -t ed25519 IP_DA_VPS
```

Confira a impressão digital antes de copiar: na VPS, `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub`; no seu
computador, `ssh-keyscan -t ed25519 IP_DA_VPS | ssh-keygen -lf -`. As duas precisam bater.

**3. No GitHub**, em Settings > Environments, crie o environment `production`. Nele, crie os **secrets**:

| Nome | Valor |
| --- | --- |
| `PROD_SSH_HOST` | IP da VPS |
| `PROD_SSH_USER` | usuário do SSH (o que usa o Docker) |
| `PROD_SSH_KEY` | conteúdo inteiro de `~/.ssh/hofpro_deploy` (a chave privada) |
| `PROD_SSH_KNOWN_HOSTS` | a linha que o `ssh-keyscan` mostrou |

Opcionais, como **variables**: `PROD_SSH_PORT` (padrão 22) e `PROD_APP_DIR` (padrão `~/hof_pro` do usuário do SSH).

Para exigir aprovação antes de cada deploy: no mesmo environment, Required reviewers.

**4. Teste**: aba Actions > CI/CD > Run workflow > branch `main`. O job "Deploy em produção" deve terminar com
`Produção no ar em ...`.

## Voltar uma versão

Na VPS, com o commit anterior (aparece no log do deploy como "Código: anterior -> novo"):

```bash
cd ~/hof_pro
bash deploy/deploy.sh COMMIT_ANTERIOR
```

Isso volta o código, mas não desfaz migrations já aplicadas. Se a versão nova mudou o banco de um jeito que a
anterior não entende, restaure o backup feito pelo deploy (seção "Restaurar"). O próximo merge na `main` publica de
novo a versão nova.

## Servidor só do HOF PRO

Num servidor Linux com Docker só para o HOF PRO, o `hof_web` atende direto na porta 80. No `.env.production`:

- apague a linha `COMPOSE_EXTRA` (sem a rede do amazon_pay);
- `HTTP_BIND=0.0.0.0` e `HTTP_PORT=80`;
- `PUBLIC_HOST` com o IP e `PUBLIC_ORIGIN=http://IP`.

No firewall, abra só SSH e HTTP (`sudo ufw allow OpenSSH`, `sudo ufw allow 80/tcp`, `sudo ufw enable`).

Por IP não há HTTPS: senha, token, fotos e anamnese trafegam sem criptografia, e o navegador desliga a câmera.
Serve para teste, não para pacientes reais (dados de saúde, sensíveis pela LGPD). Para HTTPS com domínio próprio:

1. Aponte o domínio (registro A) para o IP do servidor.
2. Em `frontend/Caddyfile`, troque `:80 {` pelo domínio, por exemplo `clinica.com.br {`.
3. Em `docker-compose.prod.yml`, no serviço `hof_web`, publique também a 443: `- "443:443"`.
4. No `.env.production`: `PUBLIC_HOST=clinica.com.br` e `PUBLIC_ORIGIN=https://clinica.com.br`.
5. `sudo ufw allow 443/tcp` e rode o deploy de novo.

O Caddy emite e renova o certificado sozinho.

## Limites conhecidos

- O limite de tentativas de login fica em memória, por isso o backend roda com um processo só.
- O MediaPipe (detecção do rosto) é baixado de CDN pelo navegador; sem internet, os pontos ficam na posição padrão.
- A VPS tem 2 GB de RAM para todos os sistemas. Os tetos de memória acima impedem que o HOF PRO derrube os outros;
  o build de cada deploy usa cerca de 300 MB a mais por alguns minutos.
