---
title: 'ADR 0068: Provisionamento de empresa gestora pela plataforma'
---

# ADR 0068: Provisionamento de empresa gestora pela plataforma

- **Status:** Aceito
- **Data:** 2026-12-16

## Contexto

A plataforma (Titulize) cria empresas gestoras. Criar a empresa e o perfil dela exige trocar o contexto de tenant no meio da operação, e a regra ArchUnit `contextoTenantSoLigadoPeloAuth` só deixa `auth` e `shared.tenant` fazerem isso ([ADR 0037](./0037-contexto-de-tenant-por-transacao.md)).

## Decisão

Um serviço em `auth`, `ProvisionamentoDeEmpresaServico`, coordena os dois passos. Cada passo tem a própria transação.

1. **Empresa.** Sob o contexto da plataforma (política `empresa_incluir`), `EmpresaGestoraServico.criar` grava a empresa.
2. **Primeiro acesso.** O `auth` liga o contexto da empresa nova (`ContextoTenant.assumindo`) e chama `AdministradorDaEmpresaServico.criar`, do módulo `usuarios`. Esse serviço cria o perfil "Administrador da empresa" (`sistema=true`) com todas as telas ativas que não são exclusivas da plataforma, e convida o primeiro administrador (nome e e-mail no corpo) numa transação só.

Se o passo 2 falha, a empresa é inativada, o log registra só a classe da exceção (a mensagem poderia trazer o e-mail) e o erro sobe. A resposta é 500 `ERRO_INTERNO` com o texto "A empresa foi criada, mas o primeiro acesso falhou. Ela ficou inativa: reative-a e tente de novo, ou corrija os dados.", ou o erro de negócio original, como 409 de e-mail repetido. O CNPJ é único, então a nova tentativa pede reativar a empresa ou corrigir os dados.

Os endpoints ficam em `auth` (`PlataformaEmpresasController`, `/plataforma/empresas`), todos com `@RequerPermissao(PLATAFORMA_EMPRESAS, ...)`.

Desvio do plano: o plano colocava a criação do perfil no próprio `auth`. Na implementação, `auth` só troca o contexto e a regra do perfil ficou em `usuarios`, onde estão `Perfil`, `Tela` e o convite. O módulo `auth` não ganhou dependência nova.

## Consequências

- Reativar uma empresa inativada por falha no passo 2 não recria o perfil nem o administrador. Hoje é preciso corrigir os dados.
- O teste `PlataformaEmpresasFalhaIT` cobre a falha do passo 2.
- Quem cria empresa não vê nem usa o contexto de outra: o contexto novo vale só dentro do serviço.

## Alternativas consideradas

| Alternativa | Por que não |
|---|---|
| Controller em `empresas` ligando o contexto | Quebra a regra ArchUnit |
| Exigir que a plataforma assuma a empresa e crie o perfil por endpoint comum | Deixa a empresa sem perfil e sem administrador entre as chamadas, e o passo manual falha fácil |
| Serviço em `auth` fazendo tudo | Faria `auth` conhecer as regras do perfil e das telas |
