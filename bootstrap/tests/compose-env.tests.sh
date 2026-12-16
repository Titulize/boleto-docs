#!/usr/bin/env bash
# Testes do `compose-env` do bootstrap (também mostrado pelo doctor): variáveis do Compose definidas no
# terminal, com aviso para *_CONTEXT dentro de .worktrees (ADR 0083). Só lê o ambiente, não grava nada.
#
#   bash bootstrap/tests/compose-env.tests.sh
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
BOOT="$ROOT/bootstrap/bootstrap.sh"
FAILS=0
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
pass() { printf '[ OK ] %s\n' "$1"; }
bad() { printf '[FAIL] %s\n' "$1"; FAILS=$((FAILS + 1)); }
# Roda o comando num ambiente limpo de variáveis do Compose, mais as que o cenário define.
run() {
  env -u BACKEND_CONTEXT -u MIGRATIONS_CONTEXT -u FRONTEND_CONTEXT -u BOLETO_PERMITIR_WORKTREE \
    -u COMPOSE_PROFILES -u COMPOSE_PROJECT_NAME -u POSTGRES_PORT -u VALKEY_PORT -u MAILPIT_SMTP_PORT \
    -u MAILPIT_UI_PORT -u BACKEND_PORT -u FRONTEND_PORT -u DOCS_PORT -u GRAFANA_PORT \
    BOLETO_DEV_HOME="$TMP/home" "$@" bash "$BOOT" compose-env 2>&1
}
# 1. Nada definido: OK e código 0.
out="$(run)"; rc=$?
if [ "$rc" -eq 0 ] && printf '%s' "$out" | grep -q 'nenhuma variável do Compose definida'; then pass "1. sem variáveis: tudo em ordem"; else bad "1. esperava 'nenhuma variável' (rc=$rc): $out"; fi
# 2. *_CONTEXT dentro de .worktrees: aviso (código 0), com o nome, o valor e o remédio.
out="$(run FRONTEND_CONTEXT=/ws/boleto-frontend/.worktrees/task-13)"; rc=$?
if [ "$rc" -eq 0 ] && printf '%s' "$out" | grep -q 'WARN.*FRONTEND_CONTEXT=/ws/boleto-frontend/.worktrees/task-13 fica dentro de .worktrees: o Compose vai recusar' \
  && printf '%s' "$out" | grep -q 'unset FRONTEND_CONTEXT'; then pass "2. avisa *_CONTEXT dentro de .worktrees"; else bad "2. sem o aviso esperado (rc=$rc): $out"; fi
# 3. Com a liberação, o aviso muda de texto e a liberação também é apontada.
out="$(run BACKEND_CONTEXT=/ws/boleto-backend/.worktrees/x BOLETO_PERMITIR_WORKTREE=1)"
if printf '%s' "$out" | grep -q 'liberado por BOLETO_PERMITIR_WORKTREE=1' && printf '%s' "$out" | grep -q 'recusa de .worktrees está liberada'; then pass "3. mostra a liberação ativa"; else bad "3. sem o texto da liberação: $out"; fi
# 4. Pasta que não existe: aviso com o erro conhecido do build.
out="$(run MIGRATIONS_CONTEXT="$TMP/nao-existe")"
if printf '%s' "$out" | grep -q "WARN.*MIGRATIONS_CONTEXT=.* não existe: o build falha com 'unable to prepare context'"; then pass "4. avisa pasta inexistente"; else bad "4. sem o aviso de pasta inexistente: $out"; fi
# 5. Pasta que existe fora de .worktrees: só avisa que a variável sobrepõe o .env.
mkdir -p "$TMP/repo"
out="$(run BACKEND_CONTEXT="$TMP/repo")"
if printf '%s' "$out" | grep -q 'definida neste terminal (vale mais que o .env)' && ! printf '%s' "$out" | grep -q 'não existe'; then pass "5. pasta existente: só avisa que sobrepõe o .env"; else bad "5. saída inesperada: $out"; fi
# 6. COMPOSE_* e *_PORT aparecem como informação, sem aviso.
out="$(run COMPOSE_PROFILES=docs FRONTEND_PORT=24200)"
if printf '%s' "$out" | grep -q 'COMPOSE_PROFILES=docs' && printf '%s' "$out" | grep -q 'FRONTEND_PORT=24200' && ! printf '%s' "$out" | grep -q 'WARN'; then pass "6. COMPOSE_* e *_PORT aparecem sem aviso"; else bad "6. saída inesperada: $out"; fi
# 7. Variável fora da lista (senha, por exemplo) nunca é mostrada.
out="$(run POSTGRES_PASSWORD=segredo-de-teste)"
if ! printf '%s' "$out" | grep -q 'segredo-de-teste'; then pass "7. não mostra variáveis fora da lista"; else bad "7. vazou valor fora da lista: $out"; fi
[ "$FAILS" -eq 0 ] || { printf '\n%d falha(s).\n' "$FAILS"; exit 1; }
printf '\nTudo certo.\n'