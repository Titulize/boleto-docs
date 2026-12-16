---
title: 'ADR 0073: Estrutura do frontend'
---
# ADR 0073: Estrutura do frontend
- **Status:** Aceito
- **Data:** 2026-12-16
## Contexto
O [ADR 0004](./0004-frontend-angular.md) fixa Angular 22 standalone, rotas lazy e Angular Material. Falta definir a organização das pastas, o modelo de detecção de mudanças e o gerenciamento de estado. A base é o produto ([ADR 0071](./0071-a-base-e-o-produto.md)): a estrutura precisa deixar claro onde entra uma tela nova (Tasks 14 e 15) e onde fica o que é reaproveitado entre projetos.
## Decisão
- **Pastas em `src/app/`:**
| Pasta | Conteúdo |
|---|---|
| `core` | Configuração em runtime, sessão, interceptores HTTP, tratamento de erro, mapa de rotas do menu |
| `shared` | Componentes, pipes e diretivas sem regra de negócio |
| `layout` | Shell do painel: barra superior e menu lateral |
| `features/<área>` | Uma pasta por área ou tela, carregada sob demanda |
| `api` | Cliente gerado do OpenAPI ([ADR 0075](./0075-cliente-da-api.md)). Não se edita |
- **Marca e tema** ficam fora do código da aplicação, em `src/marca/` ([ADR 0074](./0074-tema-e-marca.md)).
- **Standalone, sem NgModule.** Dependências por `inject()`. Rotas lazy com `loadComponent` e `loadChildren`.
- **Zoneless.** `provideZonelessChangeDetection()` e nenhuma dependência de `zone.js`. O estado da tela usa **signals** (sessão, menu, configuração, tema).
- **Sem NgRx e sem biblioteca interna.** O estado global é pequeno (sessão e menu) e cabe em serviços com signals. Se um dia houver segundo projeto Angular compartilhando código, a extração para biblioteca é uma decisão nova.
- **TypeScript 6.0.3.** O `@angular/build` e o `@angular/compiler-cli` 22 exigem `>=6.0 <6.1`. O `zone.js` e o `@openapitools/openapi-generator-cli` saíram do [`versions.toml`](../guias/versoes.md).
## Consequências
- Quem cria uma tela mexe em `features/` e em um único mapa de rotas do menu, sem tocar em `core` ou `layout`.
- Sem `zone.js`, código de terceiros que dependa dele não funciona. Os pacotes da lista do `versions.toml` foram escolhidos sem essa dependência.
- A separação `core`, `shared`, `layout` e `features` é convenção. O lint não a impõe; a revisão de PR confere.
## Alternativas consideradas
| Alternativa | Por que não |
|---|---|
| Detecção de mudanças com `zone.js` | Mais peso no bundle e comportamento implícito. O Angular 22 trata zoneless como caminho padrão |
| NgRx ou outra store | Estado global pequeno. A complexidade não se paga (YAGNI) |
| Monorepo Nx com bibliotecas internas | O projeto tem uma só aplicação. Aumenta o custo de ferramenta sem ganho agora |
| Pasta por tipo (`components/`, `services/`) | Espalha uma tela por várias pastas e dificulta o carregamento lazy por área |
