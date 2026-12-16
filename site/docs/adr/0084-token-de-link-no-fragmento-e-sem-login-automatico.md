---
title: 'ADR 0084: Token dos links de e-mail no fragmento e sem login automático'
---

# ADR 0084: Token dos links de e-mail no fragmento e sem login automático

- **Status:** Aceito
- **Data:** 2026-12-16

## Contexto

O backend gera os links `.../definir-senha#token=<token>` (convite, 72 horas) e `.../redefinir-senha#token=<token>` (recuperação, 30 minutos) ([ADR 0051](./0051-tokens-de-convite-e-recuperacao-de-senha.md) e [ADR 0053](./0053-email-smtp-link-e-modelos.md)). O Task 14 criou as telas desses links. Era preciso decidir como a tela trata o token, para ele não vazar por URL, histórico, `Referer`, log ou armazenamento.

## Decisão

- **Leitura única do fragmento.** A tela lê o token de `location.hash` no construtor e apaga o fragmento com `history.replaceState`, sem criar entrada nova no histórico (`lerEApagarTokenDoFragmento`, em `core/senha/token-fragmento.ts`). Token vazio ou com mais de 256 caracteres vale como link inválido.
- **Token só na memória do componente.** Nunca em `localStorage`, `sessionStorage`, query string, estado de rota, log ou cabeçalho. O único uso é o corpo de `POST /auth/definir-senha`.
- **Link inválido não mostra formulário.** Sem token, ou com `TOKEN_SENHA_INVALIDO`, a tela descarta o token e orienta a pedir um novo convite (ao administrador) ou uma nova recuperação (`/esqueci-senha`). Abrir de novo o mesmo link depois de usado dá o mesmo aviso.
- **`Referrer-Policy: no-referrer`** nas quatro rotas de acesso (`/entrar`, `/esqueci-senha`, `/definir-senha`, `/redefinir-senha`), por um `map` do nginx. O `robots.txt` as exclui.
- **Sem login automático.** O sucesso leva a `/entrar?motivo=senha-definida` (ou `senha-redefinida`). A pessoa entra com a senha nova. O backend também não emite sessão nessa chamada ([ADR 0051](./0051-tokens-de-convite-e-recuperacao-de-senha.md)).
- **Política de senha no cliente.** As regras de tamanho, diversidade e sequência do [ADR 0052](./0052-politica-de-senha.md) aparecem na tela e são validadas antes do envio. A lista de senhas comuns e a regra de e-mail e nome ficam só no backend: `SENHA_FRACA` mostra o texto do backend e mantém o formulário preenchido.

## Consequências

- O fragmento nunca vai ao servidor, nem em `Referer`. O token só existe na memória da aba até a senha ser definida.
- A política do cliente repete a do backend. Se a regra mudar no backend, `core/senha/politica-senha.ts` precisa mudar junto (limite registrado no README do `boleto-frontend`).
- O `no-referrer` vale para a página carregada direto numa dessas rotas, que é o caso dos links dos e-mails. Ao chegar a `/entrar` navegando dentro da SPA, vale a política da página anterior.
- Recarregar a tela depois da leitura cai no estado de link inválido, porque o fragmento já foi apagado. A pessoa reabre o link do e-mail.

## Alternativas consideradas

| Alternativa | Por que não |
|---|---|
| Token em query string | Vai ao servidor, a logs de proxy e ao `Referer` |
| Guardar o token em `sessionStorage` para sobreviver ao recarregamento | Amplia a exposição a XSS por um ganho pequeno |
| Login automático depois de definir a senha | O backend não emite sessão nesse fluxo, e entrar com a senha nova confirma que ela foi gravada |