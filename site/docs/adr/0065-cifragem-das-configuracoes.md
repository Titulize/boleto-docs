---
title: 'ADR 0065: Cifragem das configurações'
---

# ADR 0065: Cifragem das configurações

- **Status:** Aceito
- **Data:** 2026-12-16

## Contexto

As configurações são pares chave e valor por empresa gestora, editados pela API. Alguns valores são segredos (senha de SMTP, token de integração). Eles não podem aparecer em claro no banco, na tabela de auditoria, nas respostas nem nos logs ([ADR 0015](./0015-lgpd.md)). O CPF do usuário já usa AES-256-GCM com chave por versão ([ADR 0054](./0054-cpf-criptografado-e-blind-index.md)).

## Decisão

Cifrar o valor sensível no backend com AES-256-GCM, com chaves **próprias**, separadas das do CPF.

- **Variáveis:** `BOLETO_CONFIG_CHAVES_<versão>` (Base64, 32 bytes) e `BOLETO_CONFIG_VERSAO_ATUAL`. Propriedades `boleto.config.*`. O plano previa `boleto.pii.configuracao`, mas o nome da variável de ambiente só liga a `boleto.config`.
- **Sem chaves, sem subida.** Sem chave e sem `BOLETO_PII_GERAR_CHAVES_EFEMERAS`, o backend não sobe, igual ao CPF. O profile `dev` tem uma chave fixa `DEV-ONLY-`, com `WARN`. O Compose do `boleto-docs` define a mesma constante pública de dev. Em produção a chave vem do cofre.
- **Formato:** `nonce(12) || cifrado || tag(16)` em `valor_cifrado`. A versão da chave fica em `chave_versao`.
- **AAD:** `"configuracao.valor"` + tenant + chave. O valor cifrado não decifra em outra chave nem em outro tenant.
- **Rotação por versão.** Um valor antigo continua legível com a chave da sua versão e passa para a versão atual quando é regravado.
- **Sem blind index.** Ninguém consulta configuração pelo valor.
- **Limite:** 2072 bytes de texto claro sensível. Com nonce e tag, cabe na constraint de 2100 bytes da V4.
- **Código:** `AesGcm` foi extraído de `CifradorDeCampo`, e `CifradorDeConfiguracao` e `ChavesConfiguracao` ficam em `shared.pii`. A regra ArchUnit `cifragemSoEmSharedPii` continua valendo. Só `LeitorDeConfiguracao`, para uso do código do servidor, decifra.

**Auditoria sem o segredo.** `configuracao_aud` guarda `chave`, `descricao`, `sensivel`, `valor_texto` e `valor_versao`. O `valor_cifrado` e a `chave_versao` ficam fora (`@NotAudited`). `valor_versao` sobe a cada troca de valor, então o Envers gera uma revisão mesmo quando só o segredo mudou. Um check no banco recusa `valor_texto` em linha sensível da `configuracao_aud`.

**Resposta e logs.** O valor sensível sai sempre como `********`, com `mascarado=true`. **Não existe endpoint que revele o valor.** O `toString` das classes não mostra valor. Os testes varrem resposta, log, `toString` e as tabelas `_aud`.

**Imutáveis.** `chave` e `sensivel` não mudam depois de criadas. Para mudar, crie outra configuração. Não há exclusão.

## Consequências

- Perder a chave de uma versão torna ilegíveis os valores gravados com ela. O runbook de rotação entra no Task 17.
- Quem precisar do valor em claro (por exemplo, para enviar e-mail) usa `LeitorDeConfiguracao` dentro do servidor.
- O guia [Chaves de CPF](../guias/chaves-de-cpf.md) vale também para gerar e guardar as chaves das configurações (`openssl rand -base64 32`).

## Alternativas consideradas

| Alternativa | Por que não |
|---|---|
| Reaproveitar as chaves do CPF | Amarra a rotação do CPF à das configurações |
| `pgcrypto` no banco | A chave passaria pelo banco |
| KMS ou Vault | Não é custo zero nesta fase |
