# Task 12: API do painel administrativo

- **Situação:** Em andamento (código e demo prontos nos worktrees; falta integrar os PRs e confirmar a CI)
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
- **`boleto-backend`** (branch `feat/task-12-api-painel`, seis commits):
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
| CI dos três repositórios | `gh run list` e `gh pr checks` | **a confirmar após a integração** |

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

Nenhuma falha de CI até aqui, porque os PRs ainda não foram abertos.

## Decisões e desvios do plano

- [ADR 0062](../adr/0062-versionamento-da-api.md) a [0070](../adr/0070-empresa-cliente.md) registram as decisões do plano e [ADR 0071](../adr/0071-a-base-e-o-produto.md) o contexto de produto.
- **Propriedade das chaves.** O plano previa `boleto.pii.configuracao`. O código usa `boleto.config.*`, porque o nome da variável de ambiente só liga a `boleto.config` ([ADR 0065](../adr/0065-cifragem-das-configuracoes.md)).
- **Perfil do primeiro acesso.** O plano punha a criação do perfil no módulo `auth`. Ela ficou em `usuarios` (`AdministradorDaEmpresaServico`), e o `auth` só troca o contexto ([ADR 0068](../adr/0068-provisionamento-de-empresa-gestora.md)).
- **Erros no OpenAPI.** O plano previa um `OpenApiCustomizer` com as respostas de erro padrão em toda operação. Não foi feito: o catálogo de [Erros da API](../arquitetura/erros-da-api.md) cobre os códigos ([ADR 0069](../adr/0069-openapi-do-painel.md)).
- **Pendências herdadas fechadas:** auditoria do catálogo `tela` (ADR 0039, agora `tela_aud`) e `store_data_at_delete` (a API nunca exclui `Usuario` nem `EmpresaGestora`, provado em `SemExclusaoFisicaIT` e na regra ArchUnit).

## Pendências

- Abrir e integrar os PRs do `boleto-migrations` (V4), do `boleto-backend` e do `boleto-docs`, nessa ordem, com todos os workflows verdes.
- Registrar aqui os workflows e os resultados da CI, e marcar o Task 12 como concluído.
- Uma empresa inativada por falha do primeiro acesso não ganha o administrador de volta ao ser reativada. Hoje é preciso corrigir os dados ([ADR 0068](../adr/0068-provisionamento-de-empresa-gestora.md)).
- Runbook de rotação das chaves das configurações e do CPF: Task 17.
- Cliente do frontend gerado do OpenAPI: Task 13.

## Histórico

| Data | Atualização |
|---|---|
| 2026-12-16 | V4, API do painel e demo prontas nos worktrees. Documentação do Task 12 escrita, ainda sem integração dos PRs |
