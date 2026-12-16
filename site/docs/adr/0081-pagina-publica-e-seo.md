---
title: 'ADR 0081: Página pública e SEO'
---
# ADR 0081: Página pública e SEO
- **Status:** Aceito
- **Data:** 2026-12-16
## Contexto
A base é um produto para venda ([ADR 0071](./0071-a-base-e-o-produto.md)). O Task 13 ganhou, como acréscimo de escopo pedido pelo usuário, uma página pública na raiz (`/`) com SEO. A captura de leads fica para o item 15a do plano e não faz parte desta decisão.
## Decisão
- **Pré-renderização no build.** A rota `/` é gerada como HTML estático (`outputMode: 'static'` com `@angular/ssr` e `serverRoutes`: `''` em `RenderMode.Prerender`, o resto em `RenderMode.Client`). O nginx serve arquivos estáticos e não há Node em produção. Se a API de pré-renderização do Angular 22 exigir ajuste, ele é registrado aqui.
- **Rotas privadas fora do índice.** `/entrar` e `/painel/**` são SPA, com `<meta name="robots" content="noindex">` e `Disallow` no `robots.txt`.
- **Metadados.** Título, descrição, canônica, Open Graph, Twitter Card e JSON-LD (`SoftwareApplication` e `Organization`), por `Title` e `Meta`. Sem preço nem avaliação inventados.
- **`sitemap.xml` e `robots.txt`** gerados de `marca.ts` por script de build. `SITE_URL` é configurável, com padrão `http://localhost:4200`.
- **HTML semântico:** `header`, `nav`, `main`, `section`, `footer` e um único `h1`. Imagens com `alt`. SVG próprio, sem foto de banco de imagens. Sem fonte externa.
- **Contato sem gravar nada.** Botão `mailto:` ou `https://wa.me/...`, escolhido em `marca.ts`.
- **Conteúdo só do que a base entrega:** login seguro, usuários, perfis, permissões por tela e ação, empresas, configurações, auditoria, multi-tenancy, observabilidade e ambiente reprodutível. Nada de depoimento, cliente, número, preço ou funcionalidade que não existe.
- **Ponto de extensão para o item 15a:** componente `ContatoCta` com `<ng-content>` e um token opcional `LEAD_CAPTURE`. Nada é implementado.
- **Lighthouse no job `imagem-e2e`,** contra o contêiner, no Chrome do Playwright. Limite de 0,90 em desempenho, acessibilidade, boas práticas e SEO na página pública. Abaixo disso o job falha, e o relatório é anexado.
- **Convivência com a CSP ([ADR 0079](./0079-imagem-e-nginx-do-frontend.md)).** A página pública não usa `config.json` ([ADR 0077](./0077-configuracao-em-runtime.md)) nem script inline. Um teste E2E confere que o console não registra violação de CSP.
## Consequências
- O texto e o contato da página vêm do build. Mudá-los exige novo build.
- A pré-renderização aumenta o tempo de build.
- Sem preço nem prova social, a página informa menos. É intencional: o site não afirma o que o produto não prova.
## Alternativas consideradas
| Alternativa | Por que não |
|---|---|
| SSR com Node em produção | Mais superfície, memória e custo para uma página que não muda por requisição |
| Página em site separado | Duas implantações e duas marcas para manter |
| Formulário de contato nesta tarefa | Exige gravar dados pessoais, o que traz LGPD, antispam e armazenamento. É o item 15a |
