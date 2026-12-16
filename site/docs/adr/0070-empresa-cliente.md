---
title: 'ADR 0070: Empresa cliente'
---

# ADR 0070: Empresa cliente

- **Status:** Aceito
- **Data:** 2026-12-16

## Contexto

A empresa gestora precisa cadastrar as empresas para as quais ela trabalha (as "empresas clientes"). O cadastro é a base que boletos e outros projetos vão reaproveitar. Por decisão do produto, a empresa cliente é um cadastro simples dentro da gestora, sem login próprio.

## Decisão

**Modelo.** Tabela `empresa_cliente` na V4 ([ADR 0064](./0064-v4-painel-administrativo.md)), com `tenant_id`, RLS forçado, auditoria Envers (`empresa_cliente_aud`) e sem `DELETE`. A entidade `EmpresaCliente` fica no pacote `empresas.cliente`, com `@TenantId` e `@Audited`.

**Campos.** Nome, CNPJ, contato (nome, e-mail e telefone) e situação `ATIVA` ou `INATIVA`.

**CNPJ.**

- Numérico e alfanumérico. A API tira a pontuação, passa para maiúsculas e grava os 14 caracteres.
- O banco confere só o formato `^[0-9A-Z]{12}[0-9]{2}$`. A API confere os dois dígitos verificadores (`ValidadorDeCnpj`): módulo 11 com o valor de cada caractere igual ao código ASCII menos 48, que vale para os dois formatos. Rejeita CNPJ com todos os caracteres iguais. Falha dá 400 `VALIDACAO` ("CNPJ inválido.").
- Único por tenant. Repetido na mesma empresa gestora dá 409 `CONFLITO`. O mesmo CNPJ pode existir em outra empresa gestora.
- O mesmo validador vale para o CNPJ da empresa gestora.

**Inativar em vez de excluir.** `POST /empresas-clientes/{id}/inativar` usa a ação `EXCLUIR` da tela, e `reativar` usa `ALTERAR`. Não há `DELETE`.

**Permissões.** Tela `EMPRESAS_CLIENTES` ([ADR 0067](./0067-catalogo-de-telas-e-auditoria.md)). Contato aparece mascarado nos logs (`MascaraDeDados`).

## Consequências

- Os endpoints e as regras estão no [guia da API do painel](../guias/api-do-painel.md).
- Outros projetos que usem a base ligam as próprias tabelas a `empresa_cliente` por chave composta `(tenant_id, id)`, o padrão do [modelo de dados](../arquitetura/modelo-de-dados.md).
- O CNPJ é dado cadastral de empresa e não entra no inventário de dados pessoais de pessoa física. O CPF continua só em `usuario`.
