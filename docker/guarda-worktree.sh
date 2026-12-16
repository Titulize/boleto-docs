#!/bin/sh
# Guarda do Compose (ADR 0083): recusa um caminho de build dentro de .worktrees.
#
# Roda no serviço `guarda-worktree` antes do flyway, do backend e do frontend. Lê BACKEND_CONTEXT,
# MIGRATIONS_CONTEXT e FRONTEND_CONTEXT como o Compose os recebeu (variável do terminal, do .env ou o
# padrão) e sai com 1 se algum apontar para dentro de .worktrees. BOLETO_PERMITIR_WORKTREE=1 libera.
set -eu
if [ "${BOLETO_PERMITIR_WORKTREE:-}" = "1" ]; then
  echo "Aviso: BOLETO_PERMITIR_WORKTREE=1, a checagem de .worktrees foi liberada."
  exit 0
fi
achados=""
for par in "BACKEND_CONTEXT=${BACKEND_CONTEXT:-}" "MIGRATIONS_CONTEXT=${MIGRATIONS_CONTEXT:-}" "FRONTEND_CONTEXT=${FRONTEND_CONTEXT:-}"; do
  case "$par" in
    *.worktrees*) achados="$achados  $par
" ;;
  esac
done
if [ -n "$achados" ]; then
  {
    echo "ERRO: caminho de build dentro de .worktrees."
    printf '%s' "$achados"
    echo "Um worktree costuma ser apagado depois do trabalho e a imagem sairia do código de outra branch."
    echo "Provável causa: variável *_CONTEXT esquecida neste terminal. Para limpar:"
    echo "  PowerShell: Remove-Item Env:BACKEND_CONTEXT, Env:MIGRATIONS_CONTEXT, Env:FRONTEND_CONTEXT"
    echo "  Bash:       unset BACKEND_CONTEXT MIGRATIONS_CONTEXT FRONTEND_CONTEXT"
    echo "Se o worktree é de propósito (demonstração), defina BOLETO_PERMITIR_WORKTREE=1."
  } >&2
  exit 1
fi
echo "OK: nenhum caminho de build dentro de .worktrees."