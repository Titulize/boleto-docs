---
title: 'ADR 0064: V4, painel administrativo'
---

# ADR 0064: V4, painel administrativo

- **Status:** Aceito
- **Data:** 2026-12-16

## Contexto

O painel precisa de dados que o schema da V1 a V3 não tem: situação e marca de perfil do sistema, contato da empresa, empresas clientes, configurações e a auditoria do catálogo de telas. A migração segue a regra expand/contract do [padrão do projeto](../guias/padrao-do-projeto.md#migrações-de-banco) e o [guia de migrações](../guias/migracoes.md).

## Decisão

Uma migração, `V4__painel_administrativo.sql` no `boleto-migrations`, só com acréscimos. O backend do Task 11 continua compatível com ela.

| Mudança | Detalhe |
|---|---|
| `perfil` | Colunas `ativo boolean not null default true` e `sistema boolean not null default false`, também em `perfil_aud` (sem `not null`) |
| `empresa_gestora` | Colunas `contato_nome`, `contato_email` e `contato_telefone`, anuláveis, também em `empresa_gestora_aud`. Check `empresa_gestora_contato_email_ck`: e-mail em minúsculas e sem espaços |
| `empresa_cliente` | `tenant_id`, `nome`, `cnpj`, contato, `situacao` (`ATIVA` ou `INATIVA`), `versao`. CNPJ único por tenant (`empresa_cliente_tenant_cnpj_uk`) e com o mesmo formato do `empresa_gestora`. Índice em `(tenant_id, lower(nome))`. Tabela `empresa_cliente_aud` |
| `configuracao` | `chave`, `descricao`, `sensivel`, `valor_texto`, `valor_cifrado`, `chave_versao`, `valor_versao`, `versao`. Único por `(tenant_id, chave)`. Um check exige `valor_cifrado` quando sensível e `valor_texto` quando não. Tabela `configuracao_aud` ([ADR 0065](./0065-cifragem-das-configuracoes.md)) |
| `tela_aud` | Auditoria do catálogo `tela` ([ADR 0067](./0067-catalogo-de-telas-e-auditoria.md)) |
| Telas e permissões | 4 telas novas e as permissões do perfil "Administrador da plataforma" ([ADR 0067](./0067-catalogo-de-telas-e-auditoria.md)) |
| RLS e privilégios | `ENABLE` e `FORCE ROW LEVEL SECURITY` nas tabelas novas, política `isolamento_tenant` para `boleto_app`. Só `SELECT`, `INSERT` e `UPDATE` nas tabelas de negócio e só `SELECT` e `INSERT` nas `_aud`. Nenhum `DELETE` |
| `empresa_gestora` para a plataforma | Políticas `empresa_ler_plataforma` e `empresa_alterar_plataforma`: a plataforma, pela origem da sessão ([ADR 0030](./0030-manutencao-de-dados-e-origem-do-tenant.md)), lista e altera todas as empresas |

Decisões de modelo:

- **Contato** em três colunas simples (nome, e-mail, telefone), sem tabela `contato`. Uma tabela separada só se justifica quando houver vários contatos por empresa.
- **Perfil do sistema** como `sistema boolean`, não como enum de papel. O que a regra precisa saber é se o perfil é fixo, não qual papel ele tem.
- **Telas e permissões na migração.** A dona das tabelas também passa pelo RLS forçado, então a V4 cria políticas temporárias `manutencao_v4` em `tela`, `perfil` e `perfil_tela_permissao`, define `app.tenant_id` da plataforma, insere e remove as políticas na mesma transação. A migração confere que atualizou 1 linha do perfil da plataforma e falha se não achar.
- **Lint.** O Squawk ignora, no arquivo, as regras de índice sem `CONCURRENTLY`, de constraint sem `NOT VALID`, de `varchar(n)` e de `int` e `smallint`. A justificativa está no cabeçalho da migração: o Flyway roda em transação, as tabelas são novas, e os tamanhos espelham as entidades (`ddl-auto=validate`).

As datas continuam `timestamptz`. Nenhuma coluna nova guarda fuso.

## Consequências

- O `boleto-migrations` ganha os testes da V4 (`tests/sql/08f_painel_v4.sql`), que cobrem isolamento, restrições, ausência de `DELETE` e a `tela_aud`.
- O perfil "Administrador da empresa" não nasce na V4. Ele é criado no provisionamento de cada empresa nova ([ADR 0068](./0068-provisionamento-de-empresa-gestora.md)).
- Remover ou renomear estas colunas no futuro exige duas migrações separadas por um deploy.

## Alternativas consideradas

| Alternativa | Por que não |
|---|---|
| Tabela `contato` separada | YAGNI: hoje há um contato por empresa |
| Coluna `papel` com enum para o perfil do sistema | A regra só distingue fixo de editável |
| Migrações separadas por parte | O schema do painel é uma unidade, e o backend novo usa tudo junto |
