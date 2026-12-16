---
title: 'ADR 0075: Cliente da API com ng-openapi-gen'
---
# ADR 0075: Cliente da API com ng-openapi-gen
- **Status:** Aceito
- **Data:** 2026-12-16
## Contexto
O [ADR 0004](./0004-frontend-angular.md) manda gerar o cliente do OpenAPI. O backend publica o documento em `/v3/api-docs` ([ADR 0069](./0069-openapi-do-painel.md)), com `operationId` estável. O `versions.toml` listava o `@openapitools/openapi-generator-cli`, que exige Java na imagem de build e na CI e é lento. Falta decidir a ferramenta, a origem do `openapi.json` e como detectar um cliente desatualizado.
## Decisão
- **Ferramenta: `ng-openapi-gen`.** Roda só com Node e gera serviços `HttpClient` standalone. O `@openapitools/openapi-generator-cli` sai do `versions.toml`.
- **Origem:** `openapi/openapi.json` fica versionado no `boleto-frontend`. O comando `npm run api:atualizar` baixa o documento de `API_DOCS_URL` (padrão `http://127.0.0.1:8080/v3/api-docs`), com o Swagger ligado no backend de desenvolvimento.
- **Geração:** `npm run api:gerar` produz `src/app/api/`, também versionado. Ninguém edita essa pasta.
- **Detecção de defasagem na CI:** `npm run api:verificar` gera de novo e falha se `git diff` não estiver vazio. Ele pega um cliente que não corresponde ao `openapi.json` versionado.
- **Comparação com o backend real é local:** `api:atualizar` seguido de `git diff`. A CI cruzada, que sobe o backend e compara, fica para o Task 16.
- **Erros:** o frontend trata o campo `codigo` do Problem Details (ADR 0069), nunca o texto da mensagem.
## Consequências
- Sem Java no build do frontend: a imagem e a CI ficam menores e mais rápidas.
- Um endpoint novo no backend só chega ao frontend quando alguém roda `api:atualizar` e commita o resultado. Até o Task 16 nada avisa o frontend de uma mudança no backend.
- O validador depende de o `ng-openapi-gen` 1.1.0 aceitar a saída do springdoc (`allOf`, `Pagina*`). Se não aceitar, ajustam-se as opções do gerador antes de trocar de ferramenta.
## Alternativas consideradas
| Alternativa | Por que não |
|---|---|
| `@openapitools/openapi-generator-cli` | Exige Java e baixa um JAR. Gera mais código e leva mais tempo |
| Cliente escrito à mão | Diverge do backend sem aviso |
| Baixar o `openapi.json` na CI a cada execução | Exige subir o backend no `boleto-frontend`. Fica para o Task 16 |
