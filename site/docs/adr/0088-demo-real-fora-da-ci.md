---
title: 'ADR 0088: Demonstração real do acesso fora da CI'
---

# ADR 0088: Demonstração real do acesso fora da CI

- **Status:** Aceito
- **Data:** 2026-12-16

## Contexto

O fluxo de convite e de recuperação passa por backend, banco, Valkey e Mailpit. O job `imagem-e2e` do `boleto-frontend` só tem a imagem do frontend e uma API simulada. A [definição de pronto](../guias/padrao-do-projeto.md#definição-de-pronto-de-uma-tarefa) exige a demonstração da tarefa executada.

## Decisão

- Os testes Playwright marcados `@real` (`e2e/real.spec.ts` e `e2e/acesso-real.spec.ts`) rodam só com `E2E_REAL=1`. Sem ela, o `grepInvert` do `playwright.config.ts` os ignora. A CI não os roda e não depende de backend, banco ou Mailpit.
- O teste lê o e-mail na API do Mailpit (`E2E_MAILPIT_URL`, padrão `http://127.0.0.1:8025`), extrai o link com o token no fragmento e o abre no navegador. As capturas vão para `E2E_CAPTURAS`.
- A demonstração roda num projeto Compose separado (`-p`), com outras portas e imagens de tag própria, sem tocar no `boleto-dev`. Quando o frontend vem de um worktree, o processo do script define `FRONTEND_CONTEXT` e `BOLETO_PERMITIR_WORKTREE=1` ([ADR 0083](./0083-recusa-de-worktree-no-compose.md)). As variáveis ficam só nesse processo (`pwsh -NoProfile -File`).
- Captura do Mailpit não vai para a documentação: o corpo do e-mail traz o link com o token.

## Consequências

- A CI do frontend segue com os mesmos 58 testes E2E contra a API simulada. A cobertura do fluxo real é manual e fica registrada em cada tarefa.
- Subir backend, banco e Mailpit na CI do frontend fica como evolução do Task 16.

## Alternativas consideradas

| Alternativa | Por que não |
|---|---|
| Subir o Compose inteiro na CI do frontend | Cruza repositórios e imagens privadas. É o escopo do Task 16 |
| Só testar com API simulada | Não prova o e-mail, o token do backend nem o 403 real |