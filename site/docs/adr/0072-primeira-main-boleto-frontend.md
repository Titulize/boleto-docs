---
title: 'ADR 0072: Primeira main do boleto-frontend por exceção'
---
# ADR 0072: Primeira `main` do `boleto-frontend` por exceção
- **Status:** Aceito
- **Data:** 2026-12-16
## Contexto
O [padrão do projeto](../guias/padrao-do-projeto.md) proíbe commit direto na `main`. O repositório `boleto-frontend` foi criado vazio, sem nenhum commit, e um PR precisa de uma branch base que exista. É o mesmo caso dos ADRs [0023](./0023-primeira-main-boleto-migrations.md) (`boleto-migrations`) e [0031](./0031-primeira-main-boleto-backend.md) (`boleto-backend`), que registraram a exceção só para os repositórios deles.
## Decisão
- **Exceção única, autorizada pelo usuário na conversa do Task 13:** o primeiro commit do `boleto-frontend` vai direto para a `main`. É o commit `c6ee465`, com a mensagem `chore: inicia repositório`. Ele contém só `.gitignore` (Node, Angular, IDE e `.worktrees/`) e `.gitattributes`.
- **Sem código nem workflow:** não há o que revisar nem o que a CI verificar.
- **Depois dele, a regra normal:** todo o resto entra por branch e PR, com squash e workflows verdes. O esqueleto do frontend entra assim.
- **Escopo:** vale só para a primeira `main` de um repositório vazio. Os ADRs 0023 e 0031 não mudam; este registra a terceira aplicação da mesma exceção.
## Consequências
- O primeiro PR do `boleto-frontend` tem base para comparar.
- O hash do commit inicial fica registrado, para que a exceção não vire hábito.
- O [padrão do projeto](../guias/padrao-do-projeto.md) aponta para os três ADRs. Cada repositório novo criado vazio precisa do seu registro.
## Alternativas consideradas
| Alternativa | Por que não |
|---|---|
| Estender o ADR 0031 | O ADR 0031 é aceito e trata do `boleto-backend`. Um ADR por repositório mantém cada exceção datada e com o seu hash |
| Commit inicial por PR | O GitHub não abre PR sem uma branch base com histórico em comum |
| Criar o repositório com README pelo GitHub | O arquivo nasceria fora do padrão (sem commitlint) e seria reescrito no primeiro PR |
