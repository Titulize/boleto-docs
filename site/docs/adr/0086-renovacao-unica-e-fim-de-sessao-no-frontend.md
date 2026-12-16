---
title: 'ADR 0086: Renovação única e fim de sessão no frontend'
---

# ADR 0086: Renovação única e fim de sessão no frontend

- **Status:** Aceito
- **Data:** 2026-12-16

## Contexto

O [ADR 0078](./0078-sessao-no-navegador.md) decidiu uma renovação compartilhada quando uma chamada responde 401 com `TOKEN_EXPIRADO`. O backend da [sessão diária](./0045-claims-tempos-e-sessao-diaria.md) e da [rotação do refresh](./0046-refresh-e-blacklist-no-valkey.md) emite outros códigos de 401 (por exemplo `TOKEN_INVALIDO`) e `REFRESH_REUTILIZADO` quando o mesmo refresh é usado duas vezes. O Task 14 implementou o interceptor e o fim de sessão. Este ADR complementa o 0078 e não muda nenhuma decisão dele.

## Decisão

- **Qualquer 401 numa chamada autenticada** dispara a renovação, sem depender do código. As rotas `/auth/login`, `/auth/refresh`, `/auth/esqueci-senha` e `/auth/definir-senha` ficam fora do interceptor, então não há laço.
- **Uma só renovação em paralelo.** `SessaoStore.renovar()` guarda a promessa em curso e todas as chamadas esperam por ela. Se, quando o 401 chega, o access token já é outro, a chamada só é repetida, sem nova renovação. Cada chamada é repetida uma única vez.
- **Falha na renovação** encerra a sessão (limpa access e refresh) e o erro original segue para quem chamou.
- **Motivo do fim.** Falha comum (meia-noite de São Paulo, token vencido, refresh inválido) vai a `/entrar?motivo=sessao-expirada&retorno=<rota>`. `REFRESH_REUTILIZADO` vai a `?motivo=sessao-revogada`, com a mensagem de segurança (o backend já revogou a sessão). A tela de entrada mostra um texto fixo por motivo e nunca reflete o valor da URL.
- **Sair.** `POST /auth/logout`, limpeza da sessão e `/entrar`. Se a API não responder, sai localmente. Um indicador `saindo` impede o aviso de expiração durante o logout.
- **Restauração.** Ao abrir a página, o `permissaoGuard` e o `sessaoGuard` chamam `restaurar()`: com refresh guardado, `POST /auth/refresh`, depois `/auth/me` e `/menu`.

## Consequências

- A sessão termina à meia-noite de São Paulo ([ADR 0045](./0045-claims-tempos-e-sessao-diaria.md)). A tela explica isso em vez de só pedir login.
- Duas abas com o mesmo refresh no `sessionStorage` não existem (o `sessionStorage` é por aba), então a reutilização que o backend detecta indica um refresh realmente repetido.
- Um 401 de uma chamada que não deveria renovar (por exemplo, senha atual errada numa tela futura) precisa usar uma rota de `ROTAS_SEM_TOKEN` ou tratar o erro antes. Telas novas devem seguir isso.

## Alternativas consideradas

| Alternativa | Por que não |
|---|---|
| Renovar só com `codigo` `TOKEN_EXPIRADO` | O backend emite outros códigos de 401 para token vencido. A chamada ficaria sem renovar |
| Renovar antes de vencer, por temporizador | Mais estado e mais casos. O 401 já cobre o caso e funciona com a aba em segundo plano |
| Uma renovação por chamada | Chamadas em paralelo usariam o mesmo refresh e o backend revogaria a sessão (`REFRESH_REUTILIZADO`) |