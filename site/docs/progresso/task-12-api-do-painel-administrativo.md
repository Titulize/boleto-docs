# Task 12: API do painel administrativo

- **Situação:** Concluída (PRs do `boleto-migrations` e do `boleto-backend` integrados, CI verde nos dois; o PR do `boleto-docs` fecha o registro)
- **Início:** 2026-12 (o dia não foi registrado)
- **Última atualização:** 2026-12-16
- **Repositórios:** `boleto-docs`, `boleto-backend`, `boleto-migrations`

## Contexto de produto: a base é o produto

Em 2026-12 o dono do produto decidiu que o projeto é uma base reutilizável: serve para vender projetos avulsos e para ser o monólito de um projeto maior de boletos no futuro ([ADR 0071](../adr/0071-a-base-e-o-produto.md)).

- Os Tasks 1 a 17 formam a base: painel administrativo completo com login, usuários, perfis, permissões por tela e ação, empresas, configurações, auditoria e observabilidade.
- Carteira bancária, remessa, retorno e boleto ficam fora da base, num segundo projeto.
- O snapshot é a tag `base/v1.0.0` nos quatro repositórios, criada no Task 17.
- Os Tasks 12 a 17 substituem os antigos 12 a 15: API do painel (12), esqueleto do frontend (13), telas de acesso (14), telas do painel (15), CI/CD e cadeia de suprimentos (16), documentação final e tags da base (17).

## Objetivo

Entregar a API REST do painel administrativo no `boleto-backend`, com a V4 no `boleto-migrations`: usuários, perfis, permissões por tela e ação, catálogo de telas, empresa gestora, empresas clientes e configurações com valor sensível cifrado. Os frontends vêm nos Tasks 13 a 15.

## Entregue

