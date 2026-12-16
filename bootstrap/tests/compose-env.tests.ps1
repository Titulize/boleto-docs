<#
  Testes do `compose-env` do bootstrap.ps1 (também mostrado pelo doctor): variáveis do Compose definidas no
  terminal, com aviso para *_CONTEXT dentro de .worktrees (ADR 0083). Só lê o ambiente, não grava nada.
  Roda no PowerShell 7 e no Windows PowerShell 5.1:
    pwsh -NoProfile -File bootstrap/tests/compose-env.tests.ps1
    powershell -NoProfile -ExecutionPolicy Bypass -File bootstrap/tests/compose-env.tests.ps1
#>
$ErrorActionPreference = 'Stop'
$boot = (Resolve-Path (Join-Path $PSScriptRoot '..\bootstrap.ps1')).Path
$host_exe = if ($PSVersionTable.PSVersion.Major -ge 6) { 'pwsh' } else { 'powershell' }
$tmp = Join-Path ([IO.Path]::GetTempPath()) ("compose-env-" + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tmp | Out-Null
$managed = 'BACKEND_CONTEXT', 'MIGRATIONS_CONTEXT', 'FRONTEND_CONTEXT', 'BOLETO_PERMITIR_WORKTREE', 'COMPOSE_PROFILES',
  'COMPOSE_PROJECT_NAME', 'POSTGRES_PORT', 'VALKEY_PORT', 'MAILPIT_SMTP_PORT', 'MAILPIT_UI_PORT', 'BACKEND_PORT',
  'FRONTEND_PORT', 'DOCS_PORT', 'GRAFANA_PORT', 'POSTGRES_PASSWORD'
$saved = @{}
foreach ($n in $managed) { $saved[$n] = [Environment]::GetEnvironmentVariable($n, 'Process') }
$fails = 0
function Check($name, $ok, $detail) {
  if ($ok) { Write-Host "[ OK ] $name" } else { Write-Host "[FAIL] $name`n       $detail"; $script:fails++ }
}
# Roda o comando num processo filho com as variáveis do cenário (as demais do Compose ficam limpas).
function Run($vars) {
  foreach ($n in $managed) { Remove-Item "Env:$n" -ErrorAction SilentlyContinue }
  foreach ($k in $vars.Keys) { [Environment]::SetEnvironmentVariable($k, $vars[$k], 'Process') }
  $env:BOLETO_DEV_HOME = Join-Path $tmp 'home'
  $out = & $host_exe -NoProfile -ExecutionPolicy Bypass -File $boot compose-env 2>&1 | Out-String
  return @{ Code = $LASTEXITCODE; Out = $out }
}
try {
  $r = Run @{}
  Check '1. sem variáveis: tudo em ordem' ($r.Code -eq 0 -and $r.Out -match 'nenhuma variável do Compose definida') $r.Out
  $r = Run @{ FRONTEND_CONTEXT = 'C:\ws\boleto-frontend\.worktrees\task-13' }
  Check '2. avisa *_CONTEXT dentro de .worktrees' ($r.Code -eq 0 -and $r.Out -match 'FRONTEND_CONTEXT=C:\\ws\\boleto-frontend\\\.worktrees\\task-13 fica dentro de \.worktrees: o Compose vai recusar' -and $r.Out -match 'Remove-Item Env:FRONTEND_CONTEXT') $r.Out
  $r = Run @{ BACKEND_CONTEXT = 'C:\ws\boleto-backend\.worktrees\x'; BOLETO_PERMITIR_WORKTREE = '1' }
  Check '3. mostra a liberação ativa' ($r.Out -match 'liberado por BOLETO_PERMITIR_WORKTREE=1' -and $r.Out -match 'recusa de \.worktrees está liberada') $r.Out
  $r = Run @{ MIGRATIONS_CONTEXT = (Join-Path $tmp 'nao-existe') }
  Check '4. avisa pasta inexistente' ($r.Out -match "MIGRATIONS_CONTEXT=.* não existe: o build falha com 'unable to prepare context'") $r.Out
  New-Item -ItemType Directory -Path (Join-Path $tmp 'repo') | Out-Null
  $r = Run @{ BACKEND_CONTEXT = (Join-Path $tmp 'repo') }
  Check '5. pasta existente: só avisa que sobrepõe o .env' ($r.Out -match 'definida neste terminal \(vale mais que o \.env\)' -and $r.Out -notmatch 'não existe') $r.Out
  $r = Run @{ COMPOSE_PROFILES = 'docs'; FRONTEND_PORT = '24200' }
  Check '6. COMPOSE_* e *_PORT aparecem sem aviso' ($r.Out -match 'COMPOSE_PROFILES=docs' -and $r.Out -match 'FRONTEND_PORT=24200' -and $r.Out -notmatch 'WARN') $r.Out
  $r = Run @{ POSTGRES_PASSWORD = 'segredo-de-teste' }
  Check '7. não mostra variáveis fora da lista' ($r.Out -notmatch 'segredo-de-teste') $r.Out
} finally {
  foreach ($n in $managed) {
    Remove-Item "Env:$n" -ErrorAction SilentlyContinue
    if ($null -ne $saved[$n]) { [Environment]::SetEnvironmentVariable($n, $saved[$n], 'Process') }
  }
  Remove-Item Env:BOLETO_DEV_HOME -ErrorAction SilentlyContinue
  Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
}
if ($fails -gt 0) { Write-Host "`n$fails falha(s)."; exit 1 }
Write-Host "`nTudo certo."