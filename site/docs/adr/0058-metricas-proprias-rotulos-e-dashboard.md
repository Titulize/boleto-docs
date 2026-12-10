---
title: 'ADR 0058: Métricas próprias, rótulos e dashboard'
---

# ADR 0058: Métricas próprias, rótulos e dashboard

- **Status:** Aceito
- **Data:** 2026-11-24

## Contexto

O Task 11 quer ver latência, erros e logins em um dashboard, e o Task 10 deixou uma pendência: uma métrica de falha no envio de e-mail. Métricas têm um risco que o log já tinha: rótulo com valor livre (e-mail, CPF, IP, id) cria uma série por valor, estoura a cardinalidade e vaza dado pessoal ([ADR 0015](./0015-lgpd.md)).

## Decisão

### Métricas próprias

O backend registra quatro contadores no `MeterRegistry`, em classes `MetricasDeAutenticacao` (pacote `auth`) e `MetricasDeEmail` (pacote `shared.email`). Todo rótulo é um enum fechado.

| Métrica (Micrometer) | Série no Prometheus | Rótulos permitidos | Onde incrementa |
|---|---|---|---|
| `boleto.login` | `boleto_login_total` | `resultado`: `sucesso`, `credenciais_invalidas`, `conta_bloqueada`, `limite_excedido`, `usuario_inativo` | `LoginServico` |
| `boleto.conta.bloqueios` | `boleto_conta_bloqueios_total` | nenhum | `ContadorDeFalhas.registrarFalha`, quando o contador atinge o limite de bloqueio |
| `boleto.limite.excedido` | `boleto_limite_excedido_total` | `tipo`: `ip`, `email`, `esqueci_senha` | `FiltroLimiteIp`, `LoginServico`, `RecuperacaoDeSenhaServico` |
| `boleto.email.envio` | `boleto_email_envio_total` | `tipo`: `convite`, `recuperacao`. `resultado`: `sucesso`, `falha` | Quem chama `EnviadorDeEmail.enviar`. A falha é a `FalhaNoEnvioDeEmailException` |

A métrica de falha de e-mail pedida no Task 10 é `boleto.email.envio{resultado="falha"}`.

### Proibido como rótulo ou atributo de span

E-mail, CPF, token, senha, IP, `usuarioId`, `empresaId` e URL com identificador. Um teste do backend confere que os valores dos rótulos vêm dos enums, sem `String` livre na API das classes de métrica, e que nenhum rótulo nem atributo de span contém os dados usados na requisição.

### Métricas HTTP

As métricas padrão `http.server.requests` ficam com o rótulo `uri` pelo padrão da rota (baixa cardinalidade), com histograma de percentis ligado (`management.metrics.distribution.percentiles-histogram.http.server.requests=true`) para o p95 e o p99. O backend configura a unidade de tempo do exportador OTLP em segundos (`management.otlp.metrics.export.base-time-unit=seconds`), o que gera as séries `http_server_requests_seconds_bucket` e `http_server_requests_seconds_count`. O dashboard usa esses nomes.

### Dashboard como código

- Arquivos no `boleto-docs`: `observabilidade/dashboards/boleto-backend.json` (uid `boleto-backend`, título "Boleto: backend") e `observabilidade/provisionamento/dashboards.yaml` (provider de arquivos do Grafana, sem edição pela interface).
- O Compose monta os dois somente leitura no `otel-lgtm` ([ADR 0059](./0059-profile-observability-otel-lgtm.md)). O provider entra na pasta de provisionamento do Grafana da imagem (`/otel-lgtm/grafana/conf/provisioning/dashboards/`), o que foi conferido na imagem 0.41.1.
- Painéis: requisições por segundo, erros 5xx (%), logins com sucesso e falhas de e-mail no período; latência p50, p95 e p99; requisições por resultado; p95 por rota; taxa de erro 4xx e 5xx; logins por `resultado`; bloqueios de conta; limites excedidos por `tipo`; falhas de envio de e-mail por `tipo` (o painel pedido no Task 10); envios de e-mail por resultado; e logs do Loki filtrados por `traceId` (variável do dashboard).
- Um teste do `boleto-docs` (`scripts/dashboard.test.mjs`) confere que o JSON é válido, tem `uid` fixo, referencia só os datasources `prometheus`, `loki` e `tempo`, tem os painéis pedidos e a métrica de falha de e-mail, e não usa rótulo proibido.
- Os nomes das séries no Prometheus (sufixos `_total` e `_seconds`, ponto trocado por sublinhado) dependem da conversão OTLP do Prometheus. A demonstração do Task 11 confere cada consulta contra séries reais, e qualquer correção vai no JSON.

## Consequências

- Todo contador novo exige enum para cada rótulo. Valor livre não passa na revisão nem no teste.
- Trocar o nome de uma métrica quebra o painel. O JSON do dashboard e o ADR mudam juntos.
- O dashboard não faz parte do `versions.toml` nem dos arquivos sincronizados, então corrigir uma consulta não exige tag nova.

## Alternativas consideradas

| Alternativa | Por que não |
|---|---|
| Rótulo com e-mail ou IP para depurar bloqueios | Cardinalidade sem limite e dado pessoal fora de controle. O log mascarado ([ADR 0055](./0055-mascara-de-dados-pessoais-nos-logs.md)) com `traceId` resolve a depuração |
| Dashboard criado à mão no Grafana | Some com o `down -v` e não passa por revisão |
| Dashboards prontos de terceiros | Não conhecem as métricas do projeto |
| Duração em milissegundos | Foge da unidade padrão do Prometheus e do OpenTelemetry (segundos) |
