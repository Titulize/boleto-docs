---
sidebar_position: 5
title: Modelo de dados
---

# Modelo de dados

Schema `boleto`, criado pela migração `V1__schema_inicial.sql` do `boleto-migrations` e ajustado pela `V2__auditoria_empresa_gestora_tenant.sql` ampliado pela `V3__cpf_do_usuario.sql` e pela `V4__painel_administrativo.sql`. As decisões estão nos [ADR 0025](../adr/0025-modelo-de-dados-v1.md), [ADR 0026](../adr/0026-roles-e-rls.md) e [ADR 0029](../adr/0029-permissao-por-tela.md), a V3 no [ADR 0056](../adr/0056-v3-cpf-do-usuario.md) e a V4 nos [ADR 0064](../adr/0064-v4-painel-administrativo.md), [0065](../adr/0065-cifragem-das-configuracoes.md), [0067](../adr/0067-catalogo-de-telas-e-auditoria.md) e [0070](../adr/0070-empresa-cliente.md). O Task 8 mapeia estas tabelas em entidades.

```mermaid
erDiagram
  empresa_gestora ||--o{ usuario : "tenant_id"
  empresa_gestora ||--o{ perfil : "tenant_id"
  usuario ||--o{ usuario_perfil : ""
  perfil ||--o{ usuario_perfil : ""
  perfil ||--o{ perfil_tela_permissao : ""
  tela ||--o{ perfil_tela_permissao : "tela_codigo"
  usuario ||--o{ token_usuario : ""
  empresa_gestora ||--o{ empresa_cliente : "tenant_id"
  empresa_gestora ||--o{ configuracao : "tenant_id"
  revinfo ||--o{ empresa_cliente_aud : "rev"
  revinfo ||--o{ configuracao_aud : "rev"
  revinfo ||--o{ tela_aud : "rev"
  revinfo ||--o{ usuario_aud : "rev"
  revinfo ||--o{ perfil_aud : "rev"
  revinfo ||--o{ empresa_gestora_aud : "rev"
  revinfo ||--o{ perfil_tela_permissao_aud : "rev"
  revinfo ||--o{ usuario_perfil_aud : "rev"
```

## Convenções

- `id uuid primary key default uuidv7()`, exceto `tela` (chave `codigo`), `revinfo` (`rev`) e as tabelas de ligação.
- `criado_em` e `atualizado_em` (`timestamptz`) e `versao bigint` (lock otimista do Hibernate) nas tabelas de negócio.
- Toda tabela de negócio tem `tenant_id uuid not null`. Onde há ligação entre tabelas do mesmo tenant, a chave estrangeira é composta `(tenant_id, id)`, para que uma ligação nunca cruze empresas.
- RLS ligado e forçado (`ENABLE` e `FORCE ROW LEVEL SECURITY`) em toda tabela com `tenant_id` e em `empresa_gestora`. Sem `app.tenant_id` nenhuma linha passa.
- Nenhum dado de CPF na V1. O CPF entra na V3 (Task 10), cifrado em coluna ([ADR 0015](../adr/0015-lgpd.md), [ADR 0054](../adr/0054-cpf-criptografado-e-blind-index.md) e [ADR 0056](../adr/0056-v3-cpf-do-usuario.md)). A V2 foi usada pelo gatilho da auditoria da empresa.

## Tabelas

