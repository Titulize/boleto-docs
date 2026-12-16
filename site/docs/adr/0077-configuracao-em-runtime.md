---
title: 'ADR 0077: Configuração do frontend em runtime'
---
# ADR 0077: Configuração do frontend em runtime
- **Status:** Aceito
- **Data:** 2026-12-16
## Contexto
O mesmo build do frontend precisa servir o desenvolvimento, o Compose e, no futuro, a AWS, sem recompilar. Endereços e ambiente mudam por implantação.
## Decisão
- **`/config.json`, lido antes de a app iniciar** (`provideAppInitializer`), com `Cache-Control: no-store`.
- **Campos:** `apiBaseUrl` (padrão `/api`, ver [ADR 0076](./0076-mesma-origem-por-proxy-nginx.md)) e `ambiente`.
- **Quem grava o arquivo:** o entrypoint do contêiner escreve `/tmp/app/config.json` a partir de `FRONTEND_API_BASE_URL` e `FRONTEND_AMBIENTE`, e o nginx o serve. O sistema de arquivos do contêiner continua somente leitura.
- **Em `ng serve`,** um `public/config.json` padrão cobre o desenvolvimento.
- **Segredo nunca entra no arquivo.** Ele é público para qualquer visitante.
- **A página pública não lê o `config.json`.** Ela é pré-renderizada ([ADR 0081](./0081-pagina-publica-e-seo.md)); o contato dela vem de `marca.ts` ([ADR 0074](./0074-tema-e-marca.md)).
## Consequências
- Uma imagem só serve todos os ambientes.
- Um `config.json` ausente ou inválido impede o painel de iniciar. A app mostra um erro claro em português em vez de uma tela em branco.
- Valores com efeito de build (tema, marca) não passam por aqui.
## Alternativas consideradas
| Alternativa | Por que não |
|---|---|
| `environment.ts` por ambiente | Exige um build por ambiente |
| Substituir variáveis dentro do JavaScript no start | Altera arquivos com hash e quebra o cache `immutable` |
| Variáveis injetadas em um `<script>` inline no HTML | Violaria a CSP, que não permite script inline |
