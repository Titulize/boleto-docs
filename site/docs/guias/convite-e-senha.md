---
sidebar_position: 6
title: Convite e senha
---

# Convite de usuário e "esqueci minha senha"

Como convidar um usuário, ler o e-mail no Mailpit e definir ou recuperar a senha no ambiente de desenvolvimento, pelo navegador ou pela API. Decisões nos ADRs [0051](../adr/0051-tokens-de-convite-e-recuperacao-de-senha.md), [0052](../adr/0052-politica-de-senha.md) e [0053](../adr/0053-email-smtp-link-e-modelos.md). O desenho dos fluxos está em [Autenticação e autorização](../arquitetura/autenticacao.md).

## Fluxo ponta a ponta pelo navegador

As telas do Task 14 (`boleto-frontend`) cobrem o caminho inteiro. O convite é criado por API porque a tela de usuários é do Task 15.

1. O administrador entra em `http://localhost:4200/entrar` e convida o usuário (passos 1 e 2 abaixo, por `curl`).
2. O e-mail chega ao Mailpit (`http://localhost:8025`). Abra o link `http://localhost:4200/definir-senha#token=...` no navegador.
3. A tela apaga o token da barra de endereço e mostra a política de senha e dois campos. A pessoa define a senha e vai a `/entrar` com a mensagem "Senha definida. Entre com seu e-mail e a nova senha." Não há login automático.
4. Ela entra e vê no menu só as telas que o perfil permite. Uma rota sem permissão leva a `/sem-acesso`.
5. **Sair** encerra a sessão e volta a `/entrar`.
6. Para recuperar a senha, `/esqueci-senha` pede o e-mail e mostra sempre o mesmo texto. O e-mail com o link `.../redefinir-senha#token=...` (30 minutos) abre a mesma tela de senha, com outros textos.

![Tela do link do convite, com a política de senha](../progresso/img/task-14/01-definir-senha.png)

![Resposta neutra do esqueci minha senha](../progresso/img/task-14/06-esqueci-senha-neutra.png)

As capturas completas e o roteiro da demonstração estão no [registro do Task 14](../progresso/task-14-telas-de-acesso.md).

## Antes de começar

Com o Compose no ar (`docker compose up -d --build`), o backend espera o Mailpit e envia os e-mails a ele. A caixa de entrada de dev é `http://localhost:8025`. O administrador inicial é `admin@boleto.test` com a senha de dev do `docker-compose.yml`.

Os exemplos usam `curl` no Git Bash ou no Linux. No PowerShell, use `curl.exe` e aspas simples no corpo. Troque `localhost:8080` se mudou `BACKEND_PORT`.

## 1. Entrar como administrador

```bash
curl -s -X POST http://localhost:8080/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@boleto.test","senha":"<senha de dev do docker-compose.yml>"}'
```

Guarde o `accessToken` da resposta em `ACCESS`.

## 2. Convidar um usuário

O perfil `Administrador da plataforma` tem o id `00000000-0000-7000-8000-000000000101`. O CPF é opcional e deve ser um CPF de teste válido (com ou sem pontuação). Use um e-mail de teste, como `convidado@boleto.test`.

```bash
curl -s -X POST http://localhost:8080/usuarios \
  -H "Authorization: Bearer $ACCESS" -H 'Content-Type: application/json' \
  -d '{"nome":"Fulana de Tal","email":"convidado@boleto.test","cpf":"<CPF de teste>","perfilIds":["00000000-0000-7000-8000-000000000101"]}'
```

Resposta: 201 com `situacao` `CONVIDADO` e `cpfMascarado` (por exemplo `***.456.789-**`). O CPF nunca volta em claro. E-mail ou CPF já cadastrados dão 409 `CONFLITO`; perfil de outro tenant dá 404 `NAO_ENCONTRADO`. A rota exige `USUARIOS:INCLUIR`.

## 3. Ler o e-mail no Mailpit

Abra `http://localhost:8025` e a mensagem "Você foi convidado para a Plataforma de Boletos". O link tem este formato:

```text
http://localhost:4200/definir-senha#token=<43 caracteres>
```

O token vai depois do `#` (fragmento). Copie só o texto depois de `token=`. Pela linha de comando:

```bash
curl -s http://localhost:8025/api/v1/messages              # lista (anote o ID da mensagem)
curl -s http://localhost:8025/api/v1/message/<ID>          # texto e HTML
```

Clique no link para usar a tela do frontend (passos 1 a 3 da seção anterior). Para testar só o backend, copie o token do e-mail e envie-o no Swagger (`http://localhost:8080/swagger-ui.html`) ou no `curl`, como no passo 4. O token só vale uma vez: se a tela já o consumiu, peça outro convite (passo 5).

## 4. Definir a senha

```bash
curl -s -i -X POST http://localhost:8080/auth/definir-senha \
  -H 'Content-Type: application/json' \
  -d '{"token":"<token do e-mail>","senha":"<senha com 12 caracteres ou mais>"}'
```

