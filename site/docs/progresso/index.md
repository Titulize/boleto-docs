---
sidebar_position: 0
title: Progresso
---

# Progresso da Fase 1

Fundação da plataforma e painel administrativo. A base é o produto ([ADR 0071](../adr/0071-a-base-e-o-produto.md)): os Tasks 1 a 17 formam a base, e a tag `base/v1.0.0` sai no Task 17. Cada tarefa tem um registro com o que foi entregue, como foi verificado, falhas e pendências. Os registros seguem o [modelo](./modelo.md) e são atualizados a cada avanço, conforme o [padrão do projeto](../guias/padrao-do-projeto.md#atualização-da-documentação).

| Task | Título | Situação | Última atualização |
|---|---|---|---|
| [01](./task-01-versions-toml.md) | Repositório `boleto-docs` e `versions.toml` central | Concluída | 2026-11-20 |
| [02](./task-02-docusaurus.md) | Site de documentação viva (Docusaurus) | Concluída | 2026-11-20 |
| [03](./task-03-sincronizacao.md) | Sincronização de versões | Concluída | 2026-11-20 |
| [04](./task-04-bootstrap.md) | Scripts de bootstrap do ambiente do dev | Concluída | 2026-11-20 |
| [05](./task-05-compose-dev.md) | Compose de desenvolvimento (infraestrutura) | Concluída | 2026-11-22 |
| [06](./task-06-boleto-migrations.md) | Repositório `boleto-migrations` (Flyway) | Concluída | 2026-11-22 |
| [07](./task-07-esqueleto-backend.md) | Esqueleto do backend | Concluída | 2026-11-22 |
| [08](./task-08-base-multitenant-auditoria.md) | Base multi-tenant e auditoria | Concluída | 2026-11-22 |
| [M1](./melhoria-hook-commit-msg.md) | Hook `commit-msg` com commitlint (melhoria de processo) | Em andamento | 2026-11-22 |
| [09](./task-09-autenticacao-autorizacao.md) | Autenticação e autorização | Concluída | 2026-11-23 |
| [10](./task-10-convite-e-recuperacao-de-senha.md) | Convite de usuário e "esqueci minha senha" | Concluída | 2026-11-24 |
| [11](./task-11-observabilidade-e-erros.md) | Observabilidade local | Concluída | 2026-12-11 |
| [12](./task-12-api-do-painel-administrativo.md) | API do painel administrativo | Concluída | 2026-12-16 |
| [13](./task-13-esqueleto-frontend.md) | Esqueleto do frontend | Concluída | 2026-12-16 |
| [14](./task-14-telas-de-acesso.md) | Telas de acesso | Concluída | 2026-12-16 |
| 15 | Telas do painel | Não iniciada | |
| 15a | Captura de leads na página pública | Não iniciada (mapeada) | |
| 16 | CI/CD e cadeia de suprimentos | Não iniciada | |
| 17 | Documentação final, onboarding e tags da base | Não iniciada | |

**Nota (2026-11-22):** o `docker compose up -d` passou a subir a aplicação inteira (infraestrutura, migração e backend), sem profile ([ADR 0035](../adr/0035-compose-sobe-a-aplicacao-inteira.md)). As notas posteriores estão nos registros dos Tasks [5](./task-05-compose-dev.md), [6](./task-06-boleto-migrations.md) e [7](./task-07-esqueleto-backend.md).

**Nota (2026-11-24):** o Task 10 entregou o convite e o "esqueci minha senha" no backend, a V3 no `boleto-migrations` e os [ADR 0051](../adr/0051-tokens-de-convite-e-recuperacao-de-senha.md) a [0056](../adr/0056-v3-cpf-do-usuario.md). O registro está [concluído](./task-10-convite-e-recuperacao-de-senha.md).

**Nota (2026-12-11):** o Task 11 entregou a observabilidade local (profile `observability`), os erros herdados do Spring em português e o checksum do Gradle wrapper no editor, com os [ADR 0057](../adr/0057-instrumentacao-micrometer-tracing-e-otlp.md) a [0061](../adr/0061-checksum-do-gradle-wrapper-no-editor.md). O registro está [concluído](./task-11-observabilidade-e-erros.md).

**Nota (2026-12-16):** o Task 12 entregou a API do painel (usuários, perfis, permissões, telas, empresas, empresas clientes e configurações), a V4 e os [ADR 0062](../adr/0062-versionamento-da-api.md) a [0071](../adr/0071-a-base-e-o-produto.md). Os PRs do `boleto-migrations` e do `boleto-backend` foram integrados com a CI verde (uma falha de CI foi corrigida no PR do backend). O registro está [concluído](./task-12-api-do-painel-administrativo.md). Os Tasks 12 a 17 substituem os antigos 12 a 15.

**Nota (2026-12-16):** o Task 13 entregou o esqueleto do frontend (`boleto-frontend`), a tag `v0.8.0`, os [ADR 0072](../adr/0072-primeira-main-boleto-frontend.md) a [0082](../adr/0082-servico-frontend-no-compose.md) e o serviço `frontend` no Compose. O registro está [concluído](./task-13-esqueleto-frontend.md), com a cobertura de 80% da tag `v0.9.0`.

**Nota (2026-12-16):** o Task 14 entregou as telas de acesso no `boleto-frontend` (esqueci minha senha, definir e redefinir senha, login, guards por permissão, menu por perfil, refresh único e logout), a proteção do Compose contra `.worktrees` ([ADR 0083](../adr/0083-recusa-de-worktree-no-compose.md)) e os [ADR 0084](../adr/0084-token-de-link-no-fragmento-e-sem-login-automatico.md) a [0088](../adr/0088-demo-real-fora-da-ci.md). O registro está [concluído](./task-14-telas-de-acesso.md).

**Nota (2026-11-22):** o Task 8 entregou a base multi-tenant e a auditoria no backend, a V2 no `boleto-migrations` e os [ADR 0036](../adr/0036-schema-real-nos-testes-do-backend.md) a [0042](../adr/0042-v2-tenant-da-auditoria-da-empresa.md). As pendências dos Tasks 6 e 7 que dependiam dele foram fechadas nos registros respectivos.
