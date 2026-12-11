# Task 11: Observabilidade local

- **Situação:** Concluída
- **Início:** 2026-12-10
- **Última atualização:** 2026-12-11
- **Repositórios:** `boleto-docs`, `boleto-backend`

## Objetivo

Deixar o fluxo de login visível no Grafana local (métricas, traces e logs ligados pelo mesmo `traceId`), traduzir para português os erros que o Spring monta em inglês e resolver o aviso de segurança do `gradle-wrapper.jar` no editor.

## Entregue

- **ADRs 0057 a 0061** em `site/docs/adr/`: [0057](../adr/0057-instrumentacao-micrometer-tracing-e-otlp.md) (Micrometer Tracing e OTLP), [0058](../adr/0058-metricas-proprias-rotulos-e-dashboard.md) (métricas próprias, rótulos e dashboard), [0059](../adr/0059-profile-observability-otel-lgtm.md) (profile `observability`), [0060](../adr/0060-erros-do-spring-em-portugues.md) (erros do Spring em português) e [0061](../adr/0061-checksum-do-gradle-wrapper-no-editor.md) (checksum do wrapper no editor).
- **Profile `observability`** no `docker-compose.yml`: serviço `otel-lgtm` (Grafana, Loki, Tempo e Prometheus), Grafana em `127.0.0.1:3001`, volume `lgtm_data`, portas OTLP sem publicação. Sem o profile, o `docker compose up -d` não muda.
- **Dashboard "Boleto: backend"** provisionado como código em `observabilidade/dashboards/boleto-backend.json` (uid `boleto-backend`, datasources `prometheus`, `loki` e `tempo`), com teste de regressão em `scripts/dashboard.test.mjs`.
- **Backend** (`boleto-backend`): `traceId` lido do span do Micrometer Tracing, igual no log JSON, no `X-Trace-Id` e no Problem Details (inclusive 401 e 403); quatro métricas próprias com rótulos de enums fechados (`boleto.login`, `boleto.conta.bloqueios`, `boleto.limite.excedido`, `boleto.email.envio`); exportação OTLP de métricas, traces e logs só com `BOLETO_OTEL_ATIVO=true`; `traceparent` recebido de fora é ignorado.
- **Erros em português** (ADR 0060): o `ManipuladorDeErros` traduz `title` e `detail` dos erros herdados do Spring, sem mudar status, `codigo`, `type` nem `traceId`. Detalhes em [Erros da API](../arquitetura/erros-da-api.md).
- **Checksum do wrapper** (ADR 0061): `wrapper_url` e `wrapper_sha256` em `[tools.gradle]` do `versions.toml`, conferência do jar na sincronização e na CI, e `scripts/editor-settings.mjs`, que grava o sha256 no `settings.json` do editor pelo `bootstrap install` (ou `bootstrap editor-config`). Plataforma publicada na tag `v0.7.0`.

## Pull requests

