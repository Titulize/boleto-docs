---
title: 'ADR 0076: Mesma origem por proxy nginx, sem CORS'
---
# ADR 0076: Mesma origem por proxy nginx, sem CORS
- **Status:** Aceito
- **Data:** 2026-12-16
## Contexto
O navegador só chama o backend de outra origem se o backend liberar por CORS. A verificação no `boleto-backend` (main `5f623be`) mostra que não existe configuração de CORS em `src`. O `IpDoCliente` usa o `remoteAddr` e só confia em `X-Forwarded-For` quando a origem está em `boleto.seguranca.proxies-confiaveis`, que hoje vem vazio ([ADR 0047](./0047-rate-limiting-e-bloqueio-de-conta.md)).
## Decisão
- **O frontend e a API ficam na mesma origem.** O nginx do frontend atende `/api/` removendo o prefixo e repassando a `backend:8080`. O navegador nunca faz chamada entre origens, então o backend não precisa de CORS.
- **Em desenvolvimento com `ng serve`,** o `proxy.conf.json` faz o mesmo (`/api` para `http://127.0.0.1:8080`).
- **O backend não muda nesta entrega.** Nenhum PR no `boleto-backend` por causa deste ADR.
- **O nginx envia `X-Forwarded-For`.** Em produção é preciso configurar `boleto.seguranca.proxies-confiaveis` com o endereço do proxy, para que o limite de taxa e a auditoria vejam o IP do usuário.
- **Dev local:** sem essa configuração, o backend vê o IP do nginx e o limite por IP é compartilhado entre todos. Com um usuário só, é aceitável.
## Consequências
- Não há política de origem para manter, nem cabeçalhos `Access-Control-*` para testar.
- Qualquer outro cliente de outra origem (outro frontend, ferramenta de terceiros no navegador) precisará de CORS e de uma decisão nova.
- A configuração dos proxies confiáveis em produção vira pendência registrada no Task 13.
- A evolução para cookie HttpOnly no refresh ([ADR 0046](./0046-refresh-e-blacklist-no-valkey.md)) fica mais simples: na mesma origem o cookie não precisa de `SameSite=None`.
## Alternativas consideradas
| Alternativa | Por que não |
|---|---|
| CORS no backend | Exige mudança e testes no `boleto-backend`, lista de origens por ambiente e preflight em cada chamada |
| Frontend e API em hosts diferentes sem proxy | Depende de CORS e expõe a origem do backend ao navegador |
