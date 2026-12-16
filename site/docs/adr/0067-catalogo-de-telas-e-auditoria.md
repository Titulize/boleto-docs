---
title: 'ADR 0067: Catálogo de telas, auditoria da tela e telas novas'
---

# ADR 0067: Catálogo de telas, auditoria da tela e telas novas

- **Status:** Aceito
- **Data:** 2026-12-16

## Contexto

O [ADR 0039](./0039-auditoria-do-catalogo-tela.md) decidiu auditar nome, menu e ordem do catálogo `tela` quando a API de edição existisse, e deixou a pendência para a tarefa do cadastro de telas. O brief do Task 12 pede também as telas do painel que o seed da V1 não tem. A V1 criou `USUARIOS`, `PERFIS`, `EMPRESA_GESTORA`, `AUDITORIA`, `PLATAFORMA_EMPRESAS` e `TELAS`.

## Decisão

**Auditoria da tela.** A V4 cria `tela_aud` e um gatilho `BEFORE INSERT` que grava `tenant_id` a partir de `app.tenant_id` da sessão (mesmo padrão da V2). Sem tenant na sessão, o `NOT NULL` recusa a gravação. A auditoria do catálogo é da plataforma: só a origem plataforma lê e insere em `tela_aud` (RLS forçado). A entidade `Tela` é `@Audited`, sem `@TenantId`, e fica no módulo `usuarios`, junto das permissões, para não criar módulo novo nem ciclo.

**Catálogo pela API.** `GET /telas` e `PUT /telas/{codigo}` (só `nome`, `menu` e `ordem`, de 0 a 9999). Não há `POST` nem `DELETE`: tela nova entra por migração. Só a plataforma edita (a tela `TELAS` é exclusiva dela, e o serviço confere a origem). `GET /menu` devolve, agrupadas por `menu` e ordenadas, as telas em que o usuário tem `visualizar`. O frontend monta a navegação a partir dele.

**Telas novas (V4).** `PAINEL`, `PERMISSOES`, `EMPRESAS_CLIENTES` e `CONFIGURACOES`, sem duplicar as seis da V1.

| Menu | Tela | Ordem | Ações que a tela permite |
|---|---|---|---|
| Início | `PAINEL` | 5 | só visualizar |
| Administração | `USUARIOS` | 10 | (V1) |
| Administração | `PERFIS` | 20 | (V1) |
| Administração | `PERMISSOES` | 25 | visualizar e alterar |
| Administração | `EMPRESA_GESTORA` | 30 | (V1) |
| Administração | `EMPRESAS_CLIENTES` | 35 | todas |
| Administração | `CONFIGURACOES` | 36 | incluir e alterar (não há exclusão) |
| Administração | `AUDITORIA` | 40 | (V1) |
| Plataforma | `PLATAFORMA_EMPRESAS` | 80 | (V1) |
| Plataforma | `TELAS` | 90 | (V1) |

O perfil "Administrador da plataforma" recebe as quatro telas novas na V4, com todas as ações que cada tela permite, e passa a ser `sistema`.

**Perfil "Administrador da empresa".** Não é semeado na V4: uma migração não alcança as empresas criadas depois dela. O perfil nasce no provisionamento de cada empresa nova, com todas as telas que não são exclusivas da plataforma ([ADR 0068](./0068-provisionamento-de-empresa-gestora.md)).

## Consequências

- A pendência do Task 8 (ADR 0039) está fechada: `tela_aud` existe e a edição é auditada com o tenant da revisão.
- Uma tela nova no futuro exige migração que a insira e que dê a permissão aos perfis do sistema existentes. O perfil "Administrador da empresa" de cada empresa já criada precisa dessa migração para enxergá-la.
- Reorganizar o menu é dado, não código: muda pela API, e a mudança fica na `tela_aud`.
