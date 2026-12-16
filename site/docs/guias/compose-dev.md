---
sidebar_position: 4
title: Compose de desenvolvimento
---

# Compose de desenvolvimento

A aplicação inteira roda no Docker Compose, com o `docker-compose.yml` da raiz do `boleto-docs`: infraestrutura (PostgreSQL, Valkey e Mailpit), migração do banco, backend e frontend. Só os comandos padrão do Docker Compose, sem `-f` e sem scripts. O `up` padrão não usa profile. Os profiles `docs` e `observability` são opcionais. O requisito é o mesmo do [ambiente do desenvolvedor](./ambiente-do-dev.md): Docker com Compose, mais os repositórios `boleto-backend`, `boleto-migrations` e `boleto-frontend` ao lado do `boleto-docs`. Nenhum comando exige administrador. As decisões estão no [ADR 0035](../adr/0035-compose-sobe-a-aplicacao-inteira.md) e no [ADR 0082](../adr/0082-servico-frontend-no-compose.md) (frontend), que substitui em parte o [ADR 0022](../adr/0022-compose-unico.md) e o [ADR 0034](../adr/0034-servico-backend-no-compose.md) (e no [ADR 0020](../adr/0020-compose-dev.md), substituído em parte).

## Serviços

| Serviço | Imagem (`versions.toml`) | No host | Para que serve |
|---|---|---|---|
| `postgres` | PostgreSQL 18.7 | `127.0.0.1:5432` | Banco `boleto` |
| `valkey` | Valkey 9.1.4 ([ADR 0006](../adr/0006-valkey.md)) | `127.0.0.1:6379` | Compatível com Redis, com senha |
| `mailpit` | Mailpit 1.34.0 | SMTP `127.0.0.1:1025`, interface `http://localhost:8025` | Captura todo e-mail enviado, inclusive o convite e a recuperação de senha do backend ([Convite e senha](./convite-e-senha.md)) |
| `flyway` | Imagem do `boleto-migrations` (Flyway por JAR, [ADR 0024](../adr/0024-flyway-jar-corretto.md)), build de `MIGRATIONS_CONTEXT` (padrão `../boleto-migrations`) | nenhuma | Aplica as migrações a cada `up` e sai |
| `backend` | API Spring Boot, build de `BACKEND_CONTEXT` (padrão `../boleto-backend`), imagem `boleto-backend:dev` | `http://localhost:8080` (`BACKEND_PORT`) | API do backend com autenticação, health e Swagger ([ADR 0034](../adr/0034-servico-backend-no-compose.md)) |
| `guarda-worktree` | Imagem do `postgres` só pelo `sh`, script `docker/guarda-worktree.sh` | nenhuma | Recusa um `*_CONTEXT` dentro de `.worktrees` e sai. O `flyway`, o `backend` e o `frontend` esperam por ele ([ADR 0083](../adr/0083-recusa-de-worktree-no-compose.md)) |
| `frontend` | SPA Angular servida por nginx, build de `FRONTEND_CONTEXT` (padrão `../boleto-frontend`), imagem `boleto-frontend:dev` ([ADR 0079](../adr/0079-imagem-e-nginx-do-frontend.md)) | `http://localhost:4200` (`FRONTEND_PORT`) | Landing pública, `/entrar` e o painel. O nginx repassa `/api/` ao `backend` ([ADR 0076](../adr/0076-mesma-origem-por-proxy-nginx.md)). Espera o backend saudável ([ADR 0082](../adr/0082-servico-frontend-no-compose.md)) |
| `docs` (profile `docs`) | Site Docusaurus, build de `docker/docs.Dockerfile` | `http://localhost:3000/boleto-docs/` | Documentação com recarga ao salvar |
| `otel-lgtm` (profile `observability`) | Grafana LGTM 0.41.1 (Grafana, Loki, Tempo e Prometheus), [ADR 0059](../adr/0059-profile-observability-otel-lgtm.md) | Grafana em `http://127.0.0.1:3001` (`GRAFANA_PORT`). OTLP só na rede interna | Métricas, traces e logs do backend, com o dashboard "Boleto: backend" |

As portas ficam só em `127.0.0.1`: outras máquinas da rede não alcançam os serviços.

