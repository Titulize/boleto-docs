---
title: 'ADR 0059: Profile observability com otel-lgtm'
---

# ADR 0059: Profile observability com otel-lgtm

- **Status:** Aceito
- **Data:** 2026-11-24

## Contexto

O [ADR 0014](./0014-observabilidade.md) previu um profile opcional do Compose com `grafana/otel-lgtm` (Grafana, Loki, Tempo e Prometheus). A imagem já consta no `versions.toml` (`otel_lgtm`, 0.41.1 por digest), mas nenhum alvo da sincronização a recebia. O custo é zero em desenvolvimento ([ADR 0018](./0018-custo-minimo.md)) e o `docker compose up -d` padrão não pode mudar ([ADR 0035](./0035-compose-sobe-a-aplicacao-inteira.md)).

## Decisão

### Serviço `otel-lgtm`

- `profiles: [observability]`, imagem pela âncora `&otel-lgtm-image` do bloco gerado do `docker-compose.yml` (a sincronização do alvo `docs` passa a entregar `otel_lgtm`). O `up` padrão continua com `postgres`, `valkey`, `mailpit`, `flyway` e `backend`.
- **Portas.** Só o Grafana é publicado: `127.0.0.1:${GRAFANA_PORT:-3001}:3000` (a porta 3000 é do site, profile `docs`). As portas OTLP 4317 e 4318 não são publicadas: o backend chega a elas pela rede interna do Compose (`http://otel-lgtm:4318`).
- **Login.** `GF_AUTH_ANONYMOUS_ENABLED=false`, usuário `admin` e senha `${GRAFANA_ADMIN_PASSWORD:-admin_dev}`. É uma constante de desenvolvimento, pública, como as outras senhas do Compose.
- **Healthcheck.** `curl` em `http://localhost:3000/api/health` (a imagem tem `curl`).
- **Dados.** Volume `lgtm_data` em `/data`, do projeto Compose que subir. `docker compose down -v` o apaga.
- **Dashboard.** O dashboard "Boleto: backend" e o provider de arquivos são montados somente leitura ([ADR 0058](./0058-metricas-proprias-rotulos-e-dashboard.md)).

### Ligar é uma escolha em dois valores

Um profile não altera o ambiente de outro serviço. Para ver dados no Grafana são necessários dois ajustes, no `.env` ou no shell:

```text
COMPOSE_PROFILES=observability
BOLETO_OTEL_ATIVO=true
```

Com o profile ligado e o interruptor desligado, o Grafana sobe vazio. O [guia do Compose](../guias/compose-dev.md) descreve essa falha típica. O padrão do Compose é `BOLETO_OTEL_ATIVO=false` ([ADR 0057](./0057-instrumentacao-micrometer-tracing-e-otlp.md)).

### Logs no Loki

O stdout JSON do [ADR 0041](./0041-logs-json-com-traceid.md) continua, é a fonte do `docker compose logs`. Para o Loki, o backend envia os mesmos eventos por OTLP com o appender do OpenTelemetry para Logback (`io.opentelemetry.instrumentation:opentelemetry-logback-appender-1.0`), instalado em `logback-spring.xml`, que mantém o console estruturado do Boot. O appender só envia quando `BOLETO_OTEL_ATIVO=true`. A máscara do [ADR 0055](./0055-mascara-de-dados-pessoais-nos-logs.md) atua na mensagem antes do appender, então o log enviado ao Loki é o mesmo log mascarado.
Essa biblioteca só existe como versão `-alpha` e o BOM do Spring Boot não a gerencia. Entra em `[backend.libs]` do `versions.toml` com versão exata: `2.28.1-alpha`, a linha que usa o `opentelemetry-api` 1.62.0, a versão do BOM do Spring Boot 4.1.3. Se o appender falhar na demonstração, o fallback é documentar que o Loki fica sem os logs do backend e manter o caminho traceId → Tempo. Não é o resultado esperado.

### CI do `boleto-docs`

A CI não sobe o `otel-lgtm`: a imagem é grande, o Docker Hub limita downloads anônimos e subir o serviço não prova mais do que a demonstração prova. A CI roda `docker compose --profile observability config` (valida o YAML com o profile), confere que o `up` padrão não inclui o serviço e que a imagem do profile tem digest, e roda os testes do compose e do dashboard (`npm test`). O passo existente `docker compose config --images postgres valkey mailpit` e os `up` nomeados não mudam.

## Consequências

- Sem o profile, nada muda: mesmo `up`, mesmos serviços, nenhum erro de exportador.
- O profile consome memória e disco, por isso fica opcional.
- O backend precisa da `v0.7.0` do `boleto-docs` (nova dependência no `versions.toml`).
- O Grafana usa login mesmo em dev, para o dado de log, mesmo mascarado, não ficar aberto a quem alcança a máquina.

## Alternativas consideradas

| Alternativa | Por que não |
|---|---|
| `otel-lgtm` no `up` padrão | Memória e tempo de subida para quem não precisa, e muda o comportamento aceito no ADR 0035 |
| Grafana anônimo como administrador (padrão da imagem) | Qualquer processo local alteraria dashboards e leria logs |
| Publicar as portas OTLP | Não há cliente fora do Compose, e abriria a coleta de telemetria na máquina |
| Subir o `otel-lgtm` na CI | Download grande, limite do Docker Hub e nenhum teste novo além de `config` |
| Só stdout para o Loki (sem appender) | Exigiria um coletor de logs de contêiner a mais |