- **`boleto-migrations`:** `sql/V4__painel_administrativo.sql` e o teste `tests/sql/08f_painel_v4.sql` ([ADR 0064](../adr/0064-v4-painel-administrativo.md)).
- **`boleto-backend`** (PR #11, branch `feat/task-12-api-painel`):
  - `shared.paginacao` e os códigos de erro de proteção ([ADR 0063](../adr/0063-paginacao-filtros-e-ordenacao.md), [ADR 0066](../adr/0066-regras-de-protecao.md)).
  - Usuários, perfis e matriz de permissões em `usuarios`.
  - Catálogo de telas e `/menu`, empresa gestora, `/plataforma/empresas` com provisionamento e empresas clientes ([ADR 0067](../adr/0067-catalogo-de-telas-e-auditoria.md), [ADR 0068](../adr/0068-provisionamento-de-empresa-gestora.md), [ADR 0070](../adr/0070-empresa-cliente.md)).
  - Módulo `configuracoes` com valor sensível cifrado e mascarado ([ADR 0065](../adr/0065-cifragem-das-configuracoes.md)).
  - OpenAPI com tags, `operationId` estáveis e a permissão na descrição ([ADR 0069](../adr/0069-openapi-do-painel.md)).
  - Correção de mensagens de validação em inglês e do texto da auto-ação, achadas na demo.
- **`boleto-docs`:**
  - ADRs [0062](../adr/0062-versionamento-da-api.md) a [0071](../adr/0071-a-base-e-o-produto.md).
  - Guia [API do painel administrativo](../guias/api-do-painel.md).
  - Atualização de [Modelo de dados](../arquitetura/modelo-de-dados.md), [Módulos do backend](../arquitetura/modulos-backend.md), [Erros da API](../arquitetura/erros-da-api.md), [Migrações](../guias/migracoes.md) e [Chaves de CPF e de configurações](../guias/chaves-de-cpf.md).
  - `docker-compose.yml`, `.env.example` e `scripts/compose.test.mjs` com `BOLETO_CONFIG_CHAVES_1` e `BOLETO_CONFIG_VERSAO_ATUAL` (constante pública de dev). Sem isso o backend novo não sobe no Compose.
- Sem mudança no `versions.toml`: Spring Data, Validation, Envers, springdoc, Jacoco e Flyway já estavam. Por isso não há tag nova do `boleto-docs` antes do PR do backend.

## Verificação

| O quê | Como | Resultado |
|---|---|---|
| Lint e suíte do `boleto-migrations` | `docker build --target lint .` e `docker compose -p boleto-migrations-test -f compose.test.yml run --build --rm tests` | passou: Squawk com 0 problemas e suítes 01 a 08f |
| Negativos, ShellCheck e versões do `boleto-migrations` | `bash tests/negativos.sh`, ShellCheck dos `.sh`, `node .platform/sync-versions.mjs check --remote` | passou (a primeira execução do `negativos.sh` falhou, ver abaixo) |
| Testes do backend | `./gradlew spotlessCheck check jacocoTestReport` com `MIGRATIONS_CONTEXT` na V4 | passou: 367 testes, 0 falhas, Jacoco de linhas 95,5% (mínimo 80%) |
| Demo real no Compose `task12-demo` | portas próprias, imagens `boleto-backend:dev` e `boleto-migrations:dev`, banco limpo | 63 chamadas HTTP, todas com o status esperado (registro em `.agents/tasks/task-12/demo.md`) |
| Isolamento por tenant | demo e `ConfiguracoesIT`, `AdminUsuariosIT` e semelhantes | a empresa B recebe 404 nos dados da empresa A |
| Valor sensível | demo e testes | `********` em toda resposta, cifrado no banco, `valor_texto` nulo, 0 ocorrências no `pg_dump` de dados e no log |
| `boleto-docs`: commitlint, `validate`, `sync:check`, `npm test` e build do site | ver a mensagem do commit | resultado na mensagem do commit |
| CI dos repositórios | `gh run list`, `gh pr checks` e `gh run view` | passou nos PRs e na `main` do `boleto-migrations` e do `boleto-backend`, depois de uma falha corrigida (ver abaixo). A CI do `boleto-docs` está no PR deste registro |

Não foi verificado: navegador (a demo chamou os mesmos endpoints por HTTP, sem Swagger no navegador), reativação de empresa depois de falha do primeiro acesso, rotação de chave com dados reais e carga.

## Falhas e correções

| Onde | Falha | Correção |
|---|---|---|
| `boleto-migrations` | A primeira execução do `negativos.sh` falhou: o nome `postgres` não resolveu numa rede recém-criada | A segunda execução passou, sem mudança de código |
| Backend, parte 1 | 2 falhas nos testes novos: nome da tela no texto esperado e `boolean` ausente no corpo dando 400 genérico | Testes e DTO corrigidos |
| Backend, parte 2 | 5 falhas: `SemExclusaoFisicaIT` com bean `RequestMappingHandlerMapping` ambíguo e `PlataformaEmpresasFalhaIT` com stub no proxy transacional | `@Qualifier` e `AopTestUtils.getUltimateTargetObject` |
| Backend, parte 3 | `findByChave` derivado quebrava a subida do contexto, `boolean sensivel` ausente dava 400 no Jackson 3 e o `ModulosTest` não conhecia o módulo novo | JPQL no serviço, `Boolean` no DTO e módulo incluído no teste |
| Demo | Mensagens de validação em inglês e "de o seu próprio usuário" | `spring.web.locale: pt-BR` com `locale-resolver: fixed` e texto da auto-ação (commit `d7d7c5a`) |
| Demo | O backend não sobe sem `BOLETO_CONFIG_CHAVES_1` e o Compose não a definia | Variáveis acrescentadas ao `docker-compose.yml`, `.env.example` e `compose.test.mjs` |
| Demo | A tag `boleto-backend:dev` foi sobrescrita pela imagem da `main` e `POST /plataforma/empresas` deu 404 | Imagem reconstruída do worktree. Os contêineres e volumes do `boleto-dev` não foram tocados |
| Demo | Depois de a Docker Desktop cair, a imagem nova saía sem `Start-Class` por camadas de 0 byte | Contêiner e imagens corrompidas removidos e imagem reconstruída |

Falha de CI, corrigida na mesma branch antes de integrar:

| Onde | Falha | Correção |
|---|---|---|
| CI do PR #11 do `boleto-backend` | O job "Build, testes, Spotless, Jacoco e imagem" falhou (run 49819391971, commit `26930a6`): `BoletoApplicationTests > contextoSobe()` e os testes de `DocumentacaoApiTest` com `SchemaManagementException`. A action `imagem-migracoes` do `ci.yml` estava fixada em `ba99f16` (V3) e o `ddl-auto=validate` não achou `empresa_cliente`, `configuracao` e `tela_aud` | Fixação trocada para `16747a1` (`main` do `boleto-migrations` com a V4), commit `3d0f89b`. O README da CI explica quando atualizar o SHA. Os testes locais já rodavam contra a V4, por isso a falha só apareceu na CI |

A ordem de integração foi: `boleto-migrations` (V4), `boleto-backend` com a fixação da V4 e `boleto-docs`.

## Integração e CI

| Repositório | PR | Commit na `main` | Workflows |
|---|---|---|---|
| `boleto-migrations` | [#8](https://github.com/Titulize/boleto-migrations/pull/8) `feat(sql): v4 do painel com empresa cliente, configuracao e tela_aud` | `16747a1` | CI no PR (run 49663719085, commit `1c1ee82`): "Conventional Commits" passou em 14 s e "Lint, imagem e testes de isolamento (PostgreSQL real)" passou em 3 min 45 s. CI na `main` (run 49664512167): sucesso |
| `boleto-backend` | [#11](https://github.com/Titulize/boleto-backend/pull/11) `feat(painel): api do painel administrativo com usuarios, perfis, empresas e configuracoes` | `9d6cf4d` | CI no PR, 1ª tentativa (run 49819391971, `26930a6`): "Conventional Commits" passou e "Build, testes, Spotless, Jacoco e imagem" **falhou**. CI no PR, 2ª tentativa (run 49820150993, `3d0f89b`): os dois jobs passaram, o build em 6 min 40 s. CI na `main` (run 49821739097): sucesso |
| `boleto-docs` | PR deste registro | ver o PR | Resultado no PR. Não há tag nova |

O `boleto-migrations` e o `boleto-backend` só têm o workflow CI.

## Decisões e desvios do plano

- [ADR 0062](../adr/0062-versionamento-da-api.md) a [0070](../adr/0070-empresa-cliente.md) registram as decisões do plano e [ADR 0071](../adr/0071-a-base-e-o-produto.md) o contexto de produto.
- **Propriedade das chaves.** O plano previa `boleto.pii.configuracao`. O código usa `boleto.config.*`, porque o nome da variável de ambiente só liga a `boleto.config` ([ADR 0065](../adr/0065-cifragem-das-configuracoes.md)).
- **Perfil do primeiro acesso.** O plano punha a criação do perfil no módulo `auth`. Ela ficou em `usuarios` (`AdministradorDaEmpresaServico`), e o `auth` só troca o contexto ([ADR 0068](../adr/0068-provisionamento-de-empresa-gestora.md)).
- **Erros no OpenAPI.** O plano previa um `OpenApiCustomizer` com as respostas de erro padrão em toda operação. Não foi feito: o catálogo de [Erros da API](../arquitetura/erros-da-api.md) cobre os códigos ([ADR 0069](../adr/0069-openapi-do-painel.md)).
- **Pendências herdadas fechadas:** auditoria do catálogo `tela` (ADR 0039, agora `tela_aud`) e `store_data_at_delete` (a API nunca exclui `Usuario` nem `EmpresaGestora`, provado em `SemExclusaoFisicaIT` e na regra ArchUnit).

## Pendências

- Uma empresa inativada por falha do primeiro acesso não ganha o administrador de volta ao ser reativada. Hoje é preciso corrigir os dados ([ADR 0068](../adr/0068-provisionamento-de-empresa-gestora.md)).
- Runbook de rotação das chaves das configurações e do CPF: Task 17.
- Cliente do frontend gerado do OpenAPI: Task 13.

## Histórico

| Data | Atualização |
|---|---|
| 2026-12-16 | V4, API do painel e demo prontas nos worktrees. Documentação do Task 12 escrita, ainda sem integração dos PRs |
| 2026-12-16 | PRs do `boleto-migrations` (#8) e do `boleto-backend` (#11) integrados, CI verde. Task 12 concluído |