| Repositório | PR | Squash na `main` |
|---|---|---|
| `boleto-docs` | [#21](https://github.com/Titulize/boleto-docs/pull/21) | `c18c8e7` (tag `v0.7.0`) |
| `boleto-backend` | [#10](https://github.com/Titulize/boleto-backend/pull/10) | `9dd8234de405eab499e7d89257e11e55632dece1` |

Este registro, o índice, o catálogo de erros e o `tasks.md` foram fechados em um PR seguinte do `boleto-docs` (ver [Histórico](#histórico)).

## Verificação

| O quê | Como | Resultado |
|---|---|---|
| Testes do backend | `gradlew spotlessApply spotlessCheck check` no último commit do PR #10 | 232 testes, 0 falhas, 0 ignorados; Jacoco 92,70% das instruções |
| Contagem de testes | Task 10 fechou com 207 testes | 232 no Task 11 (25 a mais, nas classes novas `ErrosDoSpringEmPortuguesTest`, `MetricasDeAutenticacaoTest`, `MetricasDeEmailTest` e `TraceIdNosLogsETracesTest` e em testes ajustados) |
| Imagem do backend | `docker build .` no primeiro commit do PR | ok |
| Versões | `node .platform/sync-versions.mjs check --remote` no backend | em dia |
| CI do `boleto-docs`, PR #21 | run `48456631082` (CI) e `48456630938` (Documentação), commit `969bb84` | `completed` / `success` nos dois |
| CI do `boleto-docs`, `main` após o squash | run `48462875592` (CI) e `48462875602` (Documentação, publica no GitHub Pages), commit `c18c8e7` | `completed` / `success` nos dois |
| CI do `boleto-backend`, PR #10 | run `48711597876` (CI) | `completed` / `success` |
| CI do `boleto-backend`, `main` após o squash | run `48712513290` (CI), commit `9dd8234` | `completed` / `success` |
| Demonstração | projeto Compose isolado `boleto-t11`, resumo abaixo | passou, com as ressalvas da seção de falhas |

### Demonstração

A demo completa está em `.agents/tasks/task-11/demo.md` (fora dos repositórios, no workspace). Ela rodou em 2026-12-11 no projeto `boleto-t11`, com portas próprias, sem tocar no `boleto-dev`:

- **Sem o profile:** `up -d --build --wait` terminou com código 0, com 5 serviços e nenhum `otel-lgtm`. `/actuator/health` respondeu 200 `UP`. Nenhum erro de exportador nos logs.
- **Com o profile:** `up -d --build --wait` terminou com código 0 em 243 s. O `otel-lgtm` ficou `healthy`, o Grafana 13.3.1 respondeu 200 e o backend continuou `UP`.
- **Login:** `POST /auth/login` correto deu 200 e `X-Trace-Id` `085f61472955cb228b7ec73603e2d938`. O Tempo devolveu o trace com 10 spans. O Prometheus mostrou `boleto_login_total` com `sucesso=2` e `credenciais_invalidas=2`. O Loki mostrou a linha do login recusado com o e-mail mascarado (`a***@boleto.test`) pelo mesmo `traceId`.
- **E-mail:** com o Mailpit parado, `esqueci-senha` respondeu 202 e o Prometheus registrou `boleto_email_envio_total{tipo="recuperacao",resultado="falha"} = 1`.
- **Erros em português:** JSON malformado, corpo vazio, `{}`, `text/plain`, 405 e 404 responderam com o `detail` do ADR 0060. Nenhum `detail` tem as palavras `Failed`, `not supported`, `Bad Request`, `Not Found`, `Method` ou `Required`.
- **Checksum do wrapper:** o `editor-settings.mjs` criou o `settings.json`, preservou comentários e chaves de um arquivo existente, foi idempotente e saiu com 3, sem escrever, para um arquivo que não é JSON.
- **Limpeza:** `down -v` e `docker rmi` das duas imagens `t11`. O estado do Docker ficou igual ao de antes (0 diferenças no `Compare-Object`). Ficaram a imagem `grafana/otel-lgtm` e o cache de build.

## Falhas e correções

- **Execução anterior interrompida por limite de uso.** O run `wf_f0295e1335bb25f1` parou no passo `docs-review` com "Usage limit reached". Não era falha de código. O trabalho foi retomado em outro run, e o `docs-review` foi refeito.
- **Revisão do `boleto-docs` (`docs-review`) pediu mudanças:** o painel de logs do dashboard dizia que o `traceId` abre o trace no Tempo, mas o JSON não tinha painel nem datasource `tempo`, e o teste não exigia. Corrigido antes do squash: o dashboard na `main` tem o painel "Trace no Tempo (por traceId)".
- **Falhas do backend corrigidas pelo coder antes do PR:** chave `boleto` duplicada no `application.yml`; filtro de `traceId` na ordem 1 rodava depois do Spring Security, e o 401 saía sem `X-Trace-Id` (agora `HIGHEST_PRECEDENCE + 2`); `logback` com `base.xml` perdia o JSON; `numLogsCapturedBeforeOtelInstall=0` é recusado pelo appender (usado 1); `@AutoConfigureObservability` não existe no Boot 4.1.3; a métrica `usuario_inativo` nunca era contada. O `versions.env` da plataforma v0.7.0 estava sem `GRADLE_WRAPPER_SHA256` e foi regenerado.
- **Falhas e divergências da demo (nenhuma na CI):** o tempo da subida sem profile (cerca de 4 min 16 s) vem dos horários do log, porque um comando multilinha saiu truncado e o `up` foi chamado duas vezes; o e-mail do admin do pedido (`admin@boleto.dev`) não existe, o do projeto é `admin@boleto.test`; `/actuator/metrics/boleto.email.envio` não funciona porque o backend expõe só `health` e `info` (a métrica foi lida no Prometheus); o proxy do Grafana por id (`proxy/1`) devolve "Not found" no Grafana 13.3.1, e o caminho por uid (`proxy/uid/prometheus`) funciona; erro de sintaxe de PowerShell em um script da demo, corrigido na hora.
- **Achados da revisão do backend (aprovado, sem bloqueio):** o 404 do Actuator e o `/error` do Tomcat não têm teste nem registro de "sem desvio"; a métrica `boleto.conta.bloqueios` usa `>=` e, numa corrida entre requisições simultâneas, pode contar duas vezes; a métrica de e-mail fica em `EnvioDeEmailDeSenha`, não em `ConviteServico`, e cobre convite e recuperação; não há teste estrutural contra rótulo livre (a garantia vem de enums e contadores pré-registrados).

## Decisões e desvios do plano

- Os ADRs 0057 a 0061 registram as decisões. Nenhum ADR anterior foi substituído. O [ADR 0014](../adr/0014-observabilidade.md) e o [ADR 0033](../adr/0033-wrapper-qualidade-e-ci-do-backend.md) ganharam notas de consequência.
- O `TraceIdFilter` roda em `HIGHEST_PRECEDENCE + 2`, antes do Spring Security, para que 401 e 403 também levem `X-Trace-Id`.
- A métrica de e-mail ficou em `EnvioDeEmailDeSenha`, o único chamador de `EnviadorDeEmail.enviar`.
- A pendência de "detail em inglês no 400 de JSON malformado" do [Task 10](./task-10-convite-e-recuperacao-de-senha.md) foi corrigida aqui, e a métrica de falha de envio de e-mail também.

## Pendências

- Não verificado: conteúdo dos e-mails no Mailpit (só o contador), painéis do dashboard renderizados no navegador (só provisionamento e consultas às APIs), 404 do Actuator e `/error` do Tomcat por teste automatizado.
- Log do ERROR de falha de e-mail (thread assíncrona) chega ao Loki sem `trace_id`, então não liga ao trace da requisição `esqueci-senha`. A correlação log e trace foi comprovada só com login recusado. Avaliar quando o log assíncrono ganhar contexto.
- O login com sucesso não gera linha de log, então o `traceId` dele só existe no Tempo e no `X-Trace-Id`.
- Expor `/actuator/metrics` (hoje só `health` e `info`) é decisão em aberto, fora do escopo do Task 11.
- Trocar `>=` por `==` em `boleto.conta.bloqueios`, se a precisão importar.
- A imagem `grafana/otel-lgtm` fica no Docker local depois da demo.

## Histórico

| Data | Atualização |
|---|---|
| 2026-12-10 | PR #21 do `boleto-docs` (plataforma `v0.7.0`, profile `observability`, dashboard, checksum do wrapper, ADRs 0057 a 0061), squash `c18c8e7` |
| 2026-12-11 | PR #10 do `boleto-backend` (traceId do OpenTelemetry, métricas, erros em português), squash `9dd8234` |
| 2026-12-11 | Demonstração em contêineres reais e fechamento do Task 11 |
