---
title: 'ADR 0074: Tema e marca configuráveis'
---
# ADR 0074: Tema e marca configuráveis
- **Status:** Aceito
- **Data:** 2026-12-16
## Contexto
A base será revendida em projetos avulsos ([ADR 0071](./0071-a-base-e-o-produto.md)). Cada projeto precisa trocar cores, tipografia, nome e logo sem procurar pelo código. O Angular Material 22 usa Material 3 com `mat.theme`.
## Decisão
- **Um lugar só: `src/marca/`.**
| Arquivo | Conteúdo |
|---|---|
| `marca.scss` | Tema Material 3 (`mat.theme`): cor primária, terciária, tipografia, densidade e modo claro, escuro ou automático |
| `marca.ts` | Nome do produto, slogan, logo, contato, textos da página pública e `themeColor` |
| `logo.svg` | Logo próprio |
- **Trocar de marca é editar essa pasta.** Nenhum componente carrega cor, nome ou texto de marca fixo.
- **Modo claro, escuro ou automático.** O padrão segue o sistema. A troca manual fica no `localStorage`. Esse valor é só preferência de interface, sem dado de usuário.
- **Consistência conferida por teste.** Um teste unitário confere que a `themeColor` de `marca.ts` bate com a cor primária de `marca.scss`.
- **Fontes e ícones auto-hospedados** (`@fontsource/roboto` e `material-symbols`, ambos no [`versions.toml`](../guias/versoes.md)). Nada vem de CDN, porque a CSP do [ADR 0079](./0079-imagem-e-nginx-do-frontend.md) só permite a própria origem.
## Consequências
- O pacote de fontes aumenta o build. Só os pesos e conjuntos de caracteres usados entram no bundle.
- O `themeColor` e a cor do tema existem em dois arquivos (`.ts` e `.scss`), porque o SCSS não importa TypeScript. O teste evita que divirjam.
## Alternativas consideradas
| Alternativa | Por que não |
|---|---|
| Fontes do Google Fonts por CDN | Quebra a CSP `default-src 'self'` e envia o IP do usuário a terceiros |
| Variáveis de tema em `config.json` | O tema é decidido no build do projeto. Em runtime só mudam endereços e ambiente ([ADR 0077](./0077-configuracao-em-runtime.md)) |
| Tema espalhado por componente | Trocar de marca viraria uma busca no código inteiro |
