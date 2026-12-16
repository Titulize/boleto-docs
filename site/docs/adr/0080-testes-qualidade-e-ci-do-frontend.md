---
title: 'ADR 0080: Testes, qualidade e CI do frontend'
---
# ADR 0080: Testes, qualidade e CI do frontend
- **Status:** Aceito
- **Data:** 2026-12-16
## Contexto
O `boleto-frontend` precisa de testes unitários e de ponta a ponta, lint, limites de tamanho e uma CI que respeite o plano gratuito de repositório privado (2000 minutos por mês) e o padrão de cache do [ADR 0021](./0021-cache-imagens-ci.md).
## Decisão
- **Unitários:** Vitest (`ng test`, jsdom) para serviços, interceptores, sessão, mapeamento do menu e componentes do layout.
- **E2E:** Playwright, só com Chromium, contra a imagem do contêiner. O backend é simulado por `page.route` nos cenários de interface. O fluxo de login contra o backend real roda no Compose de demonstração, em teste marcado `@real`, fora da CI.
- **Acessibilidade:** axe-core no E2E (foco, rótulos, contraste).
- **Lint e formato:** ESLint 10 com angular-eslint e typescript-eslint, Prettier 3.
- **Orçamento de bundle:** `initial` com aviso em 600 kB e erro em 900 kB. A página pública é leve e o painel carrega sob demanda.
- **Cobertura:** limite de 80% de linhas em `core` e `layout`. Ativo desde a tag `v0.9.0` (`@vitest/coverage-v8`), com `npm run test:cobertura` na CI. O código gerado em `src/app/api` fica de fora. Cobertura real na entrada: 93,18%.
- **CI (`ci.yml`):**
| Job | Passos |
|---|---|
| `commits` | commitlint nos commits do PR |
| `verificar` | `sync-versions check --remote`, `npm ci`, lint, `prettier --check`, `api:verificar`, testes com cobertura, build de produção |
| `imagem-e2e` | build da imagem, sobe o contêiner, `playwright test`, Lighthouse ([ADR 0081](./0081-pagina-publica-e-seo.md)), envio dos relatórios |
- **Cache:** do npm pelo `setup-node`, dos navegadores do Playwright por versão e das imagens externas no padrão do ADR 0021. `concurrency` cancela execuções antigas do mesmo PR.
- **Actions fixadas por SHA**, as mesmas do `boleto-backend`.
- **Estimativa:** 6 a 9 minutos por PR. É uma estimativa, a medição entra no registro de progresso.
## Consequências
- O E2E contra a imagem real pega erro de CSP, nginx e pré-renderização que um servidor de desenvolvimento não pega.
- O fluxo com backend real não roda na CI do frontend. A CI cruzada fica para o Task 16.
- O Lighthouse e o Playwright aumentam o tempo do `imagem-e2e`. Se estourar, o Lighthouse vai para job próprio.
## Alternativas consideradas
| Alternativa | Por que não |
|---|---|
| Karma e Jasmine | Descontinuados no Angular. O `ng new` 22 já usa Vitest |
| Cypress | Segundo executor de navegador sem ganho sobre o Playwright, que já está no `versions.toml` |
| E2E em Chromium, Firefox e WebKit | Triplica o tempo de CI. Chromium cobre o essencial agora |
