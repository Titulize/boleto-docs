<#
  Testes da configuração do editor gravada pelo bootstrap: sha256 do gradle-wrapper.jar em
  java.imports.gradle.wrapper.checksums (ADR 0061).
  Usa um workspace temporário (BOLETO_WORKSPACE_DIR), nunca a pasta do usuário. O comando
  editor-config só grava a configuração do editor; o doctor só lê. Precisa de Node no PATH ou no
  mise do bootstrap (a CI roda depois do install).
  Roda no PowerShell 7 e no Windows PowerShell 5.1:
    pwsh -NoProfile -File bootstrap/tests/editor.tests.ps1
    powershell -NoProfile -ExecutionPolicy Bypass -File bootstrap/tests/editor.tests.ps1
#>
$ErrorActionPreference = 'Continue'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$Boot = Join-Path $Root 'bootstrap\bootstrap.ps1'
$HostExe = (Get-Process -Id $PID).Path
$Key = 'java.imports.gradle.wrapper.checksums'
$Sha = ((Get-Content (Join-Path $Root '.platform\versions.env')) | Where-Object { $_ -like 'GRADLE_WRAPPER_SHA256=*' }) -replace '^GRADLE_WRAPPER_SHA256=', ''
$Tmp = Join-Path ([IO.Path]::GetTempPath()) ('boleto-editor-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force -Path $Tmp | Out-Null
$Enc = New-Object Text.UTF8Encoding($false)
$script:fails = 0
function Pass($name) { Write-Host "[ OK ] $name" }
function Bad($name) { Write-Host "[FAIL] $name"; $script:fails++ }
function Check($name, [bool]$cond) { if ($cond) { Pass $name } else { Bad $name } }
function Sha([string]$p) { (Get-FileHash $p -Algorithm SHA256).Hash }
function New-Ws([string]$n) {
  $ws = Join-Path $Tmp $n
  New-Item -ItemType Directory -Force -Path $ws | Out-Null
  return $ws
}
# PATH sem as pastas do code e do kiro: o doctor consulta as extensões de cada editor encontrado, o que
# demora e não faz parte deste teste.
function Get-PathWithoutEditors {
  $keep = $env:PATH -split ';' | Where-Object { $_ -and -not ((Test-Path (Join-Path $_ 'code.cmd')) -or (Test-Path (Join-Path $_ 'code.exe')) -or (Test-Path (Join-Path $_ 'kiro.cmd')) -or (Test-Path (Join-Path $_ 'kiro.exe'))) }
  return ($keep -join ';')
}
# Roda o bootstrap com o workspace temporário e devolve @{ Code; Out }.
function Run-Boot([string]$ws, [string[]]$bootArgs) {
  $env:BOLETO_WORKSPACE_DIR = $ws
  $oldPath = $env:PATH
  $env:PATH = Get-PathWithoutEditors
  $out = (& $HostExe -NoProfile -ExecutionPolicy Bypass -File $Boot @bootArgs 2>&1 | ForEach-Object { "$_" }) -join "`n"
  $code = $LASTEXITCODE
  $env:PATH = $oldPath
  Remove-Item Env:BOLETO_WORKSPACE_DIR -ErrorAction SilentlyContinue
  return @{ Code = $code; Out = $out }
}
function Read-Text([string]$p) { [IO.File]::ReadAllText($p) }

if (-not $Sha) { Write-Host '[FAIL] GRADLE_WRAPPER_SHA256 ausente em .platform\versions.env'; exit 1 }
try {
  # 1. Sem arquivo: cria a pasta .vscode e o settings.json na raiz; sem boleto-backend, só a raiz.
  $ws = New-Ws 'ws1'
  $r = Run-Boot $ws @('editor-config')
  $f = Join-Path $ws '.vscode\settings.json'
  Check '1. cria o settings.json da raiz com o sha256' ((Test-Path $f) -and (Read-Text $f).Contains($Sha) -and (Read-Text $f).Contains("`"$Key`""))
  Check '1. sem boleto-backend não grava nele' (-not (Test-Path (Join-Path $ws 'boleto-backend')))

  # 2. Com o boleto-backend (repositório): grava nos dois.
  $ws = New-Ws 'ws2'
  & git init -q (Join-Path $ws 'boleto-backend')
  $null = Run-Boot $ws @('editor-config')
  $f1 = Join-Path $ws '.vscode\settings.json'
  $f2 = Join-Path $ws 'boleto-backend\.vscode\settings.json'
  Check '2. grava na raiz e no boleto-backend' ((Test-Path $f1) -and (Test-Path $f2) -and (Read-Text $f1).Contains($Sha) -and (Read-Text $f2).Contains($Sha))

  # 3. Idempotência.
  $s1 = Sha $f1; $s2 = Sha $f2
  $r = Run-Boot $ws @('editor-config')
  Check '3. segunda execução não altera os arquivos' (((Sha $f1) -eq $s1) -and ((Sha $f2) -eq $s2) -and $r.Out.Contains('sem alterações'))

  # 4. Arquivo do usuário com comentários e outras chaves: tudo preservado.
  $ws = New-Ws 'ws4'
  New-Item -ItemType Directory -Force -Path (Join-Path $ws '.vscode') | Out-Null
  $f = Join-Path $ws '.vscode\settings.json'
  $a = 'a' * 64
  $user = "{`r`n  // meu comentário`r`n  `"editor.formatOnSave`": true,`r`n  `"files.autoSave`": `"afterDelay`", /* outro */`r`n  `"$Key`": [`r`n    { `"sha256`": `"$a`", `"allowed`": true }`r`n  ]`r`n}`r`n"
  [IO.File]::WriteAllText($f, $user, $Enc)
  $null = Run-Boot $ws @('editor-config')
  $t = Read-Text $f
  Check '4. preserva comentários, outras chaves e hashes antigos, e acrescenta o novo' ($t.Contains('// meu comentário') -and $t.Contains('/* outro */') -and $t.Contains('"editor.formatOnSave": true,') -and $t.Contains('"files.autoSave": "afterDelay"') -and $t.Contains($a) -and $t.Contains($Sha))
  Check '4. mantém as quebras de linha CRLF do arquivo' (-not [regex]::IsMatch($t, '(?<!\r)\n'))

  # 5. Hash já permitido: arquivo igual byte a byte.
  $ws = New-Ws 'ws5'
  New-Item -ItemType Directory -Force -Path (Join-Path $ws '.vscode') | Out-Null
  $f = Join-Path $ws '.vscode\settings.json'
  [IO.File]::WriteAllText($f, "{`n  `"$Key`": [{ `"sha256`": `"$Sha`", `"allowed`": true }]`n}`n", $Enc)
  $s1 = Sha $f
  $null = Run-Boot $ws @('editor-config')
  Check '5. hash já permitido: arquivo intocado' ((Sha $f) -eq $s1)

  # 6. allowed:false: a decisão do dev vale.
  $ws = New-Ws 'ws6'
  New-Item -ItemType Directory -Force -Path (Join-Path $ws '.vscode') | Out-Null
  $f = Join-Path $ws '.vscode\settings.json'
  [IO.File]::WriteAllText($f, "{ `"$Key`": [{ `"sha256`": `"$Sha`", `"allowed`": false }] }`n", $Enc)
  $s1 = Sha $f
  $r = Run-Boot $ws @('editor-config')
  Check '6. allowed false mantido e avisado' (((Sha $f) -eq $s1) -and $r.Out.Contains('allowed": false'))

  # 7. Arquivo inválido: não é tocado, o bootstrap avisa e segue.
  $ws = New-Ws 'ws7'
  New-Item -ItemType Directory -Force -Path (Join-Path $ws '.vscode') | Out-Null
  $f = Join-Path $ws '.vscode\settings.json'
  [IO.File]::WriteAllText($f, "{ `"a`": 1, // sem fechar`n", $Enc)
  $s1 = Sha $f
  $r = Run-Boot $ws @('editor-config')
  Check '7. arquivo inválido intocado, com aviso em português e sem falha' (((Sha $f) -eq $s1) -and $r.Code -eq 0 -and $r.Out.Contains('não alterei o arquivo'))

  # 8. doctor: avisa quando falta, confirma depois da gravação, e -Editor none pula.
  $ws = New-Ws 'ws8'
  $r = Run-Boot $ws @('doctor')
  Check '8. doctor avisa quando falta o hash' $r.Out.Contains('wrapper do Gradle sem permissão no editor')
  $null = Run-Boot $ws @('editor-config')
  $r = Run-Boot $ws @('doctor')
  Check '8. doctor confirma depois da gravação' $r.Out.Contains('wrapper do Gradle permitido')
  $r = Run-Boot $ws @('doctor', '-Editor', 'none')
  Check '8. -Editor none pula a etapa' $r.Out.Contains('configuração do editor ignorada')
}
finally {
  Remove-Item -Recurse -Force $Tmp -ErrorAction SilentlyContinue
}
Write-Host ''
if ($script:fails -gt 0) { Write-Host "$($script:fails) falha(s)."; exit 1 }
Write-Host 'Todos os cenários do editor passaram.'
exit 0
