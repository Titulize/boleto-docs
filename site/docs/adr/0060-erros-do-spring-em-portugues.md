---
title: 'ADR 0060: Erros herdados do Spring em português'
---

# ADR 0060: Erros herdados do Spring em português

- **Status:** Aceito
- **Data:** 2026-11-24

## Contexto

O [ADR 0040](./0040-problem-details-e-catalogo-de-erros.md) padronizou os erros da API em Problem Details com `codigo` e `traceId`. Os erros que o próprio Spring detecta antes do código do projeto (JSON malformado, método não permitido, tipo de conteúdo, parâmetro com tipo errado, rota inexistente) passam pelo `ResponseEntityExceptionHandler`, que monta o `ProblemDetail` com `title` e `detail` em inglês, por exemplo "Failed to read request", "Method 'GET' is not supported." e "Bad Request". O `ManipuladorDeErros` só trocava `type`, `codigo` e `traceId`. O padrão do projeto exige textos de interface em português do Brasil, e o registro do [Task 10](../progresso/task-10-convite-e-recuperacao-de-senha.md) deixou essa pendência.

## Decisão

Os códigos e os status não mudam: 400, 405, 415, 406 e o 404 de rota continuam `REQUISICAO_INVALIDA`, e o 404 de recurso continua `NAO_ENCONTRADO`. Não nascem códigos novos. O catálogo e o cliente seguem iguais. O `ManipuladorDeErros` passa a traduzir `title` (pelo título do código no catálogo) e `detail` (por exceção), depois de o Spring montar o corpo:

| Exceção do Spring | Status | `detail` |
|---|---|---|
| `HttpMessageNotReadableException` | 400 | `O corpo da requisição está malformado ou ilegível.` |
| `MethodArgumentTypeMismatchException`, `TypeMismatchException` | 400 | `O valor do parâmetro informado é inválido.` |
| `MissingServletRequestParameterException` | 400 | `Falta um parâmetro obrigatório da requisição.` |
| `MissingServletRequestPartException`, `ServletRequestBindingException`, `MissingPathVariableException` | 400 | `A requisição está incompleta ou malformada.` |
| `HttpRequestMethodNotSupportedException` | 405 | `O método HTTP usado não é permitido neste endereço.` (mantém o cabeçalho `Allow`) |
| `HttpMediaTypeNotSupportedException` | 415 | `O tipo de conteúdo enviado não é suportado.` (mantém `Accept`) |
| `HttpMediaTypeNotAcceptableException` | 406 | `O servidor não produz o tipo de conteúdo pedido.` |
| `NoResourceFoundException`, `NoHandlerFoundException` | 404 | `Recurso não encontrado.` |
| Qualquer outra exceção ainda não listada, como `MaxUploadSizeExceededException` | status do Spring | `Não foi possível processar a requisição.` |
| 5xx herdado | 5xx | `Ocorreu um erro inesperado. Informe o traceId.` |

- **Nunca inglês.** O texto padrão para exceção não listada impede que uma exceção nova do Spring volte a sair em inglês.
- **Sem eco do valor enviado.** O `detail` de tipo inválido não repete o que o cliente mandou, para o dado pessoal não ir ao corpo nem ao log.
- **Caminhos fora do `@RestControllerAdvice`.** O 404 ou 405 de rota sem autenticação passa pelo Spring Security antes do MVC e vira 401 (comportamento existente, mantido). O `/error` do Tomcat (URL malformada, cabeçalho grande) e as respostas do Actuator em rota inexistente são conferidos por teste. Só se o teste mostrar texto em inglês, o backend trata com um `ErrorController` simples que usa o `EscritorDeProblemas`. Se não houver desvio, o registro do Task 11 diz "sem desvio".
- **Testes.** `ErrosDoSpringEmPortuguesTest` tem um caso por linha da tabela e confere status, `codigo`, `title`, `detail`, a ausência das palavras inglesas conhecidas (`Failed`, `not supported`, `Bad Request`, `Not Found`, `Method`, `Required`) e a ausência do valor enviado.

## Consequências

- O [catálogo de erros](../arquitetura/erros-da-api.md) passa a listar o `detail` fixo de cada caso.
- Quem lê o `detail` por máquina nunca dependeu dele: o contrato é o `codigo`.
- Uma exceção nova do Spring cai no texto padrão em português até ganhar a própria linha.

## Alternativas consideradas

| Alternativa | Por que não |
|---|---|
| `MessageSource` com `ProblemDetail` internacionalizado do Spring | Traria um segundo mecanismo de mensagem para um só idioma suportado hoje |
| Um código novo por exceção (`JSON_INVALIDO`, `METODO_NAO_PERMITIDO`) | Aumenta o catálogo e o cliente sem informação que o `codigo` atual não dê |
| Deixar o inglês nos erros herdados | Contraria o padrão do projeto |