| Tabela | Conteúdo e restrições principais |
|---|---|
| `empresa_gestora` | O `id` é o tenant. `nome`, `cnpj varchar(14)` único (12 caracteres `0-9A-Z` e 2 dígitos, aceita o CNPJ alfanumérico), `plataforma` (só uma `true`, a Titulize), `ativa` (a plataforma é sempre ativa). Desde a V4: `contato_nome`, `contato_email` (minúsculas) e `contato_telefone`, anuláveis. Sem `tenant_id` |
| `usuario` | `tenant_id`, `nome`, `email` único em toda a plataforma e sempre em minúsculas, `senha_hash` (nulo enquanto `CONVIDADO`), `situacao` (`CONVIDADO`, `ATIVO`, `BLOQUEADO`, `INATIVO`; `ATIVO` exige senha). Desde a V3: `cpf_cifrado` (AES-256-GCM, 39 bytes), `cpf_indice` (HMAC-SHA256, 32 bytes, único por tenant quando preenchido) e `cpf_chave_versao`, os três nulos ou os três preenchidos. A aplicação não apaga usuário: inativa |
| `perfil` | `tenant_id`, `nome` (único por empresa, sem diferenciar maiúsculas), `descricao`. Desde a V4: `ativo` (padrão `true`) e `sistema` (padrão `false`; perfil do sistema não muda pela API, [ADR 0066](../adr/0066-regras-de-protecao.md)) |
| `tela` | Catálogo global, sem `tenant_id`. `codigo`, `nome`, `menu`, `ordem`, `somente_plataforma`, `permite_incluir`, `permite_alterar`, `permite_excluir`, `ativa`. Criado só por migração. Auditado em `tela_aud` desde a V4. A aplicação lê tudo e altera apenas `nome`, `menu` e `ordem`, e só com origem na plataforma |
| `perfil_tela_permissao` | Permissão por tela e por ação (`visualizar`, `incluir`, `alterar`, `excluir`) concedida ao perfil. Qualquer ação exige `visualizar`. Um gatilho recusa ação que a tela não permite e tela `somente_plataforma` para perfil de empresa que não é a plataforma |
| `usuario_perfil` | Liga usuário e perfil do mesmo tenant. O usuário herda a união das permissões dos perfis. Não há permissão direta no usuário |
| `token_usuario` | Convite e recuperação de senha. Guarda só o SHA-256 do token (`token_hash bytea`, 32 bytes, único), `finalidade` (`CONVITE` ou `RECUPERACAO_SENHA`), `expira_em` e `usado_em`. Usada desde o Task 10 ([ADR 0051](../adr/0051-tokens-de-convite-e-recuperacao-de-senha.md)): no máximo um token pendente por usuário e finalidade. Não é auditada |
| `empresa_cliente` | V4. Cadastro simples da empresa gestora, sem login. `tenant_id`, `nome`, `cnpj` (14 caracteres `0-9A-Z`, único por tenant), `contato_nome`, `contato_email`, `contato_telefone`, `situacao` (`ATIVA` ou `INATIVA`). Índice em `(tenant_id, lower(nome))`. A aplicação inativa, não exclui ([ADR 0070](../adr/0070-empresa-cliente.md)) |
| `configuracao` | V4. Pares chave e valor por empresa gestora. `chave` (único por tenant, `^[a-z][a-z0-9_.]{1,99}$`), `descricao`, `sensivel`, `valor_texto` (só quando não sensível), `valor_cifrado` (AES-256-GCM, nonce de 12 bytes, texto cifrado e tag de 16 bytes, só quando sensível), `chave_versao` e `valor_versao`. Um check exige um dos dois formatos de valor ([ADR 0065](../adr/0065-cifragem-das-configuracoes.md)) |
| `revinfo` | Revisão do Envers: `rev` (sequence `revinfo_seq`, incremento 50), `revtstmp` (epoch em ms), `usuario_id`, `tenant_id` (efetivo) e `tenant_origem_id` (preenchido quando o admin da plataforma atua em outra empresa) |
| `*_aud` | `empresa_gestora_aud`, `usuario_aud` (sem `senha_hash` e sem colunas de CPF), `perfil_aud`, `perfil_tela_permissao_aud`, `usuario_perfil_aud` e, desde a V4, `empresa_cliente_aud`, `configuracao_aud` (sem `valor_cifrado` e sem `chave_versao`; um check recusa `valor_texto` em linha sensível) e `tela_aud` (chave `codigo`, `tenant_id` preenchido por gatilho a partir da sessão). `rev`, `revtype` (0, 1 ou 2) e as colunas da entidade. A aplicação só faz `SELECT` e `INSERT` |

O catálogo `tela` não é auditado na V1 nem na V2: ele muda por migração, que o `flyway_schema_history` registra. A V4 fecha a pendência do [ADR 0039](../adr/0039-auditoria-do-catalogo-tela.md): `tela_aud` guarda `nome`, `menu` e `ordem` de cada edição feita pela API ([ADR 0067](../adr/0067-catalogo-de-telas-e-auditoria.md)).

**V2 (`V2__auditoria_empresa_gestora_tenant.sql`).** A `empresa_gestora` não tem `tenant_id` (o `id` é o tenant), e a `empresa_gestora_aud.tenant_id` é `NOT NULL`. Um gatilho `BEFORE INSERT` em `empresa_gestora_aud` faz `tenant_id := id`, porque o Envers não consegue preencher a coluna ([ADR 0042](../adr/0042-v2-tenant-da-auditoria-da-empresa.md)). A `revinfo_seq` com incremento 50 e o `revtype smallint` foram conferidos pelo backend com `ddl-auto=validate` contra o schema real ([ADR 0036](../adr/0036-schema-real-nos-testes-do-backend.md)).

## Task 9: sem migração

O Task 9 não muda o schema. O bloqueio por tentativas fica no Valkey ([ADR 0047](../adr/0047-rate-limiting-e-bloqueio-de-conta.md)). As tabelas `perfil_aud`, `perfil_tela_permissao_aud` e `usuario_perfil_aud` já existem, e o backend passa a auditá-las. O backend passa a mapear `usuario.senha_hash` (fora da auditoria). Os grants da V1 bastam.

