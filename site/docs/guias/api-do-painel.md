---
sidebar_position: 8
title: API do painel administrativo
---

# API do painel administrativo

Guia de uso da API que o painel consome (Task 12): endpoints por área, a permissão de cada um, o formato de lista e de erro, e como testar tudo pelo Swagger. As decisões estão nos [ADR 0062](../adr/0062-versionamento-da-api.md) a [0070](../adr/0070-empresa-cliente.md). Os erros estão em [Erros da API](../arquitetura/erros-da-api.md).

## Regras gerais

- **Sem prefixo de versão.** Os caminhos estão na raiz (`/usuarios`, `/perfis`, ...) ([ADR 0062](../adr/0062-versionamento-da-api.md)).
- **Autenticação.** Todo endpoint, menos `/auth/login`, `/auth/refresh`, `/auth/definir-senha` e `/auth/esqueci-senha`, exige `Authorization: Bearer <accessToken>`.
- **Tenant só pelo token.** Nenhum endpoint aceita `tenantId` no corpo, na URL ou em cabeçalho. A empresa vem do JWT. Um registro de outra empresa responde 404, como se não existisse.
- **Permissão por tela e ação.** Cada endpoint exige `TELA:AÇÃO` (por exemplo `USUARIOS:ALTERAR`). Sem a permissão a resposta é 403 `SEM_PERMISSAO`. A permissão é lida do banco a cada requisição, então uma mudança de perfil, um bloqueio ou uma inativação valem na chamada seguinte.
- **Lista paginada.** `pagina` (base 0), `tamanho` (1 a 100, padrão 20), `ordenar=campo,asc|desc`, `q` e filtros. A resposta traz `conteudo`, `pagina`, `tamanho`, `totalElementos` e `totalPaginas` ([ADR 0063](../adr/0063-paginacao-filtros-e-ordenacao.md)).
- **Edição com versão.** Os `PUT` aceitam `versao`, lida antes. Se o registro mudou, a resposta é 409 `VERSAO_DESATUALIZADA`.
- **Nada é excluído.** Não existe `DELETE`. Registros saem de uso por `inativar`, e voltam por `reativar`.
- **Erros** em Problem Details, em português, com `codigo` estável e `traceId`.

## Endpoints por área

A coluna "Permissão" mostra a tela e a ação. As listas aceitam `pagina`, `tamanho` e `ordenar`.

### Autenticação (já existia)

| Método e caminho | Permissão | O que faz |
|---|---|---|
| `POST /auth/login`, `/auth/refresh` | pública | Entra e renova a sessão |
| `POST /auth/logout`, `GET /auth/me` | autenticado | Sai e mostra usuário, perfis e permissões |
| `POST /auth/assumir-empresa` | `PLATAFORMA_EMPRESAS:VISUALIZAR` | A plataforma passa a atuar em outra empresa |
| `POST /auth/definir-senha`, `/auth/esqueci-senha` | pública | Convite e recuperação de senha |

### Usuários

Ordenar por `nome`, `email`, `situacao` ou `criadoEm` (padrão `nome`). Filtros: `q` (nome ou e-mail), `situacao` (`CONVIDADO`, `ATIVO`, `BLOQUEADO`, `INATIVO`) e `perfilId`.

| Método e caminho | Permissão | O que faz |
|---|---|---|
| `GET /usuarios` | `USUARIOS:VISUALIZAR` | Lista com filtro e página |
| `GET /usuarios/{id}` | `USUARIOS:VISUALIZAR` | Detalhe com perfis e CPF mascarado |
| `POST /usuarios` | `USUARIOS:INCLUIR` | Cadastra e convida (já existia) |
| `PUT /usuarios/{id}` | `USUARIOS:ALTERAR` | Edita o nome (com `versao`). E-mail e CPF não mudam |
| `POST /usuarios/{id}/convite` | `USUARIOS:ALTERAR` | Reenvia o convite (já existia) |
| `POST /usuarios/{id}/bloquear` e `/desbloquear` | `USUARIOS:ALTERAR` | `ATIVO` e `BLOQUEADO` |
| `POST /usuarios/{id}/inativar` | `USUARIOS:EXCLUIR` | Passa a `INATIVO` |
| `POST /usuarios/{id}/reativar` | `USUARIOS:ALTERAR` | Volta a `ATIVO`, ou a `CONVIDADO` se nunca definiu senha |
| `PUT /usuarios/{id}/perfis` | `USUARIOS:ALTERAR` | Troca todos os perfis do usuário (`perfilIds`) |

