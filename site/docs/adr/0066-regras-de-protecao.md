---
title: 'ADR 0066: Regras de proteção do painel'
---

# ADR 0066: Regras de proteção do painel

- **Status:** Aceito
- **Data:** 2026-12-16

## Contexto

Com a API do painel, um administrador pode se trancar para fora do sistema (bloquear o último administrador, trocar o próprio perfil) ou quebrar o acesso de outros usuários (inativar um perfil em uso). As regras abaixo impedem isso no servidor, sem depender da tela.

## Decisão

| Regra | Comportamento | Erro |
|---|---|---|
| **Último administrador** | Cada tenant mantém ao menos 1 usuário `ATIVO` com um perfil `sistema` ativo. Bloquear, inativar ou retirar o perfil `sistema` do último dá erro. A contagem usa `select ... for update` nos perfis do sistema, para não falhar em corrida | 409 `ULTIMO_ADMINISTRADOR` |
| **Auto-ação** | Ninguém bloqueia, inativa nem troca os próprios perfis. Para a plataforma que assumiu uma empresa, vale o usuário do JWT (`sub`) | 409 `AUTOACAO_PROIBIDA` |
| **Perfil do sistema** | "Administrador da plataforma" e "Administrador da empresa" não mudam de nome, não inativam e não têm a matriz alterada pela API. Telas novas chegam a eles por migração | 409 `PERFIL_DO_SISTEMA` |
| **Perfil em uso** | Inativar um perfil com usuário `ATIVO`, `CONVIDADO` ou `BLOQUEADO` vinculado dá erro. Perfil inativo não pode ser atribuído | 409 `PERFIL_EM_USO` (e 409 `CONFLITO` na atribuição) |
| **Atribuição de perfis** | Troca em bloco (`PUT /usuarios/{id}/perfis`). Perfil de outro tenant não existe para quem pede (RLS) | 404 |
| **Matriz de permissões** | Validada antes do banco: tela existente e ativa, ação aceita pela tela, `incluir`, `alterar` e `excluir` exigem `visualizar`, tela exclusiva da plataforma só em perfil da plataforma, sem tela repetida. O gatilho do banco é a segunda barreira | 400 `VALIDACAO` |
| **Quem edita o quê** | A empresa edita o próprio nome e contato (`EMPRESA_GESTORA:ALTERAR`). CNPJ e situação da empresa só a plataforma (`PLATAFORMA_EMPRESAS:ALTERAR`). A plataforma não inativa a si mesma. O catálogo `tela` só a plataforma edita | 403 ou 409 |
| **E-mail e CPF** | Não mudam pela API (identidade de login e índice cego) | |
| **Nome do perfil** | Único por empresa, sem diferenciar maiúsculas | 409 `CONFLITO` |

**Situação do usuário.** Transições aceitas:

| De | Para | Ação |
|---|---|---|
| `ATIVO` | `BLOQUEADO` | `bloquear` |
| `BLOQUEADO` | `ATIVO` | `desbloquear` |
| `ATIVO`, `BLOQUEADO`, `CONVIDADO` | `INATIVO` | `inativar` |
| `INATIVO` | `ATIVO` se tem senha, senão `CONVIDADO` | `reativar` (no segundo caso, reenvie o convite) |

Qualquer outra transição dá 409 `CONFLITO`. O `AutenticacaoJwtConverter` lê a situação e as permissões a cada requisição ([ADR 0048](./0048-permissoes-por-anotacao-e-assumir-empresa.md)), então bloquear, inativar e trocar perfil valem na requisição seguinte, mesmo com o token ainda válido.

**Sem exclusão física (`store_data_at_delete`).** A API nunca exclui `Usuario` nem `EmpresaGestora`, nem as tabelas novas. `boleto_app` não tem `DELETE` nelas. Prova: `SemExclusaoFisicaIT` (nenhuma rota `DELETE`, `boleto_app` sem `DELETE` e exclusão negada com SQLState `42501`) e a regra ArchUnit `semExclusaoFisicaDeUsuarioEEmpresa`. Como não há exclusão, o teste de `store_data_at_delete` do Envers para essas entidades não se aplica.

**Ações e permissões.** Inativar usa a ação `EXCLUIR` da tela. Bloquear, desbloquear e reativar usam `ALTERAR`.

## Consequências

- Quatro códigos novos no [catálogo de erros](../arquitetura/erros-da-api.md): `ULTIMO_ADMINISTRADOR`, `AUTOACAO_PROIBIDA`, `PERFIL_EM_USO` e `PERFIL_DO_SISTEMA`, todos 409.
- Reativar uma empresa inativada por falha de provisionamento não recria o administrador ([ADR 0068](./0068-provisionamento-de-empresa-gestora.md)).
- Um administrador que precise ser retirado do último posto precisa antes de outro administrador ativo.
