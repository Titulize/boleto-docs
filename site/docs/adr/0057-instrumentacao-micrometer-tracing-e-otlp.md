---
title: 'ADR 0057: Instrumentação com Micrometer Tracing e OTLP'
---

# ADR 0057: Instrumentação com Micrometer Tracing e OTLP

- **Status:** Aceito
- **Data:** 2026-11-24

## Contexto

O [ADR 0014](./0014-observabilidade.md) decidiu por Actuator, Micrometer e OpenTelemetry, com `traceId` nos logs, mas não escolheu como instrumentar. O Task 11 precisa de métricas, traces e logs no Grafana em desenvolvimento, com o mesmo `traceId` nos logs e nos traces. O [ADR 0041](./0041-logs-json-com-traceid.md) já grava `traceId` no log JSON e o [ADR 0040](./0040-problem-details-e-catalogo-de-erros.md) o devolve no Problem Details e no cabeçalho `X-Trace-Id`, mas hoje o `TraceIdFilter` gera o id sozinho.

## Decisão

- **Micrometer Tracing com a ponte OpenTelemetry e exportação OTLP.** O backend usa o `spring-boot-starter-opentelemetry`, gerenciado pelo BOM do Spring Boot 4.1.3. A dependência não tem versão no [`versions.toml`](../guias/versoes.md).
- **Sem agente Java.** O agente do OpenTelemetry mudaria o `ENTRYPOINT` da imagem Amazon Linux ([ADR 0010](./0010-imagens-amazon-linux.md)), traria uma segunda API de métricas e não conversa com o `MeterRegistry` das métricas próprias ([ADR 0058](./0058-metricas-proprias-rotulos-e-dashboard.md)).
- **Um `traceId` só.** O `TraceIdFilter` deixa de gerar id. Passa a ler o `traceId` do span corrente, gravá-lo na chave `traceId` do MDC e devolvê-lo no `X-Trace-Id`. O filtro roda depois do filtro de observação do Spring Boot, que cria o span. O `traceId` do log JSON, o do Problem Details, o do `X-Trace-Id` e o do Tempo são o mesmo valor.
- **Cabeçalho `traceparent` de fora não vale.** O filtro nunca aceitou id vindo do cliente (evita forjar id e injetar texto em log), e isso continua. A propagação não consome o `traceparent` de entrada. Um teste confere que uma requisição com `traceparent` forjado gera outro `traceId`.
- **Interruptor `boleto.observabilidade.ativa`** (variável `BOLETO_OTEL_ATIVO`, padrão `false`). Com `false`, as exportações de métricas, traces e logs ficam desligadas, nenhuma conexão ao `otel-lgtm` é aberta e nenhum aviso de exportador aparece. O span e o `traceId` no MDC continuam funcionando, porque não dependem de exportar. Com `true`, o endpoint é `http://otel-lgtm:4318`, só na rede interna do Compose ([ADR 0059](./0059-profile-observability-otel-lgtm.md)).
- **Dependências novas no `versions.toml`:** só o appender do Logback para OTLP ([ADR 0059](./0059-profile-observability-otel-lgtm.md)). Dependência nova exige tag nova do `boleto-docs`, publicada antes do PR do backend.

## Consequências

- O `traceId` de uma requisição abre o trace no Tempo e as linhas de log no Loki.
- Rodar o backend sem o profile (o padrão) não muda comportamento nem registra erro.
- O `TraceIdFilter` passa a depender do `Tracer`, e a ordem dele no encadeamento importa. Um teste com exportador de spans em memória confere os três lugares do `traceId` (span, log e Problem Details).
- Atributos de span também seguem o [ADR 0015](./0015-lgpd.md): nada de e-mail, CPF, token ou senha.

## Alternativas consideradas

| Alternativa | Por que não |
|---|---|
| Agente Java do OpenTelemetry | Muda o `ENTRYPOINT` da imagem, não usa o `MeterRegistry` e exige alinhar o `traceId` do log por fora |
| SDK do OpenTelemetry usado direto no código | Duplica o que o Spring Boot já configura e espalha a API do OTel pelo código |
| Manter o `traceId` gerado pelo filtro | O Tempo e o Loki mostrariam ids diferentes dos do log e do Problem Details |
| Aceitar o `traceparent` do cliente | Deixa o cliente escolher o id que entra em log e em trace |
