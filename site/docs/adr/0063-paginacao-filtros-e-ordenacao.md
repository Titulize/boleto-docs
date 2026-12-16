---
title: 'ADR 0063: Paginação, filtros e ordenação'
---

# ADR 0063: Paginação, filtros e ordenação

- **Status:** Aceito
- **Data:** 2026-12-16

## Contexto

As listagens do painel (usuários, perfis, empresas, empresas clientes e configurações) precisam de página, filtro e ordem. As telas do Task 15 mostram número de página e total. O formato precisa ser o mesmo em todos os recursos, porque o cliente do frontend é gerado do OpenAPI.

## Decisão

Envelope próprio `Pagina<T>`, com parâmetros de consulta em português.

| Parâmetro | Regra |
|---|---|
| `pagina` | Base 0. Padrão 0. Negativo dá 400 |
| `tamanho` | De 1 a 100. Padrão 20. Fora disso dá 400 |
| `ordenar` | `campo,asc` ou `campo,desc`. O campo vem de uma lista branca por recurso. Sem o parâmetro vale a ordem padrão do recurso, crescente |
| `q` | Texto contido, sem diferenciar maiúsculas. Procura em nome e e-mail (usuários), nome (perfis), nome e CNPJ (empresas e empresas clientes) e chave (configurações) |
| `situacao`, `ativa`, `sensivel`, `perfilId` | Filtros do recurso, listados no [guia da API do painel](../guias/api-do-painel.md) |

A resposta tem `conteudo`, `pagina`, `tamanho`, `totalElementos` e `totalPaginas`. A ordenação sempre desempata por `id`, então a página não repete nem perde itens entre uma chamada e outra.

Erros: `pagina` negativa, `tamanho` fora de 1 a 100, `ordenar` malformado, campo de ordenação fora da lista e `situacao` desconhecida dão 400 `VALIDACAO`, com texto em português que diz o campo e os valores aceitos. Nunca 500.

Implementação: `shared.paginacao` (`Pagina<T>` e `ParametrosDePagina`). As buscas usam JPQL com parâmetros nomeados. O campo de ordenação vira o nome da propriedade da entidade a partir da lista branca, então o texto do cliente nunca entra na consulta. O `q` escapa `%`, `_` e `\` antes do `like`.

## Consequências

- O formato não depende da versão do Spring Data.
- Toda listagem nova reaproveita `ParametrosDePagina` e declara a própria lista branca de campos.
- Não há ordenação por vários campos. Entra com ADR novo se uma tela precisar.

## Alternativas consideradas

| Alternativa | Por que não |
|---|---|
| `Page` do Spring Data serializado direto | O formato muda entre versões do Spring e expõe campos internos |
| Paginação por cursor (keyset) | Não serve para tela com número de página e total |
