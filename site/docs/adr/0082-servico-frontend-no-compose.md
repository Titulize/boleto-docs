---
title: 'ADR 0082: Serviço frontend no Compose'
---

# ADR 0082: Serviço frontend no Compose

- **Status:** Aceito
- **Data:** 2026-12-16
- **Substitui em parte:** [ADR 0035](./0035-compose-sobe-a-aplicacao-inteira.md) (a lista de serviços do `up` padrão)

## Contexto

O [ADR 0035](./0035-compose-sobe-a-aplicacao-inteira.md) fez o `docker compose up -d` subir infraestrutura, migração e backend. O `boleto-frontend` ganhou imagem ([ADR 0079](./0079-imagem-e-nginx-do-frontend.md)) e proxy da API na mesma origem ([ADR 0076](./0076-mesma-origem-por-proxy-nginx.md)). O Compose precisa subi-lo, e o backend já usa `http://localhost:4200` como base dos links dos e-mails (`BOLETO_APP_URL_BASE`).

## Decisão

- **Serviço `frontend` sem profile.** Sobe no `docker compose up -d` e cai no `down`, como o `backend`.
- **Build e imagem:** `build.context: ${FRONTEND_CONTEXT:-../boleto-frontend}` e `image: boleto-frontend:dev`.
- **Porta:** `127.0.0.1:${FRONTEND_PORT:-4200}:8080`. O nginx escuta em 8080 dentro do contêiner (usuário `10001`, sem privilégio).
- **Ordem:** `depends_on: backend: condition: service_healthy`. O nginx resolve `backend` pela rede do Compose.
- **Configuração em runtime** ([ADR 0077](./0077-configuracao-em-runtime.md)): `FRONTEND_API_BASE_URL=/api`, `FRONTEND_AMBIENTE=dev` e `FRONTEND_BACKEND_URL=http://backend:8080`. Nenhum segredo.
- **Healthcheck:** `curl http://127.0.0.1:8080/healthz`.
- **CI do `boleto-docs` não muda.** Ela continua nomeando `postgres valkey mailpit`, porque não tem acesso ao `boleto-frontend` (privado).
- **`scripts/compose.test.mjs`** passa a exigir o `up` padrão com `frontend`, a porta em `127.0.0.1`, a espera pelo backend saudável, `/api` e a ausência de segredo. O `.env.example` ganha `FRONTEND_PORT` e `FRONTEND_CONTEXT`.

## Consequências

- O `up` padrão exige também `../boleto-frontend` (ou `FRONTEND_CONTEXT`). O primeiro `up` constrói três imagens. Quem só quer a infraestrutura nomeia os serviços.
- Depois de mudar o código do frontend, use `docker compose up -d --build` (ou `--build frontend`).
- Quem usa `ng serve` na porta 4200 precisa parar o serviço (`docker compose stop frontend`).
- O backend enxerga o IP do nginx. No dev o limite por IP é compartilhado; em produção, configurar `boleto.seguranca.proxies-confiaveis` (ADR 0076).
- Mudar `FRONTEND_PORT` exige ajustar `BOLETO_APP_URL_BASE`.

## Demonstração

Projeto `boleto-t13c`, portas 25513, 26413, 21013, 28013, 18113 e 14213, imagens `boleto-t13c-*:demo` (sem tocar no `boleto-dev`). `up -d --build --wait` subiu os seis serviços (`flyway` terminou com 0, `backend` e `frontend` saudáveis). `/config.json`, `/api/actuator/health` e o fallback da SPA responderam 200, e o Playwright passou (27 testes, 2 deles contra o backend real). Detalhes em [Task 13](../progresso/task-13-esqueleto-frontend.md).

## Alternativas consideradas

| Alternativa | Por que não |
|---|---|
| Frontend em profile `frontend` | O dev precisaria de `--profile` para ver a aplicação, o que o ADR 0035 já rejeitou |
| Não subir o frontend no Compose e usar só `ng serve` | Perde a verificação da imagem real (nginx, CSP, proxy) e a demonstração com um comando |
| CI do `boleto-docs` subir o frontend | O repositório é privado e o `boleto-docs` é público |