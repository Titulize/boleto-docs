---
sidebar_position: 2
title: Containers (C4 nível 2)
---

# Containers

```mermaid
flowchart LR
  user["Usuário"]

  subgraph plataforma["Plataforma de Boletos"]
    fe["boleto-frontend<br/>Angular + nginx"]
    be["boleto-backend<br/>Spring Boot, Java 25"]
    mg["boleto-migrations<br/>Flyway, execução única"]
    pg[("PostgreSQL<br/>dados, auditoria")]
    vk[("Valkey<br/>refresh token, blacklist, rate limit")]
  end

  mail["Mailpit (dev) / SES (AWS)"]
  otel["OpenTelemetry<br/>Grafana LGTM (dev) / CloudWatch (AWS)"]

  user --> fe
  fe -->|"/api (proxy nginx), JWT"| be
  be --> pg
  be --> vk
  be -->|SMTP| mail
  be -.->|traces, métricas, logs| otel
  mg -->|DDL com role de migração| pg
```

## Responsabilidades

| Container | Responsabilidade |
|---|---|
| `boleto-frontend` | Interface do usuário: SPA Angular servida por nginx (Amazon Linux 2023, usuário `10001`, porta 8080), com landing pública, login e painel. O cliente da API é gerado a partir do OpenAPI do backend e o nginx repassa `/api/` ao backend, na mesma origem ([Frontend](./frontend.md), [ADR 0076](../adr/0076-mesma-origem-por-proxy-nginx.md) e [ADR 0079](../adr/0079-imagem-e-nginx-do-frontend.md)) |
| `boleto-backend` | Regras de negócio, autenticação, auditoria e API REST. Hoje tem o esqueleto (Task 7) e a base multi-tenant e de auditoria (Task 8), sem endpoint de negócio: Spring Boot 4.1.3 sobre Amazon Corretto 25 headless, usuário `10001`, conecta no PostgreSQL como `boleto_app`, isola por tenant (`@TenantId` e RLS), audita com Envers, responde erros em Problem Details, escreve logs JSON e expõe `/actuator/health` e, no dev, o Swagger ([ADR 0032](../adr/0032-esqueleto-do-backend.md), [ADR 0037](../adr/0037-contexto-de-tenant-por-transacao.md)). No Task 9 passa a usar o Valkey (refresh, blacklist e limites) e a autenticar com JWT ([Autenticação](./autenticacao.md)). No Task 10 envia e-mail de convite e de recuperação de senha por SMTP ao Mailpit (de forma assíncrona) e cifra o CPF do usuário antes de gravar ([ADR 0053](../adr/0053-email-smtp-link-e-modelos.md) e [ADR 0054](../adr/0054-cpf-criptografado-e-blind-index.md)) |
| `boleto-migrations` | Todo o schema do banco (tabelas, auditoria do Envers, políticas RLS, roles). Imagem de execução única: Flyway (JAR) sobre Amazon Corretto headless, Amazon Linux 2023 ([ADR 0024](../adr/0024-flyway-jar-corretto.md)) |
| PostgreSQL | Dados transacionais e trilha de auditoria |
| Valkey | Refresh tokens, blacklist de logout e contadores de rate limit |
| Mailpit (só desenvolvimento) | Recebe por SMTP os e-mails enviados pelo backend (convite e recuperação de senha) e os mostra numa interface web em `http://localhost:8025`. O backend do Compose espera por ele |

## Ordem de execução

A migração é o primeiro passo do deploy ([ADR 0027](../adr/0027-migracao-primeiro-passo.md)): a imagem do `boleto-migrations` roda uma vez, valida os checksums, aplica as migrações pendentes e sai com código diferente de zero em qualquer erro. Só se ela terminar com 0, o backend é publicado, e só depois dele o frontend (no Compose, o serviço `frontend` espera o backend saudável). Na AWS (fora desta fase), a migração roda na VPC, por exemplo como tarefa do ECS Fargate, com a conexão em variáveis de ambiente. Em desenvolvimento, o serviço `flyway` do Compose faz o mesmo papel: roda no `docker compose up -d` padrão e, para só a migração, `docker compose run --build --rm flyway` ([Compose de desenvolvimento](../guias/compose-dev.md) e [Migrações do banco](../guias/migracoes.md)). O serviço `backend` do Compose (também sem profile) encadeia a mesma ordem: espera o PostgreSQL saudável e o `flyway` concluído com sucesso antes de subir ([ADR 0034](../adr/0034-servico-backend-no-compose.md) e [ADR 0035](../adr/0035-compose-sobe-a-aplicacao-inteira.md)). A publicação da imagem num registro, multi-arquitetura (x64 e Graviton), e o encadeamento no pipeline ficam para o Task 14.

## Papéis de banco de dados

O backend conecta com uma role sem permissão de DDL e sem `BYPASSRLS`. Só o `boleto-migrations` usa a role administrativa de migração, que cria as roles `boleto_owner` (dona dos objetos), `boleto_app` (a do backend, só DML) e `boleto_funcoes` (dona das funções de resolução de tenant), com RLS ativo e forçado nas tabelas de tenant ([ADR 0026](../adr/0026-roles-e-rls.md)). Assim uma falha na aplicação não consegue alterar o schema nem contornar o isolamento entre empresas.

## Ambientes

| Ambiente | PostgreSQL e Valkey | E-mail | Observabilidade |
|---|---|---|---|
| Desenvolvimento | Containers no Docker Compose (`docker-compose.yml` na raiz do `boleto-docs`, portas só em `127.0.0.1`, ver [Compose de desenvolvimento](../guias/compose-dev.md)); a migração, o backend e o frontend (`http://localhost:4200`, [ADR 0082](../adr/0082-servico-frontend-no-compose.md)) sobem no `docker compose up -d` padrão | Mailpit | Grafana LGTM (profile opcional `observability`, Grafana em `127.0.0.1:3001`; métricas, traces e logs por OTLP, só com `BOLETO_OTEL_ATIVO=true`; [ADR 0057](../adr/0057-instrumentacao-micrometer-tracing-e-otlp.md) e [ADR 0059](../adr/0059-profile-observability-otel-lgtm.md)) |
| AWS (futuro) | RDS ou Aurora Serverless e ElastiCache for Valkey | Amazon SES | CloudWatch e X-Ray |