- 204: a senha foi definida e o usuário passou a `ATIVO`. Entre por `POST /auth/login`. O fluxo não faz login sozinho.
- 400 `TOKEN_SENHA_INVALIDO`: o link não existe, expirou (72 horas), já foi usado ou o usuário não está `CONVIDADO`. Repetir a chamada com o mesmo token dá este erro.
- 400 `SENHA_FRACA`: a senha não cumpre a [política](../adr/0052-politica-de-senha.md). O token continua válido: corrija a senha e envie de novo.

## 5. Reenviar o convite

Se o link expirou ou o e-mail não chegou, o administrador reenvia (exige `USUARIOS:ALTERAR`). O convite anterior deixa de valer.

```bash
curl -s -i -X POST http://localhost:8080/usuarios/<id do usuário>/convite \
  -H "Authorization: Bearer $ACCESS"
```

204 em caso de sucesso. Para usuário que não é `CONVIDADO`, 409 `CONFLITO`.

## 6. Esqueci minha senha

```bash
curl -s -i -X POST http://localhost:8080/auth/esqueci-senha \
  -H 'Content-Type: application/json' -d '{"email":"convidado@boleto.test"}'
```

A resposta é sempre 202 com `{"mensagem":"Se o e-mail estiver cadastrado, enviaremos as instruções."}`, exista ou não o e-mail. Só usuário `ATIVO` recebe a mensagem "Redefinição de senha da Plataforma de Boletos", com link `.../redefinir-senha#token=...` válido por 30 minutos. O pedido é limitado a 3 por 15 minutos por e-mail: acima disso a resposta continua 202 e nenhum e-mail sai. Para redefinir, abra o link na tela `/redefinir-senha` ou envie o token a `POST /auth/definir-senha`, como no passo 4. A tela `/esqueci-senha` mostra o tempo do cabeçalho `Retry-After` quando o backend responde 429 (limite de pedidos). A resposta continua sem dizer se o e-mail existe ([ADR 0087](../adr/0087-retorno-seguro-e-erros-por-codigo-nas-telas-de-acesso.md)).

Ao redefinir, todas as sessões abertas do usuário caem: o `accessToken` e o `refreshToken` antigos passam a dar 401.

## Rotas e o que cada tela mostra

O Task 14 implementou estas rotas. O backend gera os links para elas ([ADR 0084](../adr/0084-token-de-link-no-fragmento-e-sem-login-automatico.md)):

| Rota | Quando | Como lê o token | Chama |
|---|---|---|---|
| `/definir-senha` | Convite (72 horas) | `location.hash`, formato `#token=<token>` | `POST /auth/definir-senha` |
| `/redefinir-senha` | Recuperação (30 minutos) | `location.hash`, formato `#token=<token>` | `POST /auth/definir-senha` |
| `/esqueci-senha` | Pedido de recuperação | não usa token | `POST /auth/esqueci-senha` |

O token vai só no fragmento, nunca em query string. A tela lê o token, apaga o fragmento com `history.replaceState` e o mantém só na memória. Recarregar a página depois disso mostra o estado de link inválido: reabra o link do e-mail.

| Situação | O que a tela mostra |
|---|---|
| Link válido | A política de senha (12 a 128 caracteres, 6 diferentes, sem sequência simples, sem senha comum, sem a parte inicial do e-mail nem o nome) e os campos "Nova senha" e "Repita a nova senha" |
| Sucesso (204) | Vai a `/entrar?motivo=senha-definida` ou `senha-redefinida`, com um aviso fixo |
| `SENHA_FRACA` | O texto do backend, com o formulário preenchido e o foco na senha. O token continua válido |
| `TOKEN_SENHA_INVALIDO`, link vencido ou já usado | Mensagem de link inválido, sem formulário, com a ação de pedir novo convite ou nova recuperação |
| `/definir-senha` aberta sem token | O mesmo estado de link inválido |

![Link já usado](../progresso/img/task-14/08-link-ja-usado.png)
## Problemas conhecidos

- **O e-mail não chegou:** olhe `docker compose logs backend`. Falha de envio aparece como ERROR com a classe da exceção e o id do usuário, sem o endereço. Confirme que o `mailpit` está saudável (`docker compose ps`). O backend não tenta de novo: reenvie o convite ou peça de novo o "esqueci".
- **429 em `/auth/**`:** o limite por IP é de 30 requisições por minuto. Espere um minuto, ou limpe o Valkey de dev (`docker compose exec valkey valkey-cli -a valkey_dev --no-auth-warning FLUSHALL`).
- **O backend não sobe e fala de chaves de dados pessoais:** veja [Chaves de CPF](./chaves-de-cpf.md).
- **O link do e-mail aponta para `localhost:4200` e nada abre:** o serviço `frontend` não está no ar. Rode `docker compose up -d` e confira `docker compose ps`. Se mudou `FRONTEND_PORT`, defina também `BOLETO_APP_URL_BASE` com a mesma porta, porque o backend monta o link a partir dele.
- **A tela mostra "link inválido" logo depois de abrir o link:** o token já foi usado, venceu ou o fragmento se perdeu (por exemplo, o cliente de e-mail reescreveu o link e tirou o `#token=`). Peça novo convite (passo 5) ou nova recuperação (passo 6).
