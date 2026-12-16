---
title: 'ADR 0069: OpenAPI do painel'
---

# ADR 0069: OpenAPI do painel

- **Status:** Aceito
- **Data:** 2026-12-16

## Contexto

O cliente do frontend é gerado do OpenAPI no Task 13, e o administrador testa a API pelo Swagger. A documentação precisa ter nomes estáveis, textos em português e dizer qual permissão cada operação exige. O springdoc 3.2.0 já está no `versions.toml`, e `/v3/api-docs` e `/swagger-ui` ficam desligados por padrão (o Compose liga os dois, só em desenvolvimento).

## Decisão

- **Tags por área**, na ordem: Autenticação, Usuários, Perfis, Permissões, Telas e menu, Empresa gestora, Plataforma, Empresas clientes e Configurações (`OpenApiConfig`). O esquema `bearerAuth` (JWT) é o padrão das operações, e os endpoints públicos de `/auth` o dispensam.
- **`operationId` explícito e estável** em cada operação (`listarUsuarios`, `criarPerfil` e assim por diante). O gerador de cliente usa esses nomes, então renomear um deles é mudança de contrato. Os nomes não se repetem.
- **Permissão na descrição.** Cada operação escreve "Exige `TELA:AÇÃO`" na descrição, igual ao `@RequerPermissao` do método.
- **`@Schema` em português** nos DTOs, com descrição e exemplo. Os exemplos não usam CPF nem CNPJ reais e o valor sensível aparece sempre como `********`.
- **Parâmetros de lista** (`q`, `situacao`, `pagina`, `tamanho`, `ordenar` e os específicos) com `@Parameter`, descrição e exemplo. `Pagina<T>` gera um esquema por recurso (`PaginaUsuarioResposta` e semelhantes).
- **Erros** ficam descritos em [Erros da API](../arquitetura/erros-da-api.md), com o código de cada erro. O OpenAPI não repete o `ProblemDetail` em cada operação. Isso evita 40 respostas iguais no arquivo, mas o gerador não cria tipos de erro por operação. O cliente trata o erro pelo campo `codigo`.
- **Testes** (`DocumentacaoApiTest`): caminhos e tags novos, `operationId` únicos, permissão na descrição, ausência de CPF e de valor sensível no JSON, esquema `bearerAuth`, endpoints públicos de senha e `/v3/api-docs` desligado por padrão.

## Consequências

- O Task 13 gera o cliente a partir do `/v3/api-docs` de um backend com o Swagger ligado.
- Um endpoint novo sem `operationId` ou sem `@RequerPermissao` falha nos testes.
- Um customizador que acrescente as respostas de erro padrão a todas as operações fica como melhoria futura, se o cliente gerado precisar.

## Alternativas consideradas

| Alternativa | Por que não |
|---|---|
| `OpenApiCustomizer` acrescentando 400, 401, 403, 404, 409 e 500 a toda operação | Aumenta muito o arquivo sem informação nova, porque o catálogo de erros já documenta cada código |
| Deixar o springdoc gerar os `operationId` | O nome vem do método e muda com qualquer refatoração |
