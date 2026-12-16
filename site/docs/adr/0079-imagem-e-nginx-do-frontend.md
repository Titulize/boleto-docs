---
title: 'ADR 0079: Imagem e nginx do frontend'
---
# ADR 0079: Imagem e nginx do frontend
- **Status:** Aceito
- **Data:** 2026-12-16
## Contexto
O [ADR 0010](./0010-imagens-amazon-linux.md) manda usar Amazon Linux 2023 nas imagens do projeto. O frontend compilado é estático e precisa de um servidor que aplique cabeçalhos de segurança, o fallback da SPA e o proxy da API ([ADR 0076](./0076-mesma-origem-por-proxy-nginx.md)).
## Decisão
- **Dockerfile em estágios.** O estágio de build usa AL2023 com o Node baixado e conferido por sha256 (variáveis `NODE_VERSION`, `NODE_SHA256_X64` e `NODE_SHA256_ARM64` do bloco gerado), roda `npm ci` e `ng build`. O estágio final usa AL2023 e o pacote `nginx` pinado.
- **Pacote pinado:** `[tools.nginx]` no [`versions.toml`](../guias/versoes.md) (`nginx-1.30.6-1.amzn2023.0.1`), que vira `ARG NGINX_PACKAGE`. O repositório do AL2023 acompanha a versão da imagem, que já é fixada por digest. Com isso, `dnf install` instala sempre o mesmo pacote.
- **Sem root.** Usuário `10001`, porta 8080. `pid`, arquivos temporários e logs vão para `/tmp` e stdout, compatível com `--read-only`.
- **Cabeçalhos:** `Content-Security-Policy` com `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'`, mais `X-Content-Type-Options`, `Referrer-Policy` e `Permissions-Policy`.
- **`style-src 'unsafe-inline'`** é necessário porque o Angular Material injeta estilos de componente. `optimization.styles.inlineCritical` fica `false`, para o build não gerar `onload` inline.
- **Cache e rotas:** fallback da SPA para `index.html` fora da `/` pré-renderizada, `Cache-Control: immutable` nos arquivos com hash, `no-cache` no HTML e `no-store` no `config.json`, `gzip`.
- **`HEALTHCHECK`** com `curl` (confirmar na imagem; se faltar, o pacote entra no estágio final).
## Consequências
- A imagem não tem Node em runtime.
- `'unsafe-inline'` em estilos é uma concessão ao Material. Scripts continuam só de `'self'`.
- A atualização do nginx acontece junto com a da imagem base, pelo `versions.toml`. O Renovate não cobre o pacote `dnf`; a troca é manual.
## Alternativas consideradas
| Alternativa | Por que não |
|---|---|
| Imagem oficial `nginx` | Foge do ADR 0010 |
| Servir o Angular por Node em produção | Mais superfície de ataque e memória sem necessidade, já que o build é estático |
| `nginx` sem pin | O build deixaria de ser reproduzível |
