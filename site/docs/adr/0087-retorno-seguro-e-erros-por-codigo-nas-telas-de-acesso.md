---
title: 'ADR 0087: Retorno seguro e erros por código nas telas de acesso'
---

# ADR 0087: Retorno seguro e erros por código nas telas de acesso

- **Status:** Aceito
- **Data:** 2026-12-16

## Contexto

As telas de acesso recebem entrada de fora (`?retorno=`, `?motivo=`, fragmento) e falam com rotas públicas que o backend limita ([ADR 0047](./0047-rate-limiting-e-bloqueio-de-conta.md)). O Task 14 precisava de regras para redirecionamento, mensagens de erro e resposta do "esqueci minha senha".

## Decisão

- **Retorno só para `/painel`.** `destinoSeguro` (em `features/entrar/entrar.ts`) aceita só um caminho que começa em `/painel`, sem `//`, `\` nem caracteres de controle. Qualquer outro valor vira `/painel/inicio`. Isso fecha o redirecionamento aberto.
- **`?motivo=` é uma chave.** A tela procura o valor numa tabela fixa de textos (`senha-definida`, `senha-redefinida`, `sessao-expirada`, `sessao-revogada`). Valor desconhecido não mostra nada. O texto nunca vem da URL.
- **Erros por código** (`core/erros/mensagens-acesso.ts`): `CREDENCIAIS_INVALIDAS` limpa a senha e devolve o foco a ela. `LIMITE_EXCEDIDO` (429, inclusive conta bloqueada, que usa o mesmo código) mostra o tempo do `Retry-After`. `SERVIDOR_INDISPONIVEL` e 503 pedem nova tentativa. Código desconhecido mostra um texto genérico.
- **Esqueci minha senha neutro.** Qualquer 202 mostra o mesmo texto fixo, exista ou não o e-mail ([ADR 0051](./0051-tokens-de-convite-e-recuperacao-de-senha.md)). Só 429 e 503 viram erro, e o 429 mostra o `Retry-After`. A tela não distingue e-mail cadastrado de não cadastrado.
- **Acessibilidade.** Erro usa `role="alert"` e aviso usa `role="status"`, com foco na mensagem (`app-aviso`). Os testes E2E rodam o axe nas telas.

## Consequências

- O `Retry-After` só é legível com a API na mesma origem (proxy `/api`, [ADR 0076](./0076-mesma-origem-por-proxy-nginx.md)). Com a API em outra origem, o backend precisaria expor o cabeçalho no CORS. Sem o cabeçalho a tela mostra um texto sem tempo.
- Um motivo novo exige uma entrada na tabela e um teste.

## Alternativas consideradas

| Alternativa | Por que não |
|---|---|
| Validar o retorno com lista de hosts | O retorno é sempre interno. Restringir a `/painel` é mais simples e mais estrito |
| Mostrar `?motivo=` como texto | Permite injetar texto arbitrário numa tela de login |
| Dizer "e-mail não cadastrado" no esqueci minha senha | Revela quais e-mails existem |