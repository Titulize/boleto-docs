---
title: 'ADR 0061: Checksum do Gradle wrapper no editor'
---

# ADR 0061: Checksum do Gradle wrapper no editor

- **Status:** Aceito
- **Data:** 2026-11-24

## Contexto

A extensão Java do Kiro e do VS Code (`redhat.java`) valida o `gradle/wrapper/gradle-wrapper.jar` de cada projeto e mostra "Security Warning! The gradle wrapper ... could be malicious" quando o sha256 do jar não está na lista `java.imports.gradle.wrapper.checksums`. O jar do Gradle 9.9.2 do `boleto-backend` é legítimo: o sha256 `621008afc4f5d59357fcf06ffa644dd5aade5e091bdc363742710445f73cdaf8` confere com o publicado em `https://services.gradle.org/distributions/gradle-9.9.2-wrapper.jar.sha256`. Na máquina de um dev o aviso foi resolvido à mão, e isso não vale para quem clona o projeto depois, nem acompanha uma troca de versão do Gradle. O [ADR 0033](./0033-wrapper-qualidade-e-ci-do-backend.md) fixa a distribuição do Gradle (`distributionSha256Sum`), mas não o jar do wrapper. A CI do backend valida o jar com `gradle/actions/wrapper-validation`, e isso continua.

## Decisão

O sha256 do jar entra no `versions.toml` e o bootstrap grava a configuração do editor a partir dele, sem sobrescrever o que o dev já tem.
1. **`versions.toml`, `[tools.gradle]`:** `wrapper_url` (o jar em `services.gradle.org`) e `wrapper_sha256`. O validador exige os dois, com URL `https` e 64 caracteres hexadecimais.
2. **Sincronização.** `GRADLE_WRAPPER_SHA256` vai para o `.platform/versions.env` dos alvos que recebem o Gradle. No alvo `backend`, o `check` confere o sha256 de `gradle/wrapper/gradle-wrapper.jar` contra `wrapper_sha256` quando o arquivo existe. Divergindo, o `check` falha com a instrução `./gradlew wrapper --gradle-version <versão>` e a atualização do `versions.toml`. O `sync` não troca o jar (é binário), só o `check` relata. Com isso, trocar a versão do Gradle falha na CI do backend e do `boleto-docs` até o jar e o hash casarem.
3. **Verificação contra a fonte oficial.** O job de `versions.toml` da CI do `boleto-docs` baixa `<wrapper_url>.sha256` e compara com `wrapper_sha256`.
4. **`scripts/editor-settings.mjs`** (Node puro, sem dependência). `apply --file <settings.json> --sha <sha256>` lê JSONC (comentários e vírgula final) e acrescenta `{ "sha256": "...", "allowed": true }` a `java.imports.gradle.wrapper.checksums`, por edição de texto:
   - cria o arquivo (e a pasta `.vscode`) se não existir;
   - não remove entrada, chave nem comentário e preserva o recuo, o fim de linha (CRLF ou LF) e o BOM;
   - se o hash já existe com `allowed: true`, não muda nada (idempotente). Se existe com `allowed: false`, a decisão do dev vale: não altera e avisa;
   - se o arquivo não é JSONC válido ou a chave não é uma lista, não toca nele e sai com código 3 com uma mensagem em português;
   - ao trocar de versão do Gradle, o hash novo é acrescentado e os antigos ficam, porque continuam legítimos para branches e tags antigas.
   `check` sai com 0 se o hash está presente e permitido.

5. **Bootstrap.** O `install` (`bootstrap.sh` e `bootstrap.ps1`) ganha a etapa "Aviso de segurança do Gradle wrapper no editor", depois de verificar os repositórios. Ela grava `<pasta do workspace>/.vscode/settings.json` (vale para quem abre a pasta que contém os quatro repositórios, como o usuário faz) e, se o `boleto-backend` existir, `<boleto-backend>/.vscode/settings.json` (vale para quem abre só o backend). `--editor none` pula a etapa. O `doctor` confere com `check` e mostra aviso, não falha, se faltar. O comando `editor-config` roda só essa etapa. A variável `BOLETO_WORKSPACE_DIR` troca a pasta do workspace (usada nos testes, que rodam em pasta temporária). Nenhum passo exige administrador.
6. **Pasta do usuário.** O `.vscode/settings.json` já existente na raiz do workspace do dev fica como está: o `apply` reconhece o hash e não altera o arquivo.

## Consequências

- O aviso some para qualquer dev que rode o `install`, e o hash segue o `versions.toml`.
- Trocar o Gradle exige atualizar `distribution_*` e `wrapper_*` e regenerar o jar do backend com `./gradlew wrapper` ([Versões centrais](../guias/versoes.md)).
- O arquivo do editor guarda hashes antigos. É o comportamento desejado, e o dev pode limpá-los à mão.
- O `.vscode/` do `boleto-backend` continua fora do git (o `.gitignore` do backend o ignora): a configuração é por máquina.

## Alternativas consideradas

| Alternativa | Por que não |
|---|---|
| `.vscode/settings.json` versionado no `boleto-backend` | O `.gitignore` do backend ignora `.vscode/`, e quem abre a pasta raiz do workspace não lê o `.vscode` de uma subpasta |
| Arquivo gerado pela sincronização | A sincronização gera arquivos de repositório, não configuração de editor por máquina, e sobrescreveria chaves do dev |
| Mandar cada dev confiar no jar pelo botão do aviso | Passo manual, não acompanha a troca de versão e treina o dev a aceitar o aviso |
| Desligar a validação do wrapper no editor | Perde a proteção que o aviso oferece |
