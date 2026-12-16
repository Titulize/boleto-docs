---
sidebar_position: 6
title: Erros da API
---

# Erros da API

Toda resposta de erro da API usa Problem Details ([RFC 9457](https://www.rfc-editor.org/rfc/rfc9457)), com `Content-Type: application/problem+json`. Decisão no [ADR 0040](../adr/0040-problem-details-e-catalogo-de-erros.md). O campo `type` de cada erro aponta para a seção do código nesta página.

## Formato

Exemplo ilustrativo (os valores são de exemplo):

```json
{
  "type": "https://titulize.github.io/boleto-docs/arquitetura/erros-da-api#validacao",
  "title": "Dados inválidos",
  "status": 400,
  "detail": "Um ou mais campos são inválidos.",
  "codigo": "VALIDACAO",
  "traceId": "3f2a9c1e5b7d4a60918c2e4f6a8b0d12",
  "erros": [{ "campo": "email", "mensagem": "deve ser um endereço de e-mail válido" }]
}
```

| Campo | Significado |
|---|---|
| `type` | URL desta página com a âncora do código, em minúsculas (base em `boleto.erros.tipo-base`) |
| `title` | Título fixo do código |
| `status` | Status HTTP |
| `detail` | Texto para a pessoa. Nunca traz a mensagem do banco nem a causa interna |
| `codigo` | Código estável. O cliente trata o erro por ele, não pelo texto |
| `traceId` | Identificador da requisição, o mesmo do cabeçalho `X-Trace-Id` e dos logs ([ADR 0041](../adr/0041-logs-json-com-traceid.md)). Informe-o ao suporte |
| `erros` | Só em `VALIDACAO`: lista de `campo` e `mensagem`, sem o valor enviado |

O servidor gera o `traceId`. O cabeçalho `X-Trace-Id` enviado pelo cliente é ignorado.

## Catálogo

| Código | Status | Quando |
|---|---|---|
| [`VALIDACAO`](#validacao) | 400 | Corpo com campo inválido |
| [`REQUISICAO_INVALIDA`](#requisicao_invalida) | 400 | Requisição malformada ou erro de protocolo (por exemplo 405 e 415) |
| [`NAO_ENCONTRADO`](#nao_encontrado) | 404 | Recurso inexistente (ou de outro tenant) |
| [`CONFLITO`](#conflito) | 409 | Violação de unicidade |
| [`VERSAO_DESATUALIZADA`](#versao_desatualizada) | 409 | O registro mudou desde a leitura (bloqueio otimista) |
| [`ULTIMO_ADMINISTRADOR`](#ultimo_administrador) | 409 | A operação deixaria a empresa sem administrador ativo |
| [`AUTOACAO_PROIBIDA`](#autoacao_proibida) | 409 | O usuário tentou bloquear, inativar ou trocar os perfis de si mesmo |
| [`PERFIL_EM_USO`](#perfil_em_uso) | 409 | Inativar um perfil que ainda está com usuários |
| [`PERFIL_DO_SISTEMA`](#perfil_do_sistema) | 409 | Editar, inativar ou mudar as permissões de um perfil do sistema |
| [`NAO_AUTENTICADO`](#nao_autenticado) | 401 | Sem token Bearer válido |
| [`CREDENCIAIS_INVALIDAS`](#credenciais_invalidas) | 401 | Login recusado |
| [`TOKEN_INVALIDO`](#token_invalido) | 401 | Token expirado, adulterado ou de sessão revogada |
| [`REFRESH_REUTILIZADO`](#refresh_reutilizado) | 401 | Refresh token já usado; a sessão foi revogada |
| [`TOKEN_SENHA_INVALIDO`](#token_senha_invalido) | 400 | Link de convite ou de recuperação de senha inválido, expirado ou já usado |
| [`SENHA_FRACA`](#senha_fraca) | 400 | A senha escolhida não cumpre a política de senha |
| [`SEM_PERMISSAO`](#sem_permissao) | 403 | Usuário autenticado sem a permissão da rota |
| [`LIMITE_EXCEDIDO`](#limite_excedido) | 429 | Limite de requisições ou bloqueio por tentativas de login |
| [`SERVIDOR_INDISPONIVEL`](#servidor_indisponivel) | 503 | Dependência necessária fora do ar (Valkey) |
| [`ERRO_INTERNO`](#erro_interno) | 500 | Falha inesperada |

Os sete códigos de autenticação e permissão vêm do Task 9 e os dois de senha vêm do Task 10 ([Autenticação e autorização](./autenticacao.md)). Os quatro códigos de proteção (`ULTIMO_ADMINISTRADOR`, `AUTOACAO_PROIBIDA`, `PERFIL_EM_USO` e `PERFIL_DO_SISTEMA`) vêm do Task 12 ([ADR 0066](../adr/0066-regras-de-protecao.md)).

### VALIDACAO {#validacao}

Um ou mais campos não passaram na validação. A lista `erros` diz quais. Corrija os campos e envie de novo. As mensagens saem em português ("não deve ser nulo"), porque o backend fixa o idioma `pt-BR`.

Também dão `VALIDACAO`, sem a lista `erros` e com o `detail` dizendo o problema, os erros de parâmetro de lista e de regra sobre o corpo ([ADR 0063](../adr/0063-paginacao-filtros-e-ordenacao.md)):

| Situação | `detail` (exemplo) |
|---|---|
| `pagina` negativa | O parâmetro 'pagina' não pode ser negativo. |
| `tamanho` fora de 1 a 100 | O parâmetro 'tamanho' deve estar entre 1 e 100. |
| `ordenar` com campo fora da lista | Não é possível ordenar por 'x'. Campos aceitos: criadoEm, email, nome, situacao. |
| `ordenar` mal formado | O parâmetro 'ordenar' deve ter o formato campo,asc ou campo,desc. |
| `situacao` desconhecida | Situação inválida. Valores aceitos: ATIVO, INATIVO. |
| CNPJ com dígito verificador errado | CNPJ inválido. |
| Tela exclusiva da plataforma na matriz de uma empresa comum | A tela X é exclusiva da plataforma e não vale para esta empresa. |
| `incluir`, `alterar` ou `excluir` sem `visualizar` | Na tela X, incluir, alterar e excluir exigem visualizar. |

### REQUISICAO_INVALIDA {#requisicao_invalida}

A requisição não pôde ser interpretada: corpo ilegível, método não permitido (405), tipo de conteúdo não suportado (415) ou outro erro de protocolo. O `detail` é fixo, em português, e nunca repete o valor enviado ([ADR 0060](../adr/0060-erros-do-spring-em-portugues.md)). O `title` é "Requisição inválida" (o título do código no catálogo).

| Situação | Status | `detail` |
|---|---|---|
| Corpo ilegível ou JSON malformado | 400 | O corpo da requisição está malformado ou ilegível. |
| Parâmetro com tipo errado | 400 | O valor do parâmetro informado é inválido. |
| Parâmetro obrigatório ausente | 400 | Falta um parâmetro obrigatório da requisição. |
| Parte, cabeçalho ou variável de caminho ausente | 400 | A requisição está incompleta ou malformada. |
| Método HTTP não permitido (mantém `Allow`) | 405 | O método HTTP usado não é permitido neste endereço. |
| Tipo de conteúdo não suportado (mantém `Accept`) | 415 | O tipo de conteúdo enviado não é suportado. |
| Tipo de conteúdo pedido que o servidor não produz | 406 | O servidor não produz o tipo de conteúdo pedido. |
| Rota inexistente (com autenticação) | 404 | Recurso não encontrado. |
| Outra exceção do Spring ainda não listada | status do Spring | Não foi possível processar a requisição. |
| Erro 5xx herdado do Spring | 5xx | Ocorreu um erro inesperado. Informe o traceId. |

Sem token, rota inexistente e método errado em rota protegida respondem 401 `NAO_AUTENTICADO`, porque o Spring Security age antes do MVC.

### NAO_ENCONTRADO {#nao_encontrado}

O recurso não existe para o tenant do usuário. O `detail` de uma rota inexistente é fixo: "Recurso não encontrado." ([ADR 0060](../adr/0060-erros-do-spring-em-portugues.md)). A busca sempre acontece dentro do tenant do contexto ([ADR 0037](../adr/0037-contexto-de-tenant-por-transacao.md)).

### CONFLITO {#conflito}

Já existe um registro com os mesmos dados (violação de unicidade), ou a transição pedida não vale para a situação atual (por exemplo, inativar o que já está inativo). No painel, também dão `CONFLITO`: nome de perfil repetido, CNPJ repetido na mesma empresa gestora ou empresa cliente, chave de configuração repetida, inativar a empresa da plataforma e atribuir perfil inativo. Cada um tem texto próprio. Na violação de unicidade o texto é fixo: "Já existe um registro com os mesmos dados." No cadastro de usuário, e-mail ou CPF repetido e reenvio de convite para usuário que não é `CONVIDADO` também dão 409, com texto próprio e sem o valor em conflito. A API não devolve o valor em conflito, porque ele pode ser um dado pessoal, como o e-mail.

### VERSAO_DESATUALIZADA {#versao_desatualizada}

Outra operação alterou o registro depois da leitura. Recarregue o registro e refaça a alteração.

### ULTIMO_ADMINISTRADOR {#ultimo_administrador}

A operação deixaria a empresa sem nenhum usuário ativo com perfil do sistema. Bloquear, inativar ou retirar o perfil do sistema do último administrador dá este erro. Defina outro administrador antes. O `detail` é "A empresa precisa de ao menos um administrador ativo. Defina outro antes.".

### AUTOACAO_PROIBIDA {#autoacao_proibida}

Ninguém bloqueia, inativa nem troca os próprios perfis. Peça a outro administrador. Para a plataforma que assumiu uma empresa, vale o usuário do token. O `detail` diz a ação, como "Você não pode trocar os perfis do seu próprio usuário.".

### PERFIL_EM_USO {#perfil_em_uso}

O perfil está atribuído a usuário `ATIVO`, `CONVIDADO` ou `BLOQUEADO`. Troque os perfis desses usuários e tente de novo. O `detail` traz a quantidade de usuários.

### PERFIL_DO_SISTEMA {#perfil_do_sistema}

"Administrador da plataforma" e "Administrador da empresa" são perfis do sistema: a API não os renomeia, não os inativa e não muda as permissões deles. Telas novas chegam a eles por migração.

### ERRO_INTERNO {#erro_interno}

Falha inesperada no servidor. O `detail` é fixo e não traz a causa. Informe o `traceId`: o log do servidor registra a classe da exceção com esse identificador. Uma exceção é o provisionamento de empresa: se o primeiro acesso falha depois de a empresa ser criada, o `detail` diz que a empresa ficou inativa ([ADR 0068](../adr/0068-provisionamento-de-empresa-gestora.md)).

### NAO_AUTENTICADO {#nao_autenticado}

A requisição não trouxe um token Bearer válido. Faça login ou renove o token.

### CREDENCIAIS_INVALIDAS {#credenciais_invalidas}

E-mail ou senha incorretos. A resposta é a mesma para e-mail inexistente, senha errada e usuário inativo ou bloqueado, para não revelar quais e-mails existem.

### TOKEN_INVALIDO {#token_invalido}

O token expirou, foi adulterado, tem emissor ou audiência errados, ou pertence a uma sessão revogada (logout, reuso de refresh ou fim da sessão diária). Renove com o refresh ou faça login.

### REFRESH_REUTILIZADO {#refresh_reutilizado}

O refresh token já tinha sido usado. O backend entende como possível roubo e revoga a sessão inteira. Faça login de novo.

### TOKEN_SENHA_INVALIDO {#token_senha_invalido}
O link do convite ou da recuperação de senha não vale: o token não existe, expirou (72 horas no convite, 30 minutos na recuperação), já foi usado ou pertence a um usuário que não pode usá-lo naquele momento. A resposta é a mesma nos quatro casos, para não revelar nada. O `detail` é "Link inválido ou expirado. Peça um novo.". Peça um novo convite ao administrador ou use "esqueci minha senha" ([ADR 0051](../adr/0051-tokens-de-convite-e-recuperacao-de-senha.md)).

### SENHA_FRACA {#senha_fraca}
A senha não cumpre a política: de 12 a 128 caracteres, pelo menos 6 caracteres diferentes, sem sequência simples, fora da lista de senhas comuns e sem conter o nome completo nem a parte local do e-mail (antes do `@`, quando tem 4 caracteres ou mais). O `detail` diz a regra violada e nunca traz a senha. O token não é consumido: envie de novo com outra senha ([ADR 0052](../adr/0052-politica-de-senha.md)).

### SEM_PERMISSAO {#sem_permissao}

O usuário está autenticado, mas seus perfis não dão a ação na tela que a rota exige.

### LIMITE_EXCEDIDO {#limite_excedido}

Limite por IP ou por e-mail excedido, ou conta bloqueada por 5 senhas erradas. O cabeçalho `Retry-After` diz quantos segundos esperar.

### SERVIDOR_INDISPONIVEL {#servidor_indisponivel}

O Valkey, necessário para validar a sessão, está inacessível. O backend recusa a requisição em vez de aceitar um token sem conferir. Tente de novo em instantes.

## Como acrescentar um código

1. Acrescente o valor no `CodigoErro` do backend, com o status e o título.
2. Acrescente uma seção com a âncora em minúsculas nesta página (`### CODIGO {#codigo}`) e uma linha no catálogo. O `type` aponta para ela.
3. Cubra o código com um teste no `ProblemDetailsTest`.
