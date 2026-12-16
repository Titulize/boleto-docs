---
sidebar_position: 1
title: Versões centrais
---

# Versões centrais

O arquivo [`versions.toml`](https://github.com/Titulize/boleto-docs/blob/main/versions.toml) é a única fonte das versões usadas na plataforma.

## Regras

- Toda versão é exata. Não há faixas (`^`, `~`, `*`) nem `latest`.
- Toda imagem Docker tem tag e digest `sha256`.
- Todo download tem URL `https` e `sha256`.
- Cada mudança recebe uma tag `vX.Y.Z` no `boleto-docs`.

## Como os outros repositórios consomem

1. O repositório fixa uma tag do `boleto-docs` (nunca a `main`).
2. O script `sync-versions.mjs` gera os arquivos derivados a partir dessa tag.
3. A CI roda `check` e falha se houver divergência.

O formato do `versions.toml` é próprio porque o Gradle rejeita chaves desconhecidas em um catálogo de versões.

### O que cada repositório recebe

| Repositório (alvo) | Arquivos gerados |
|---|---|
| `boleto-backend` (`backend`) | `gradle/libs.versions.toml`, `gradle/wrapper/gradle-wrapper.properties` (com checksum da distribuição), `.node-version`, `mise.toml` (Java e Node, o Node para o commitlint), `.platform/versions.env` (imagens, inclusive `MAILPIT_IMAGE` desde a `v0.6.0`, para os testes de e-mail, e `GRADLE_WRAPPER_SHA256` desde a `v0.7.0`), bloco de `ARG` no `Dockerfile`. O `check` também confere o `gradle/wrapper/gradle-wrapper.jar` ([Gradle wrapper](#gradle-wrapper)). O catálogo ganha o appender do Logback para OTLP (`otel-logback-appender`, desde a `v0.7.0`) |
| `boleto-frontend` (`frontend`) | `.node-version`, `mise.toml` (Node), versões dos pacotes no `package.json` ([pacotes do frontend](#pacotes-do-frontend)), `.platform/versions.env` (inclusive `NGINX_PACKAGE` desde a `v0.8.0`), bloco de `ARG` no `Dockerfile` |
| `boleto-migrations` (`migrations`) | `.platform/versions.env`, `.platform/flyway-jars.lock` (JARs do Flyway com sha256), `.node-version`, `mise.toml` (Node, para o commitlint), bloco de `ARG` (imagens, Flyway e Squawk) no `Dockerfile`, bloco de imagens (`x-images`, só o PostgreSQL) no `compose.test.yml` |
| `boleto-docs` (`docs`) | `.platform/versions.env` (usado pelo [bootstrap](./ambiente-do-dev.md), com `GRADLE_WRAPPER_SHA256` e `OTEL_LGTM_IMAGE`), `mise.toml` (Node), bloco de `ARG` em `docker/docs.Dockerfile`, bloco de imagens (`x-images`, com o `otel-lgtm` do profile `observability` desde a `v0.7.0`) no `docker-compose.yml` do [Compose de desenvolvimento](./compose-dev.md), versões em `site/package.json` |

Nos Dockerfiles e no `docker-compose.yml`, o bloco entre `# >>> platform-versions` e `# <<< platform-versions` é gerado. Não edite à mão. O `npm run sync:check` falha se algum bloco divergir do `versions.toml`. Os arquivos que recebem blocos ficam listados no `.platform/lock.json` (`dockerfiles` e `composeFiles`).

### Arquivos da pasta `.platform/` (nos repositórios de aplicação)

| Arquivo | Função |
|---|---|
| `lock.json` | Alvo, tag fixada e sha256 do `versions.toml` daquela tag |
| `versions.toml` | Cópia do arquivo central na tag fixada |
| `sync-versions.mjs` e arquivos de apoio | O script, copiado da mesma tag. Não precisa de `npm install` |
| `versions.env` | Variáveis (imagens com digest, versões) para Compose e scripts |
| `flyway-jars.lock` | Só no alvo `migrations`. Uma linha por JAR do Flyway: sha256, URL do Maven Central e nome do arquivo. O estágio de download do Dockerfile confere cada sha256 |

### Comandos

Rode na raiz do repositório. O script usa só o Node.

```bash
# Configurar um repositório novo (uma vez)
node <boleto-docs>/scripts/sync-versions.mjs init --target backend --tag v0.2.0 --root .

# Regenerar os arquivos derivados
node .platform/sync-versions.mjs sync

# Verificar divergências (CI). Com --remote, confere também a tag no GitHub
node .platform/sync-versions.mjs check --remote

# Trocar para uma tag nova
node .platform/sync-versions.mjs update --tag v0.3.0
```

O `check` falha quando um arquivo gerado foi editado à mão, quando a cópia do `versions.toml` não confere com o sha256 do lock, ou (com `--remote`) quando a tag no GitHub mudou depois de fixada.

No `boleto-docs` os comandos são `npm run sync` e `npm run sync:check`.

### Gradle wrapper

Em `[tools.gradle]` ficam, além de `version` e da distribuição (`distribution_url` e `distribution_sha256`), o jar do Gradle wrapper:

| Campo | Para que serve |
|---|---|
| `wrapper_url` | O `gradle-wrapper.jar` da versão, em `services.gradle.org`. Acrescente `.sha256` para a soma publicada pelo Gradle |
| `wrapper_sha256` | O sha256 do jar. Vira `GRADLE_WRAPPER_SHA256` no `.platform/versions.env`, é gravado no editor pelo [bootstrap](./ambiente-do-dev.md#aviso-de-segurança-do-gradle-wrapper-no-editor) e confere o jar do `boleto-backend` |

O `npm run validate` exige os dois campos (URL `https` e 64 caracteres hexadecimais). A sincronização não troca o jar, porque ele é binário. No alvo `backend`, o `check` compara o sha256 de `gradle/wrapper/gradle-wrapper.jar` com `wrapper_sha256` e falha com a instrução para regenerar o jar. A CI do `boleto-docs` compara `wrapper_sha256` com `<wrapper_url>.sha256`, publicado pelo Gradle. A CI do `boleto-backend` continua com `gradle/actions/wrapper-validation` ([ADR 0061](../adr/0061-checksum-do-gradle-wrapper-no-editor.md)).

### Trocando a versão do Gradle

1. No `boleto-docs`, atualize em `[tools.gradle]` o `version`, a `distribution_url`, a `distribution_sha256`, a `wrapper_url` e o `wrapper_sha256`. As somas vêm de `<url>.sha256` e de [gradle.org/release-checksums](https://gradle.org/release-checksums/).
2. Rode `npm run validate`, `npm run sync` e `npm test`, abra o PR e crie a tag depois do merge.
3. No `boleto-backend`, rode `node .platform/sync-versions.mjs update --tag vX.Y.Z` e depois `./gradlew wrapper --gradle-version <versão>` para regenerar o `gradle-wrapper.jar`. O `node .platform/sync-versions.mjs check` só passa quando o jar novo tem o `wrapper_sha256` do `versions.toml`.
4. Nas máquinas dos devs, o próximo `bootstrap install` (ou `bootstrap editor-config`) acrescenta o hash novo ao editor. Os hashes antigos ficam.

### Flyway e Squawk

O Flyway entra como JAR sobre Amazon Corretto headless ([ADR 0024](../adr/0024-flyway-jar-corretto.md)), não pelo CLI oficial. No `versions.toml`, `[tools.flyway]` tem `version`, `main_class` e a tabela `[tools.flyway.jars]`, com `group`, `artifact`, `version` e `sha256` de cada JAR. As variáveis `FLYWAY_URL` e `FLYWAY_SHA256` deixaram de existir. O alvo `migrations` recebe `FLYWAY_VERSION` e `FLYWAY_MAIN_CLASS`. O Squawk (lint de SQL, [ADR 0028](../adr/0028-lint-sql-e-testes.md)) tem `[tools.squawk]` e as variáveis `SQUAWK_VERSION`, `SQUAWK_URL` e `SQUAWK_SHA256`.

O alvo `migrations` foi criado na tag `v0.4.0`, que o `boleto-migrations` fixa (`init --target migrations --tag v0.4.0`). Para atualizar o Flyway: resolva a lista de JARs de novo (`mvn dependency:copy-dependencies` num container descartável, com as exclusões que deixam só o PostgreSQL), confira cada sha256 contra o Maven Central, atualize a tabela e rode `npm run validate`, `npm run sync` e `npm test`. O Renovate não cobre essa tabela.

### Pacotes do frontend
`[frontend.packages]` fixa as versões exatas dos pacotes npm do `boleto-frontend`. A sincronização grava essas versões no `package.json` sem faixas. Os pacotes `@angular/*` seguem juntos (22.3.3), com exceção dos que têm ciclo próprio (`@angular/ssr` e `@angular/build`, 22.3.1, e `@angular/material` e `@angular/cdk`, 22.3.4; o CDK é peer exato do Material).
| Decisão | Motivo |
|---|---|
| TypeScript fica em 6.0.3, mesmo com o 7.x publicado | `@angular/build` e `@angular/compiler-cli` 22 exigem `>=6.0 <6.1` |
| `zone.js` saiu | A aplicação é zoneless ([ADR 0073](../adr/0073-estrutura-do-frontend.md)) |
| `@openapitools/openapi-generator-cli` saiu, entrou `ng-openapi-gen` | O primeiro exige Java. O segundo roda só com Node ([ADR 0075](../adr/0075-cliente-da-api.md)) |
| ESLint 10 com `typescript-eslint` 8.76.0 | Peer do `angular-eslint` 22.8.0 (ESLint 9 ou 10) e do `typescript-eslint` (`typescript <6.1`) |
| Node continua em 26.13.1 | Atende o Angular 22 (`^22.22.3 \|\| ^24.15.0 \|\| >=26`). Trocar de Node mexe nos quatro repositórios, sem ganho para o frontend |
| `@vitest/coverage-v8` 5.1.2 entra na `v0.9.0` | A cobertura do Vitest (limite de 80% de linhas, [ADR 0080](../adr/0080-testes-qualidade-e-ci-do-frontend.md)) precisa deste provedor. A versão é a mesma do `vitest` 5.1.2, que é o peer exato dele |

As versões foram conferidas com `npm view` em 2026-12-16 (v0.8.0 do `boleto-docs`) e, para o `@vitest/coverage-v8`, na `v0.9.0`.
### nginx do frontend
`[tools.nginx]` fixa o pacote `nginx` do Amazon Linux 2023 (`package = "nginx-1.30.6-1.amzn2023.0.1"`), usado na imagem do `boleto-frontend` ([ADR 0079](../adr/0079-imagem-e-nginx-do-frontend.md)). O repositório do AL2023 acompanha a versão da imagem, que já é fixada por digest, então a instalação é reproduzível. O alvo `frontend` recebe a variável `NGINX_PACKAGE`, que vira `ARG NGINX_PACKAGE` no `Dockerfile`. O Renovate não cobre esse pacote: ao trocar a imagem do AL2023, confira o nome do pacote com `dnf info nginx` na imagem nova.
O serviço `frontend` do Compose ([ADR 0082](../adr/0082-servico-frontend-no-compose.md)) não acrescenta versão ao `versions.toml`: usa a imagem do `boleto-frontend`, cujo `Dockerfile` já recebe o Node, o sha256 e o pacote nginx do bloco gerado (tag `v0.8.0`).

## Atualizando uma versão

1. Abra um PR no `boleto-docs` alterando o `versions.toml`. O Renovate também abre esses PRs toda segunda-feira.
2. Rode `npm run validate`, `npm run sync` e `npm test`. O `sync` atualiza os arquivos derivados do próprio `boleto-docs`.
3. Depois do merge, crie a tag (`vX.Y.Z`).
4. Nos outros repositórios, rode `node .platform/sync-versions.mjs update --tag vX.Y.Z` e commite o resultado.

Digests de imagens e checksums de downloads exigem revisão manual: confira a origem antes de aprovar.