### Perfis

Ordenar por `nome`, `criadoEm` ou `atualizadoEm`. Filtros: `q` (nome) e `situacao` (`ATIVO` ou `INATIVO`).

| Método e caminho | Permissão | O que faz |
|---|---|---|
| `GET /perfis`, `GET /perfis/{id}` | `PERFIS:VISUALIZAR` | Lista e detalha |
| `POST /perfis` | `PERFIS:INCLUIR` | Cria (nome único na empresa) |
| `PUT /perfis/{id}` | `PERFIS:ALTERAR` | Edita nome e descrição |
| `POST /perfis/{id}/inativar` | `PERFIS:EXCLUIR` | Inativa, se nenhum usuário em uso o tem |
| `POST /perfis/{id}/reativar` | `PERFIS:ALTERAR` | Reativa |

### Permissões por tela e ação

| Método e caminho | Permissão | O que faz |
|---|---|---|
| `GET /perfis/{id}/permissoes` | `PERMISSOES:VISUALIZAR` | Lê a matriz do perfil |
| `PUT /perfis/{id}/permissoes` | `PERMISSOES:ALTERAR` | Substitui a matriz inteira |
| `GET /permissoes/telas` | `PERMISSOES:VISUALIZAR` | Telas que a empresa pode dar a um perfil, com as ações que cada uma aceita |

Corpo do `PUT`: lista de `{ "tela", "visualizar", "incluir", "alterar", "excluir" }`. Tela fora da lista fica sem acesso. `incluir`, `alterar` e `excluir` exigem `visualizar`, e a tela precisa aceitar a ação. Tela exclusiva da plataforma só vale em perfil da plataforma.

### Telas e menu

| Método e caminho | Permissão | O que faz |
|---|---|---|
| `GET /telas` | `TELAS:VISUALIZAR` | Lista o catálogo |
| `PUT /telas/{codigo}` | `TELAS:ALTERAR` | Muda `nome`, `menu` e `ordem` (0 a 9999). Só a plataforma. Não há `POST` nem `DELETE`: tela nova entra por migração |
| `GET /menu` | `PAINEL:VISUALIZAR` | Telas em que o usuário pode visualizar, agrupadas por menu e em ordem |

### Empresa gestora (a própria empresa)

| Método e caminho | Permissão | O que faz |
|---|---|---|
| `GET /empresa-gestora` | `EMPRESA_GESTORA:VISUALIZAR` | Dados da empresa do token |
| `PUT /empresa-gestora` | `EMPRESA_GESTORA:ALTERAR` | Edita nome e contato (`versao`). CNPJ e situação não mudam aqui |

### Plataforma (empresas gestoras)

Só a plataforma (Titulize). Ordenar por `nome`, `cnpj` ou `criadoEm`. Filtros: `q` (nome ou CNPJ) e `ativa`.

| Método e caminho | Permissão | O que faz |
|---|---|---|
| `GET /plataforma/empresas`, `GET /plataforma/empresas/{id}` | `PLATAFORMA_EMPRESAS:VISUALIZAR` | Lista e detalha |
| `POST /plataforma/empresas` | `PLATAFORMA_EMPRESAS:INCLUIR` | Cria a empresa, o perfil "Administrador da empresa" e convida o primeiro administrador (`administrador.nome` e `administrador.email`) |
| `PUT /plataforma/empresas/{id}` | `PLATAFORMA_EMPRESAS:ALTERAR` | Edita nome, CNPJ e contato |
| `POST /plataforma/empresas/{id}/inativar` e `/reativar` | `PLATAFORMA_EMPRESAS:ALTERAR` | Muda a situação. A plataforma não se inativa |

### Empresas clientes

Ordenar por `nome`, `cnpj` ou `criadoEm`. Filtros: `q` (nome ou CNPJ) e `situacao` (`ATIVA` ou `INATIVA`).