## Task 10: V3
A `V3__cpf_do_usuario.sql` acrescenta a `usuario` as colunas `cpf_cifrado`, `cpf_indice` e `cpf_chave_versao`, o check `usuario_cpf_ck` e o índice único parcial `usuario_tenant_cpf_indice_uk` em `(tenant_id, cpf_indice)` onde `cpf_indice is not null` ([ADR 0056](../adr/0056-v3-cpf-do-usuario.md)). É só acréscimo: o backend do Task 9 continua compatível. Não há grant novo nem mudança de RLS, e a `usuario_aud` não ganha coluna de CPF. O banco nunca vê o CPF em claro nem as chaves. O backend cifra e calcula o índice ([ADR 0054](../adr/0054-cpf-criptografado-e-blind-index.md)).

## Task 12: V4
A `V4__painel_administrativo.sql` só acrescenta, então o backend do Task 11 continua compatível ([ADR 0064](../adr/0064-v4-painel-administrativo.md)):
- `perfil.ativo` e `perfil.sistema` (com `_aud`) e o contato de `empresa_gestora` (com `_aud` e o check `empresa_gestora_contato_email_ck`).
- Tabelas `empresa_cliente` e `configuracao`, com `tenant_id`, RLS forçado, política `isolamento_tenant` para `boleto_app`, `_aud` e sem `DELETE`.
- `tela_aud` e o gatilho `tela_aud_definir_tenant`. Só a origem plataforma lê e insere nela.
- Quatro telas novas (`PAINEL`, `PERMISSOES`, `EMPRESAS_CLIENTES` e `CONFIGURACOES`) e as permissões do perfil "Administrador da plataforma", que passa a `sistema`. As políticas temporárias `manutencao_v4` que a dona usa para isso existem só dentro da transação ([ADR 0030](../adr/0030-manutencao-de-dados-e-origem-do-tenant.md)).
- Políticas `empresa_ler_plataforma` e `empresa_alterar_plataforma` em `empresa_gestora`: a plataforma, pela origem da sessão, lista e altera todas as empresas gestoras. Cada empresa continua vendo só a própria.
- Privilégios: `SELECT`, `INSERT` e `UPDATE` em `empresa_cliente` e `configuracao`, e `SELECT` e `INSERT` nas `_aud` novas. Nenhum `DELETE` novo.
## Dados da V1

| Dado | Valor |
|---|---|
| Empresa da plataforma | Titulize, `plataforma = true`, UUID fixo `00000000-0000-7000-8000-000000000001`. O CNPJ é de teste e configurável (variável `FLYWAY_PLACEHOLDERS_TITULIZE_CNPJ`, aplicada a cada execução pelo `afterMigrate`) |
| Telas | `USUARIOS`, `PERFIS`, `EMPRESA_GESTORA` e `AUDITORIA` (menu Administração), `PLATAFORMA_EMPRESAS` e `TELAS` (menu Plataforma, `somente_plataforma`). A V4 acrescenta `PAINEL` (menu Início), `PERMISSOES`, `EMPRESAS_CLIENTES` e `CONFIGURACOES` (Administração) |
| Perfil | `Administrador da plataforma`, na Titulize, com todas as telas e todas as ações que cada tela permite (as quatro telas da V4 entram nele na própria V4). O admin inicial do Task 9 recebe este perfil. O perfil `Administrador da empresa` não é semeado: nasce no provisionamento de cada empresa nova ([ADR 0068](../adr/0068-provisionamento-de-empresa-gestora.md)) |
| Usuários | Nenhum |

"Assumir empresa" (a barra do admin) é a ação `visualizar` da tela `PLATAFORMA_EMPRESAS`. O banco só deixa conceder essa tela a perfis da Titulize.

## Funções e papéis

| Objeto | Uso |
|---|---|
| `tenant_atual()`, `tenant_origem_atual()` | Leem `app.tenant_id` e `app.tenant_origem_id` (nulo se vazio) |
| `eh_plataforma(uuid)` | Diz se a empresa é a da plataforma |
| `resolver_tenant_por_email(text)`, `resolver_tenant_por_token(bytea)` | Resolvem o tenant antes do login. Devolvem só o `tenant_id`. O token só vale se não expirou e não foi usado |
| `buscar_empresas_gestoras(termo, limite)` | Busca para a barra do admin. Só devolve linhas com origem na plataforma |
| `boleto_owner`, `boleto_app`, `boleto_funcoes` | Dona dos objetos, role do backend (só DML, sem `BYPASSRLS`) e dona das funções `SECURITY DEFINER` |

## Dados pessoais (LGPD)

Os campos pessoais do schema (`usuario.nome`, `usuario.email`, `usuario.senha_hash`, as colunas de CPF, `usuario_aud` e `token_usuario.token_hash`) estão no [Inventário LGPD](./inventario-lgpd.md), com finalidade, proteção, retenção e acesso. O Task 17 completa o inventário. A V4 acrescenta o contato de empresa (nome, e-mail e telefone) e o valor sensível das configurações, que fica cifrado e fora da auditoria.
