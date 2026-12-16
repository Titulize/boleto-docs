---
title: 'ADR 0078: Sessão no navegador'
---
# ADR 0078: Sessão no navegador
- **Status:** Aceito
- **Data:** 2026-12-16
## Contexto
O [ADR 0046](./0046-refresh-e-blacklist-no-valkey.md) deixou ao frontend a escolha de onde guardar o refresh token entre recarregamentos da página, com `sessionStorage` ou cookie HttpOnly como opções. O usuário escolheu o `sessionStorage` (opção A) para o Task 13.
## Decisão
- **Access token só em memória** (signal). Nunca vai para `localStorage` nem `sessionStorage`.
- **Refresh token em `sessionStorage`.** Ele some ao fechar a aba.
- **No carregamento da página:** se há refresh guardado, o frontend chama `POST /auth/refresh` (corpo JSON, sem cookie), depois `GET /auth/me` e `GET /menu`. A rotação grava o refresh novo.
- **Interceptor Bearer.** Em resposta 401 com `codigo` `TOKEN_EXPIRADO`, uma única renovação fica em curso para todas as chamadas em paralelo, e depois cada chamada é repetida.
- **Falha na renovação:** o frontend limpa a sessão e vai para `/entrar`.
- **O frontend só reflete.** Tenant e permissões vêm de `/auth/me` e `/menu`. O frontend não decide nenhum dos dois; o backend nega o que não for permitido.
- **Mitigação de XSS:** CSP restrita ([ADR 0079](./0079-imagem-e-nginx-do-frontend.md)) e nenhum uso de `innerHTML`.
- **Evolução mapeada:** cookie HttpOnly. Exige mudanças no backend, proteção CSRF e a política de origem do [ADR 0076](./0076-mesma-origem-por-proxy-nginx.md). Fica para depois.
## Consequências
- Um XSS que rode na página consegue ler o refresh do `sessionStorage`. A CSP reduz o risco, mas não o elimina. A reutilização do refresh é detectada pelo backend e revoga a sessão (ADR 0046).
- Recarregar a página mantém a sessão; fechar a aba encerra.
- Um link aberto em outra aba não herda a sessão.
## Alternativas consideradas
| Alternativa | Por que não |
|---|---|
| Cookie HttpOnly | Exige CSRF e mudança no backend. Fica como evolução |
| `localStorage` | A sessão sobrevive ao fechamento do navegador e dura mais tempo exposta |
| Só memória | Cada recarregamento exigiria novo login |