O banco sobe só com o superusuário e o banco `boleto`. O schema e as roles de migração e de aplicação são do `boleto-migrations`, que o serviço `flyway` aplica a cada `up` (ver [Migrações do banco](#migrações-do-banco)).

## Comandos

Na raiz do `boleto-docs`, com `../boleto-backend`, `../boleto-migrations` e `../boleto-frontend` ao lado:

```bash
docker compose up -d           # sobe infraestrutura, migração, backend e frontend (constrói as imagens no 1º uso)
docker compose up -d --build   # depois de mudar código do backend, do frontend ou das migrações
docker compose down            # derruba tudo e mantém os dados
docker compose down -v         # derruba tudo e apaga os dados
docker compose ps              # estado dos serviços
docker compose logs -f backend # acompanha o log de um serviço
```

Funcionam igual no PowerShell, no Bash e no Zsh.

- O `up -d` constrói as imagens `boleto-migrations:dev`, `boleto-backend:dev` e `boleto-frontend:dev` só quando elas não existem. Depois de mudar o código do backend, do frontend ou as migrações, use `up -d --build`. O Compose não reconstrói sozinho a cada `up`: o `--build` é manual.
- O `up -d` devolve o terminal assim que os containers iniciam. O backend leva até cerca de 1 minuto para ficar saudável (`start_period` de 60 s) e o frontend só inicia depois dele. Acompanhe com `docker compose ps` ou use `--wait` (ver abaixo).
- `down` remove todos os containers, inclusive o backend, e mantém os volumes `boleto-dev_postgres_data` e `boleto-dev_valkey_data`. O próximo `up` volta com os mesmos dados.
- `down -v` apaga esses volumes. É o reset: o próximo `up` cria banco e Valkey vazios e o `flyway` recria o schema. Não apaga imagens nem o `.env`.
- Para abrir o `psql` dentro do container: `docker compose exec postgres psql -U postgres -d boleto`.

### Esperar ficar saudável (`--wait`)

`docker compose up -d --wait` continua válido e é o recomendado em scripts, porque só sai quando tudo está saudável e falha se algum serviço não ficar. O `flyway` termina com código 0 e o `--wait` o aceita (verificado na demonstração do [Task 7](../progresso/task-07-esqueleto-backend.md) e na do [ADR 0035](../adr/0035-compose-sobe-a-aplicacao-inteira.md)). No dia a dia, `docker compose up -d` basta.

### Só a infraestrutura ou só a migração

```bash
docker compose up -d --wait postgres valkey mailpit   # só PostgreSQL, Valkey e Mailpit, esperando ficarem saudáveis
docker compose run --build --rm flyway                # só a migração (sobe o PostgreSQL se preciso) e sai
```

A CI do `boleto-docs` usa o primeiro comando, porque não tem acesso aos repositórios privados `boleto-backend`, `boleto-migrations` e `boleto-frontend`. Quem não tem os três repositórios ao lado também pode usá-lo.

### Sem os repositórios ao lado

O `up -d` precisa construir as imagens do `backend`, do `flyway` e do `frontend`. Se `../boleto-backend`, `../boleto-migrations` ou `../boleto-frontend` não existir (e a imagem ainda não estiver construída), o Compose para com a pasta nomeada no erro:

```
unable to prepare context: path "C:\...\boleto-migrations" not found
```

Clone o repositório que falta ao lado do `boleto-docs`, ou aponte `BACKEND_CONTEXT`, `MIGRATIONS_CONTEXT` e `FRONTEND_CONTEXT` para onde eles estão (veja [Em worktree do git](#em-worktree-do-git)). Sem os repositórios, suba só a infraestrutura pelo comando da seção anterior. O Compose não checa as pastas antes do build e o [ADR 0035](../adr/0035-compose-sobe-a-aplicacao-inteira.md) descarta o script. O diagnóstico é o `bootstrap compose-env` (veja [Caminho de build dentro de .worktrees](#caminho-de-build-dentro-de-worktrees)).

### Site de documentação (profile `docs`)

O serviço `docs` fica em profile, para não construir o site a cada `up` (o outro serviço em profile é o `otel-lgtm`, em [Observabilidade](#observabilidade)).

```bash
docker compose up -d --wait docs      # sobe só o site (http://localhost:3000/boleto-docs/)
docker compose --profile docs up -d   # a aplicação inteira e o site juntos
docker compose --profile docs down    # derruba tudo, inclusive o site
```

Serviço de profile só é parado quando o profile está ativo. `docker compose down` sem `--profile docs` deixa o site rodando.

A primeira subida do site instala as dependências e leva alguns minutos. Para o build de produção (links quebrados falham):

```bash
docker compose --profile docs run --rm --no-deps docs sh -c "npm ci && npm run build"
```

### Migrações do banco

O serviço `flyway` usa a imagem do repositório `boleto-migrations`, que precisa estar ao lado do `boleto-docs` (`../boleto-migrations`). Ele sobe no `up` padrão: o backend só inicia depois do banco saudável e da migração concluída com sucesso ([ADR 0027](../adr/0027-migracao-primeiro-passo.md)). Para rodar só a migração:

```bash
docker compose run --build --rm flyway   # sobe o PostgreSQL se preciso, aplica as migrações e sai
```

- O comando usa `run --rm` e não `up --exit-code-from`: este implica `--abort-on-container-exit` e pararia o PostgreSQL ao fim. O `run` deixa o banco rodando e o container do `flyway` é removido. O código de saída do comando é o do Flyway (`echo $?`).
- O comando espera o PostgreSQL ficar saudável (`depends_on` com `service_healthy`), roda `migrate` e `validate` e sai com o código do Flyway. Qualquer falha (SQL inválido, migração aplicada e depois alterada, senha errada) termina com código diferente de zero.
- Rodar de novo é seguro: sem migração nova, o Flyway não faz nada. O `up` padrão roda o `flyway` a cada vez.
- `down -v` apaga o banco, e o próximo `up` recria o schema.
- A senha da role `boleto_app` (a que o backend usa) vem de `BOLETO_APP_PASSWORD` (padrão `boleto_app_dev`) e é aplicada a cada execução.
- Para ver o schema, criar uma migração e a regra expand/contract, veja [Migrações do banco](./migracoes.md).

### Backend

O serviço `backend` constrói a imagem do repositório `boleto-backend` (ao lado do `boleto-docs`, em `../boleto-backend`). Só sobe depois do banco saudável e da migração concluída com sucesso ([ADR 0027](../adr/0027-migracao-primeiro-passo.md) e [ADR 0034](../adr/0034-servico-backend-no-compose.md)).

```bash
docker compose up -d --build   # reconstrói e sobe depois de mudar o código
docker compose logs -f backend
docker compose ps
```

- Endereços (porta padrão 8080, `BACKEND_PORT` troca): `http://localhost:8080/actuator/health`, `http://localhost:8080/swagger-ui.html` (redireciona para `/swagger-ui/index.html`) e `http://localhost:8080/v3/api-docs`. `/swagger-ui` sem a extensão responde 404.
- O health mostra `status` e `components` (`db`, `diskSpace`, `ping`, liveness e readiness), sem `details`. O `db` fica `UP` só se a conexão como `boleto_app` funcionar.
- O Swagger só existe porque o Compose liga `SPRINGDOC_API_DOCS_ENABLED` e `SPRINGDOC_SWAGGER_UI_ENABLED`. A imagem sem essas variáveis não o serve.
- O processo roda com o usuário `10001`: `docker compose exec backend id -u`.
- Desde o Task 8 o backend escreve logs em JSON (uma linha por evento, com `traceId`; [ADR 0041](../adr/0041-logs-json-com-traceid.md)). Sem o prefixo do Compose, o `jq` lê a saída; `fromjson?` deixa passar linhas que não sejam JSON:
  ```bash
  docker compose logs --no-log-prefix backend | jq -R 'fromjson? // .'
  ```
  Esse comando depende da imagem do backend reconstruída com `docker compose up -d --build`. A imagem construída antes do Task 8 escreve texto.
- Erros da API saem em Problem Details com `codigo` e `traceId` ([Erros da API](../arquitetura/erros-da-api.md)). O `traceId` do corpo é o mesmo do cabeçalho `X-Trace-Id` e do log.
- O Compose sobe o PostgreSQL com a migração já aplicada, então a V2 e a V3 do `boleto-migrations` chegam com o `up -d --build`, sem apagar dados.
- Desde o Task 9 o backend depende do Valkey (`service_healthy`): guarda refresh tokens, blacklist e limites ([Autenticação](../arquitetura/autenticacao.md)). O Compose define `SPRING_DATA_REDIS_HOST`, `SPRING_DATA_REDIS_PORT` e `SPRING_DATA_REDIS_PASSWORD` (a mesma `VALKEY_PASSWORD`).
- O Compose liga `BOLETO_JWT_GERAR_CHAVE_EFEMERA=true`: a chave JWT é gerada a cada início e os tokens deixam de valer quando o backend reinicia ([ADR 0044](../adr/0044-jwt-es256-e-chave.md)). Só dev.
- Desde o Task 10 o backend também depende do Mailpit (`service_healthy`) e envia a ele os e-mails de convite e de recuperação de senha por SMTP (`SPRING_MAIL_HOST=mailpit`, `SPRING_MAIL_PORT=1025`). Veja os e-mails em `http://localhost:8025` ([Convite e senha](./convite-e-senha.md)). `BOLETO_APP_URL_BASE` (padrão `http://localhost:4200`) é a base dos links e `BOLETO_EMAIL_REMETENTE` o remetente ([ADR 0053](../adr/0053-email-smtp-link-e-modelos.md)).
- O Compose define as chaves do CPF cifrado (`BOLETO_PII_CPF_CHAVES_1`, `BOLETO_PII_CPF_VERSAO_ATUAL` e `BOLETO_PII_CPF_INDICE_CHAVE`) com constantes públicas de desenvolvimento, que não são segredos. O backend não sobe sem chaves, e a chave efêmera não serve no Compose: o CPF gravado ficaria ilegível depois do restart ([Chaves de CPF](./chaves-de-cpf.md), [ADR 0054](../adr/0054-cpf-criptografado-e-blind-index.md)).
- O administrador inicial é criado no primeiro início com `BOLETO_ADMIN_INICIAL_EMAIL` (padrão `admin@boleto.test`) e `BOLETO_ADMIN_INICIAL_SENHA` (padrão de dev no `docker-compose.yml`, que segue a [política de senha](../adr/0052-politica-de-senha.md): 12 a 128 caracteres). Trocar a variável depois não muda a senha de quem já existe ([ADR 0049](../adr/0049-administrador-inicial.md)).

### Frontend

O serviço `frontend` constrói a imagem do repositório `boleto-frontend` (ao lado do `boleto-docs`, em `../boleto-frontend`) e serve a SPA Angular por nginx ([ADR 0079](../adr/0079-imagem-e-nginx-do-frontend.md)). Só inicia depois do backend saudável, porque o nginx repassa `/api/` a ele ([ADR 0082](../adr/0082-servico-frontend-no-compose.md)).

```bash
docker compose up -d --build frontend   # reconstrói só o frontend (o backend precisa estar saudável)
docker compose logs -f frontend
```

- Endereço: `http://localhost:4200` (`FRONTEND_PORT` troca; se trocar, ajuste também `BOLETO_APP_URL_BASE`, a base dos links dos e-mails). `/` é a página pública, `/entrar` o login e `/painel/inicio` o painel.
- A API é chamada na mesma origem, em `/api/...`. Não há CORS ([ADR 0076](../adr/0076-mesma-origem-por-proxy-nginx.md)).
- A configuração em runtime ([ADR 0077](../adr/0077-configuracao-em-runtime.md)) vem das variáveis `FRONTEND_API_BASE_URL`, `FRONTEND_AMBIENTE` e `FRONTEND_BACKEND_URL`, gravadas em `/config.json` ao iniciar. Confira com `curl http://localhost:4200/config.json`. Nenhum segredo entra nesse arquivo.
- O processo roda com o usuário `10001` e a imagem aceita `--read-only` com `/tmp` gravável: `docker compose exec frontend id -u`.
- Para desenvolver com recarga ao salvar, rode `ng serve` no `boleto-frontend` (`npm start`, porta 4200, proxy para o backend em `127.0.0.1:8080`). Pare o serviço `frontend` do Compose antes, para liberar a porta: `docker compose stop frontend`.
- O login do administrador de dev está em [Conectando](#conectando). O IP que o backend enxerga é o do nginx (limite por IP compartilhado no dev; em produção configure `boleto.seguranca.proxies-confiaveis`, [ADR 0076](../adr/0076-mesma-origem-por-proxy-nginx.md)).
### Em worktree do git
O caminho `../boleto-backend` não resolve em um worktree. Aponte os contextos para os repositórios, no `.env` ou no shell:
```powershell
$env:BACKEND_CONTEXT = 'C:/caminho/boleto-backend'          # ou o worktree do backend
$env:MIGRATIONS_CONTEXT = 'C:/caminho/boleto-migrations'
$env:FRONTEND_CONTEXT = 'C:/caminho/boleto-frontend'
docker compose up -d --build
```
Aponte para o repositório principal. Um caminho dentro de `.worktrees` é recusado (próxima seção).
### Caminho de build dentro de .worktrees
**Sintoma.** O `docker compose up -d --build` falha com `unable to prepare context: path "...\boleto-frontend\.worktrees\task-13-cobertura" not found`, ou o `up` para com `service "guarda-worktree" didn't complete successfully: exit 1`. Num terminal novo a subida funciona.
**Causa.** Uma variável `BACKEND_CONTEXT`, `MIGRATIONS_CONTEXT` ou `FRONTEND_CONTEXT` ficou definida no terminal (em geral por um agente que usou um worktree numa demonstração). A variável do terminal vale mais que o `.env` e os padrões do `docker-compose.yml`. O worktree foi apagado depois, ou continua existindo com o código de outra branch.
**Como o Compose reage** ([ADR 0083](../adr/0083-recusa-de-worktree-no-compose.md)):
- Worktree que **ainda existe**: o serviço `guarda-worktree` falha e o `flyway`, o `backend` e o `frontend` não iniciam. Leia a mensagem com `docker compose logs guarda-worktree`. Ela nomeia a variável e o valor.
- Worktree **apagado**: o Docker falha na preparação do contexto, antes de qualquer container, e o guarda não chega a rodar (o Compose não consegue recusar antes do build). O erro `unable to prepare context` é o do Docker.
**Como resolver.**
1. Veja o que o terminal define. O `bootstrap compose-env` mostra as variáveis `*_CONTEXT`, `COMPOSE_*` e `*_PORT` e avisa as que apontam para `.worktrees` ou para uma pasta que não existe (o `doctor` mostra a mesma seção):
   ```powershell
   .\bootstrap\bootstrap.ps1 compose-env
   ```
   ```bash
   bootstrap/bootstrap.sh compose-env
   ```
2. Remova as variáveis do terminal e suba de novo:
   ```powershell
   Remove-Item Env:BACKEND_CONTEXT, Env:MIGRATIONS_CONTEXT, Env:FRONTEND_CONTEXT -ErrorAction SilentlyContinue
   docker compose up -d --build
   ```
   ```bash
   unset BACKEND_CONTEXT MIGRATIONS_CONTEXT FRONTEND_CONTEXT
   docker compose up -d --build
   ```
   Se também estiver no `.env`, corrija a linha.
**Quando o worktree é de propósito** (demonstração de agente), libere com `BOLETO_PERMITIR_WORKTREE=1`. Defina só no processo do script e remova ao final; não grave no `.env` nem deixe num terminal que outra pessoa use:
```powershell
$env:BOLETO_PERMITIR_WORKTREE = '1'
docker compose -p boleto-demo up -d --build
Remove-Item Env:BOLETO_PERMITIR_WORKTREE
```
Só o valor `1` libera. O guarda checa o texto `.worktrees` no caminho, com `/` ou `\`.

### Sem tocar no ambiente que já roda

Use outro nome de projeto e outras portas, como na demonstração do [ADR 0035](../adr/0035-compose-sobe-a-aplicacao-inteira.md):

```powershell
$env:POSTGRES_PORT = '25434'; $env:BACKEND_PORT = '18080'; $env:VALKEY_PORT = '26380'
$env:MAILPIT_SMTP_PORT = '21026'; $env:MAILPIT_UI_PORT = '28026'
docker compose -p boleto-demo up -d --build
docker compose -p boleto-demo down -v --remove-orphans   # apaga só este ambiente
```

**Cuidado com as imagens.** O Compose fixa `boleto-backend:dev`, `boleto-migrations:dev` e `boleto-frontend:dev`, e o nome do projeto (`-p`) não muda essas tags. O `up -d --build` de outro projeto reconstrói e sobrescreve as imagens do `boleto-dev`. Para não tocar nelas, passe um segundo arquivo (`-f docker-compose.yml -f demo.override.yml`) que só troque os nomes. Na demonstração do Task 9 ele foi assim (a do Task 13 acrescentou `frontend:` com `image: boleto-t13c-frontend:demo`, e trocou a porta com `FRONTEND_PORT` e `BOLETO_APP_URL_BASE`):

```yaml
services:
  backend:
    image: boleto-demo-task09-backend:demo
  flyway:
    image: boleto-demo-task09-migrations:demo
```

Na demonstração do Task 14 o arquivo trocou as três imagens (`boleto-migrations:task14`, `boleto-backend:task14` e `boleto-frontend:task14`) e o projeto foi `boleto-task14`, com as portas 15432, 16379, 11025, 18025, 18080 e 14200. Como o frontend veio de um worktree, o script definiu `FRONTEND_CONTEXT` e `BOLETO_PERMITIR_WORKTREE=1` só no próprio processo. Rode scripts assim com `pwsh -NoProfile -File <script>.ps1`: as variáveis morrem com o processo e nenhum terminal fica apontando para um worktree (o erro que originou o [ADR 0083](../adr/0083-recusa-de-worktree-no-compose.md)).

Remova essas imagens depois do `down -v`. Outra observação da mesma demonstração: o `up -d --build --wait` voltou com código 0 enquanto `backend` e `flyway` ainda estavam em `Created`. Confirme o `/actuator/health` antes de usar o ambiente.

Para rodar o backend fora do Compose (`./gradlew bootRun`) contra o PostgreSQL deste Compose, veja o README do `boleto-backend`: ele usa `POSTGRES_PORT` com o profile `dev`.

## Conectando

Valores padrão do `docker-compose.yml` (também listados no `.env.example`). São só para desenvolvimento local.

| Serviço | Endereço | Credenciais |
|---|---|---|
| PostgreSQL (administrador) | `jdbc:postgresql://localhost:5432/boleto` | `postgres` / `postgres_dev` |
| PostgreSQL (aplicação, depois da migração) | `jdbc:postgresql://localhost:5432/boleto` | `boleto_app` / `boleto_app_dev` (`BOLETO_APP_PASSWORD`) |
| Frontend | `http://localhost:4200` (landing), `/entrar` e `/painel` | administrador de dev (`admin@boleto.test`, senha no `docker-compose.yml`) |
| Backend | `http://localhost:8080/actuator/health` e `http://localhost:8080/swagger-ui.html` | sem autenticação (Task 9) |
| Valkey | `redis://localhost:6379` | senha `valkey_dev` (sem usuário) |
| Mailpit SMTP | `localhost:1025` | sem autenticação |
| Mailpit interface | `http://localhost:8025` | |
| Grafana (profile `observability`) | `http://127.0.0.1:3001` | `admin` / `admin_dev` (`GRAFANA_ADMIN_PASSWORD`) |

## Mudando portas e senhas

Os valores padrão estão no próprio `docker-compose.yml` (por exemplo, `${POSTGRES_PASSWORD:-postgres_dev}`). O `.env` é opcional. Para trocar algum valor, copie o `.env.example` para `.env` na raiz (o arquivo não vai para o git), edite e rode `docker compose up -d` de novo. Variáveis: `POSTGRES_PORT`, `VALKEY_PORT`, `MAILPIT_SMTP_PORT`, `MAILPIT_UI_PORT`, `DOCS_PORT`, `GRAFANA_PORT`, `GRAFANA_ADMIN_PASSWORD`, `BOLETO_OTEL_ATIVO`, `COMPOSE_PROFILES`, `BACKEND_PORT`, `FRONTEND_PORT`, `BACKEND_CONTEXT`, `MIGRATIONS_CONTEXT`, `FRONTEND_CONTEXT`, `BOLETO_PERMITIR_WORKTREE`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `VALKEY_PASSWORD` e `BOLETO_APP_PASSWORD`. Uma variável de ambiente do shell com o mesmo nome vence o `.env`.

Usuário e senha do PostgreSQL só valem na criação do volume. Depois de mudá-los, rode `docker compose down -v`.

## De onde vêm as imagens

As imagens (tag e digest) ficam no bloco gerado do próprio `docker-compose.yml`, entre `# >>> platform-versions` e `# <<< platform-versions`. A [sincronização](./versoes.md) escreve o bloco a partir do `versions.toml`, com uma âncora YAML por imagem em `x-images`, e os serviços usam `image: *postgres-image` e equivalentes. Não edite o bloco à mão: o `npm run sync:check` (e a CI) falha se ele divergir do `versions.toml`. Para trocar uma versão, altere o `versions.toml` e rode `npm run sync`. As imagens `boleto-migrations:dev` e `boleto-backend:dev` são construídas localmente e não entram no bloco.

## Ambiente que já estava rodando

O arquivo mantém `name: boleto-dev`. Os containers (`boleto-dev-postgres-1`, `boleto-dev-valkey-1`, `boleto-dev-mailpit-1`) e os volumes (`boleto-dev_postgres_data`, `boleto-dev_valkey_data`) são os mesmos de antes, então os dados continuam. Quem subiu o ambiente com `compose/dev.ps1` ou `compose/dev.sh` e atualizou para este arquivo só precisa rodar, na raiz, `docker compose up -d`. O Compose recria um container se a configuração dele mudou. Os dados ficam nos volumes e não se perdem na recriação. Não rode `down -v` se quiser mantê-los. O volume `boleto-docs_docs_node_modules` (cache do site, projeto antigo `boleto-docs`) fica sem uso e pode ser removido com `docker volume rm boleto-docs_docs_node_modules`.

Quem usava o `compose/.env` (ignorado pelo git, por isso a pasta `compose/` pode continuar na máquina depois do pull): copie os valores trocados (senhas, portas) para o `.env` da raiz (modelo: `.env.example`), apague a pasta `compose/` e rode `docker compose up -d`. Sem essa cópia, valem os padrões do arquivo (`postgres_dev`, `valkey_dev`, portas 5432, 6379 e 8025). Senha diferente da que o volume já guarda não troca a senha do PostgreSQL existente: use a mesma senha ou `docker compose down -v`.

## Problemas conhecidos

- **`unable to prepare context: path ... not found`:** falta `../boleto-backend` ou `../boleto-migrations` (ou o worktree não resolve o caminho; vale também para `../boleto-frontend`) ou um `*_CONTEXT` esquecido no terminal apontando para um worktree apagado. Veja [Sem os repositórios ao lado](#sem-os-repositórios-ao-lado) e [Caminho de build dentro de .worktrees](#caminho-de-build-dentro-de-worktrees).
- **`service "guarda-worktree" didn't complete successfully`:** um `*_CONTEXT` aponta para dentro de `.worktrees`. Veja [Caminho de build dentro de .worktrees](#caminho-de-build-dentro-de-worktrees).
- **Porta ocupada** (por exemplo, um PostgreSQL instalado na máquina): o `up` falha com `port is already allocated` ou `address already in use`. Defina outra porta no `.env` (`POSTGRES_PORT=5433`) e rode o `up` de novo.
- **Limite de pulls dos registros:** as imagens do Valkey e do Mailpit vêm do `docker.io`, e a do PostgreSQL vem do `public.ecr.aws`. Os dois limitam pulls anônimos (o `public.ecr.aws` respondeu `Data limit exceeded` na CI). Se o pull falhar, espere e tente de novo, ou faça `docker login`. A CI usa um cache das imagens para evitar isso ([ADR 0021](../adr/0021-cache-imagens-ci.md)); na máquina do dev, o Docker já guarda as imagens baixadas.
- **Volume do PostgreSQL 18:** o volume é montado em `/var/lib/postgresql`, não em `/var/lib/postgresql/data`. No PostgreSQL 18 os dados ficam em `/var/lib/postgresql/18/docker`.
- **Dois ambientes na mesma máquina:** o nome do projeto é fixo (`boleto-dev`). Para uma segunda cópia (por exemplo, outro clone), use `docker compose -p outro-nome ...` e troque as portas por variáveis de ambiente.
- **`/swagger-ui` dá 404:** o endereço é `/swagger-ui.html` ou `/swagger-ui/index.html`.
- **Backend não fica saudável:** veja `docker compose logs backend`. Causas prováveis: senha de `boleto_app` diferente da gravada no banco (o `flyway` a regrava a cada `up`) ou migração que falhou (`docker compose logs flyway`).
- **Grafana sem dados:** o profile `observability` está ligado, mas `BOLETO_OTEL_ATIVO` continua `false`. Veja [Observabilidade](#observabilidade).
- **Mudei o código e nada mudou:** o `up -d` não reconstrói imagens que já existem. Use `docker compose up -d --build`.

## Observabilidade

O profile `observability` sobe o `otel-lgtm` (Grafana, Loki, Tempo e Prometheus em um contêiner) e é opcional: sem ele, `docker compose up -d` sobe os mesmos cinco serviços de sempre, sem erro e sem envio de telemetria. As decisões estão nos [ADR 0057](../adr/0057-instrumentacao-micrometer-tracing-e-otlp.md), [ADR 0058](../adr/0058-metricas-proprias-rotulos-e-dashboard.md) e [ADR 0059](../adr/0059-profile-observability-otel-lgtm.md).

### Ligar

São dois ajustes, porque um profile não muda o ambiente de outro serviço. No `.env` da raiz (modelo em `.env.example`) ou no shell:

```text
COMPOSE_PROFILES=observability
BOLETO_OTEL_ATIVO=true
```

```bash
docker compose up -d --build   # com os dois valores acima, sobe o otel-lgtm junto e o backend passa a enviar dados
```

Sem mexer no `.env`, o profile também pode ir na linha de comando (`docker compose --profile observability up -d`), com `BOLETO_OTEL_ATIVO=true` no ambiente.

- **Profile ligado e interruptor desligado:** o Grafana sobe, mas vazio, porque o backend não envia nada. É o engano mais comum.
- **Interruptor ligado e profile desligado:** o backend tenta enviar para um `otel-lgtm` que não existe. Ligue os dois ou nenhum.
- Desligar: remova os dois valores e rode `docker compose up -d` de novo. `docker compose --profile observability down` derruba também o `otel-lgtm`. `down -v` apaga o volume `lgtm_data` (os dados do Grafana, Loki, Tempo e Prometheus).

### Onde ver

Grafana em `http://127.0.0.1:3001` (`GRAFANA_PORT` troca a porta). O login é obrigatório: usuário `admin` e senha `admin_dev` (`GRAFANA_ADMIN_PASSWORD`), constante de desenvolvimento como as outras senhas do Compose.

| O que | Onde no Grafana |
|---|---|
| Dashboard | Dashboards, pasta **Boleto**, "Boleto: backend" (`/d/boleto-backend`). Latência (p50, p95, p99 e p95 por rota), requisições por resultado, taxa de erro 4xx e 5xx, logins por resultado, bloqueios de conta, limites excedidos (429) por tipo, falhas e envios de e-mail por tipo e os logs do backend filtrados por `traceId` |
| Métricas | Explore, datasource **Prometheus**: `boleto_login_total`, `boleto_conta_bloqueios_total`, `boleto_limite_excedido_total`, `boleto_email_envio_total` e `http_server_requests_seconds_*` |
| Traces | Explore, datasource **Tempo**: busque pelo `traceId` |
| Logs | Explore, datasource **Loki**: `{service_name="boleto-backend"} \| trace_id="<traceId>"` |

O `traceId` é o mesmo no log JSON, no Problem Details, no cabeçalho `X-Trace-Id` da resposta, no trace e no log do Loki: pegue o do cabeçalho de uma resposta e abra o trace no Tempo. O dashboard e o provisionamento ficam em `observabilidade/` e o Grafana os lê somente leitura: para mudar um painel, edite o JSON por PR.

### O que a CI confere

A CI do `boleto-docs` não sobe o `otel-lgtm` (imagem grande e limite de downloads do Docker Hub). Ela valida `docker compose --profile observability config`, confere que o `up` padrão não inclui o serviço e roda os testes do compose e do dashboard.

## Como é testado

| Teste | O que cobre | Onde roda |
|---|---|---|
| `scripts/compose.test.mjs` (`npm test`) | Nome do projeto `boleto-dev`, só o compose da raiz, o `up` padrão com `postgres`, `valkey`, `mailpit`, `flyway`, `backend` e `frontend` (sem profile) e o `docs` no profile `docs`, o `flyway` roda uma vez e espera o banco saudável, o `backend` espera o banco saudável e o `flyway` concluído, publica só em `127.0.0.1`, espera o Valkey e o Mailpit saudáveis (Tasks 9 e 10), recebe as variáveis de e-mail e as chaves de CPF de desenvolvimento (constantes públicas que começam com `DEV-ONLY-`, nunca uma chave real nem a efêmera), toda imagem de registro vem de uma âncora do bloco gerado e tem digest, todo serviço de infraestrutura tem healthcheck, toda porta fica em `127.0.0.1`, toda variável tem valor padrão e consta no `.env.example` com o mesmo valor, o `frontend` publica `127.0.0.1:4200`, espera o backend saudável, usa `/api` e não leva segredo, e a CI nomeia só `postgres valkey mailpit`. O `guarda-worktree` sobe no `up` padrão, recebe os três `*_CONTEXT` e `BOLETO_PERMITIR_WORKTREE` (padrão `0`), e o `flyway`, o `backend` e o `frontend` esperam por ele. O script roda de verdade com `sh`: aceita os padrões, recusa cada `*_CONTEXT` com `.worktrees` (barra e contrabarra) com a mensagem em português e só libera com `1` Para o profile `observability`: o `otel-lgtm` só existe nele, com imagem por âncora e digest, Grafana em `127.0.0.1` com login, portas OTLP não publicadas, dashboard e provisionamento montados somente leitura, e o backend com `BOLETO_OTEL_ATIVO` desligado por padrão e sem depender do `otel-lgtm` | Local e CI |
| `scripts/dashboard.test.mjs` (`npm test`) | O dashboard "Boleto: backend": JSON válido, `uid` fixo, só os datasources `prometheus`, `loki` e `tempo`, painéis pedidos (inclusive a falha de e-mail), consultas sem rótulo que identifique pessoa e provider de provisionamento coerente com o Compose | Local e CI |
| `scripts/sync-versions.test.mjs` (`npm test`) | O `sync:check` detecta edição manual no bloco gerado do compose e o `sync` corrige | Local e CI |
| `bootstrap/tests/compose-env.tests.sh` e `.ps1` | O `compose-env` (e a seção do `doctor`): sem variáveis, `*_CONTEXT` dentro de `.worktrees` (aviso), liberação ativa, pasta inexistente, pasta existente, `COMPOSE_*` e `*_PORT` como informação e nenhuma variável fora da lista (senha) aparece | CI (Linux, Windows PowerShell 7 e 5.1) |
| Job `Compose de desenvolvimento (Linux)` | `docker compose run --rm --no-deps guarda-worktree` nos cenários padrão, recusa (`FRONTEND_CONTEXT` em `.worktrees`, com a mensagem) e liberação (`BOLETO_PERMITIR_WORKTREE=1`); `docker compose config` (padrão e profiles `docs` e `observability`, com o `up` padrão sem o `otel-lgtm`), `up -d --wait postgres valkey mailpit` (só a infraestrutura: a CI não tem acesso aos repositórios privados `boleto-backend`, `boleto-migrations` e `boleto-frontend`, e o build e a CI de cada um são do próprio repositório), sondas (`select 1`, `PONG`, `NOAUTH` sem senha, HTTP 200 no Mailpit, portas em `127.0.0.1`), `down` mantém os dados e `down -v` os apaga | CI |

O runner Windows da CI não roda containers Linux, por isso não há job de compose no Windows. A demonstração no Windows com Docker Desktop é feita à mão e registrada no [Task 5](../progresso/task-05-compose-dev.md).