| Método e caminho | Permissão | O que faz |
|---|---|---|
| `GET /empresas-clientes`, `GET /empresas-clientes/{id}` | `EMPRESAS_CLIENTES:VISUALIZAR` | Lista e detalha |
| `POST /empresas-clientes` | `EMPRESAS_CLIENTES:INCLUIR` | Cria. CNPJ numérico ou alfanumérico, com ou sem pontuação, único na empresa |
| `PUT /empresas-clientes/{id}` | `EMPRESAS_CLIENTES:ALTERAR` | Edita (o corpo leva o `cnpj` e a `versao`) |
| `POST /empresas-clientes/{id}/inativar` | `EMPRESAS_CLIENTES:EXCLUIR` | Inativa |
| `POST /empresas-clientes/{id}/reativar` | `EMPRESAS_CLIENTES:ALTERAR` | Reativa |

### Configurações

Ordenar por `chave` ou `criadoEm`. Filtros: `q` (chave) e `sensivel`. A chave usa minúsculas, números, `_` e `.`, começa com letra e tem de 2 a 100 caracteres.

| Método e caminho | Permissão | O que faz |
|---|---|---|
| `GET /configuracoes`, `GET /configuracoes/{chave}` | `CONFIGURACOES:VISUALIZAR` | Lista e detalha. Valor sensível vem como `********` e `mascarado=true` |
| `POST /configuracoes` | `CONFIGURACOES:INCLUIR` | Cria (`chave`, `valor`, `sensivel`, `descricao`) |
| `PUT /configuracoes/{chave}` | `CONFIGURACOES:ALTERAR` | Troca `valor` e `descricao` (`versao`). `chave` e `sensivel` não mudam |

O valor sensível é cifrado no banco e **nunca** volta pela API ([ADR 0065](../adr/0065-cifragem-das-configuracoes.md)). Não existe endpoint para revelá-lo.

## Perfis que já existem

| Perfil | Onde nasce | Acesso |
|---|---|---|
| Administrador da plataforma | V4 (Titulize) | Todas as telas e ações que cada tela permite |
| Administrador da empresa | Provisionamento de cada empresa nova | Todas as telas, menos as exclusivas da plataforma (`PLATAFORMA_EMPRESAS` e `TELAS`) |

Os dois são perfis do sistema: a API não os renomeia, não os inativa e não muda a matriz deles.

## Regras de proteção

Resumo (a lista completa está no [ADR 0066](../adr/0066-regras-de-protecao.md)):

- O tenant sempre mantém ao menos um administrador ativo (409 `ULTIMO_ADMINISTRADOR`).
- Ninguém bloqueia, inativa nem troca os próprios perfis (409 `AUTOACAO_PROIBIDA`).
- Perfil do sistema é fixo (409 `PERFIL_DO_SISTEMA`). Perfil em uso não inativa (409 `PERFIL_EM_USO`).
- Perfil inativo não é atribuído a usuário.

## Testar pelo Swagger

1. Suba o ambiente: `docker compose up -d --build` (o Compose liga o Swagger só em desenvolvimento). O backend responde em `http://localhost:8080`.
2. Abra `http://localhost:8080/swagger-ui/index.html`. O JSON do OpenAPI fica em `http://localhost:8080/v3/api-docs`.
3. Em **Autenticação**, chame `POST /auth/login` com o administrador inicial (`admin@boleto.test` e a senha de dev do `docker-compose.yml`) e copie o `accessToken`.
4. Clique em **Authorize** (cadeado), cole só o token e confirme. O Swagger passa a enviar `Authorization: Bearer ...`.
5. Para atuar numa empresa, chame `POST /plataforma/empresas` com os dados da empresa e do administrador. O e-mail do convite chega ao Mailpit (`http://localhost:8025`). Defina a senha por `POST /auth/definir-senha` e entre com essa conta para testar como administrador da empresa. A plataforma também pode usar `POST /auth/assumir-empresa`.
6. Cada operação mostra, na descrição, a permissão que exige. Teste uma operação sem a permissão para ver o 403 em português.
7. O token vale por pouco tempo. Se aparecer 401 `TOKEN_INVALIDO`, renove com `POST /auth/refresh` ou entre de novo.

Os dados de teste e senhas de dev ficam só na sua máquina e não entram no repositório.

## Variáveis do backend para este guia

O Compose já define tudo o que o painel precisa. Fora dele, o backend exige as chaves das configurações (`BOLETO_CONFIG_CHAVES_<versão>` e `BOLETO_CONFIG_VERSAO_ATUAL`) além das chaves do CPF. Veja [Chaves de CPF e de configurações](./chaves-de-cpf.md).
