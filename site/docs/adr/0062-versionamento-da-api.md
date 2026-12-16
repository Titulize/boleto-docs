---
title: 'ADR 0062: Versionamento da API'
---

# ADR 0062: Versionamento da API

- **Status:** Aceito
- **Data:** 2026-12-16

## Contexto

O Task 12 acrescenta ao backend os recursos do painel (perfis, permissões, telas, empresas, configurações). Já existem `/auth/*` e `/usuarios`, sem prefixo de versão. O cliente do frontend será gerado do OpenAPI no Task 13, então os caminhos precisam ser estáveis.

## Decisão

Manter a API sem prefixo de versão. Os recursos novos ficam na raiz, ao lado dos existentes:

`/perfis`, `/telas`, `/permissoes`, `/menu`, `/empresa-gestora`, `/plataforma/empresas`, `/empresas-clientes` e `/configuracoes`.

O campo `info.version` do OpenAPI continua `v1`. Uma quebra de contrato futura entra por um prefixo novo (`/v2`), com ADR próprio, e a versão antiga segue no ar durante a transição.

## Consequências

- Nenhum caminho do Task 9 e do Task 10 muda, e os testes e a demo anteriores continuam valendo.
- A API tem um só estilo de caminho.
- O primeiro cliente fixa os caminhos atuais. Mudar um deles depois de publicado exige o prefixo novo.

## Alternativas consideradas

| Alternativa | Por que não |
|---|---|
| Prefixo `/api/v1` em tudo | Quebra `/auth/*` e `/usuarios`, que já têm testes, demo e documentação |
| Prefixo só nas rotas novas | A API ficaria com dois estilos de caminho |
