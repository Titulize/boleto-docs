#!/usr/bin/env bash
# Testes da configuração do editor gravada pelo bootstrap: sha256 do gradle-wrapper.jar em
# java.imports.gradle.wrapper.checksums (ADR 0061).
#
# Usa um workspace temporário (BOLETO_WORKSPACE_DIR), nunca a pasta do usuário. O comando
# `editor-config` só grava a configuração do editor; o `doctor` só lê. Precisa de Node no PATH ou
# no mise do bootstrap (a CI roda depois do install).
#
#   BOLETO_DEV_HOME=/tmp/boleto-dev bash bootstrap/tests/editor.tests.sh
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
BOOT="$ROOT/bootstrap/bootstrap.sh"
SHA="$(sed -n 's/^GRADLE_WRAPPER_SHA256=//p' "$ROOT/.platform/versions.env")"
KEY='java.imports.gradle.wrapper.checksums'
FAILS=0
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

pass() { printf '[ OK ] %s\n' "$1"; }
bad() { printf '[FAIL] %s\n' "$1"; FAILS=$((FAILS + 1)); }
sha_of() { if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi; }
# Roda o bootstrap com o workspace temporário.
boot() { BOLETO_WORKSPACE_DIR="$WS" bash "$BOOT" "$@" 2>&1; }
newws() { WS="$TMP/ws$1"; rm -rf "$WS"; mkdir -p "$WS"; }

[ -n "$SHA" ] || { echo "[FAIL] GRADLE_WRAPPER_SHA256 ausente em .platform/versions.env"; exit 1; }

# 1. Sem arquivo: cria a pasta .vscode e o settings.json na raiz; sem boleto-backend, só a raiz.
newws 1
out="$(boot editor-config)"; rc=$?
if [ "$rc" -eq 0 ] && grep -q "$SHA" "$WS/.vscode/settings.json" && grep -q "\"$KEY\"" "$WS/.vscode/settings.json"; then pass "1. cria o settings.json da raiz com o sha256"; else bad "1. não criou o settings.json (rc=$rc): $out"; fi
if [ ! -e "$WS/boleto-backend" ]; then pass "1. sem boleto-backend não grava nele"; else bad "1. criou o boleto-backend"; fi

# 2. Com o boleto-backend (repositório): grava nos dois.
newws 2
mkdir -p "$WS/boleto-backend" && git init -q "$WS/boleto-backend"
boot editor-config >/dev/null
if grep -q "$SHA" "$WS/.vscode/settings.json" && grep -q "$SHA" "$WS/boleto-backend/.vscode/settings.json"; then pass "2. grava na raiz e no boleto-backend"; else bad "2. faltou um dos settings.json"; fi

# 3. Idempotência: segunda execução não muda os arquivos.
s1="$(sha_of "$WS/.vscode/settings.json")"; s2="$(sha_of "$WS/boleto-backend/.vscode/settings.json")"
out="$(boot editor-config)"
if [ "$(sha_of "$WS/.vscode/settings.json")" = "$s1" ] && [ "$(sha_of "$WS/boleto-backend/.vscode/settings.json")" = "$s2" ] && printf '%s' "$out" | grep -q 'sem alterações'; then pass "3. segunda execução não altera os arquivos"; else bad "3. segunda execução alterou algo: $out"; fi

# 4. Arquivo do usuário com comentários e outras chaves: tudo preservado.
newws 4
mkdir -p "$WS/.vscode"
cat > "$WS/.vscode/settings.json" <<'EOF'
{
  // meu comentário
  "editor.formatOnSave": true,
  "files.autoSave": "afterDelay", /* outro */
  "java.imports.gradle.wrapper.checksums": [
    { "sha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "allowed": true }
  ]
}
EOF
boot editor-config >/dev/null
f="$WS/.vscode/settings.json"
if grep -q '// meu comentário' "$f" && grep -q '/\* outro \*/' "$f" && grep -q '"editor.formatOnSave": true,' "$f" \
  && grep -q '"files.autoSave": "afterDelay"' "$f" && grep -q 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' "$f" && grep -q "$SHA" "$f"; then
  pass "4. preserva comentários, outras chaves e hashes antigos, e acrescenta o novo"
else bad "4. perdeu conteúdo do usuário: $(cat "$f")"; fi

# 5. Hash já permitido: arquivo igual byte a byte.
newws 5
mkdir -p "$WS/.vscode"
printf '{\n  "%s": [{ "sha256": "%s", "allowed": true }]\n}\n' "$KEY" "$SHA" > "$WS/.vscode/settings.json"
s1="$(sha_of "$WS/.vscode/settings.json")"
boot editor-config >/dev/null
if [ "$(sha_of "$WS/.vscode/settings.json")" = "$s1" ]; then pass "5. hash já permitido: arquivo intocado"; else bad "5. alterou um arquivo que já tinha o hash"; fi

# 6. allowed:false: a decisão do dev vale.
newws 6
mkdir -p "$WS/.vscode"
printf '{ "%s": [{ "sha256": "%s", "allowed": false }] }\n' "$KEY" "$SHA" > "$WS/.vscode/settings.json"
s1="$(sha_of "$WS/.vscode/settings.json")"
out="$(boot editor-config)"
if [ "$(sha_of "$WS/.vscode/settings.json")" = "$s1" ] && printf '%s' "$out" | grep -q 'allowed": false'; then pass "6. allowed false mantido e avisado"; else bad "6. mexeu no allowed false: $out"; fi

# 7. Arquivo inválido: não é tocado, o bootstrap avisa e segue.
newws 7
mkdir -p "$WS/.vscode"
printf '{ "a": 1, // sem fechar\n' > "$WS/.vscode/settings.json"
s1="$(sha_of "$WS/.vscode/settings.json")"
out="$(boot editor-config)"; rc=$?
if [ "$(sha_of "$WS/.vscode/settings.json")" = "$s1" ] && [ "$rc" -eq 0 ] && printf '%s' "$out" | grep -q 'WARN.*não alterei o arquivo'; then pass "7. arquivo inválido intocado, com aviso em português e sem falha"; else bad "7. arquivo inválido (rc=$rc): $out"; fi

# 8. doctor: avisa quando falta, confirma depois da gravação, e --editor none pula.
newws 8
out="$(boot doctor)"
if printf '%s' "$out" | grep -q 'WARN.*wrapper do Gradle sem permissão no editor'; then pass "8. doctor avisa quando falta o hash"; else bad "8. doctor não avisou: $out"; fi
boot editor-config >/dev/null
out="$(boot doctor)"
if printf '%s' "$out" | grep -q 'OK .*wrapper do Gradle permitido'; then pass "8. doctor confirma depois da gravação"; else bad "8. doctor não confirmou: $out"; fi
out="$(boot doctor --editor none)"
if printf '%s' "$out" | grep -q 'configuração do editor ignorada'; then pass "8. --editor none pula a etapa"; else bad "8. --editor none não pulou: $out"; fi

printf '\n'
if [ "$FAILS" -gt 0 ]; then echo "$FAILS falha(s)."; exit 1; fi
echo "Todos os cenários do editor passaram."
