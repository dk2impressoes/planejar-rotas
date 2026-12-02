# © 2026 Grupo DK² — Planejar Rotas com Checklist. Forjada para programar o futuro.
# Gera os pacotes para entregar (pasta dist/), com nomes fáceis de reconhecer por quem não é da área:
#   "Planejar Rotas - INSTALAR no Windows.exe"                          programa de um arquivo só (instala e abre o app)
#   "Planejar Rotas - Guia como manter online.pdf"                      guia simples (docs/como-manter-online.html)
#   PlanejarRotas-Repositorio.zip                                       projeto completo para publicar no GitHub
# e copia os instaladores para site/baixar/ (página "Baixar e instalar" do app; fora do cache offline).
$ErrorActionPreference = 'Stop'
$raiz = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$dist = Join-Path $raiz 'dist'
New-Item -ItemType Directory -Force $dist | Out-Null
# Limpa o que for possível (uma pasta aberta no Explorer não impede a geração).
Get-ChildItem $dist | ForEach-Object { try { Remove-Item -Recurse -Force $_.FullName -ErrorAction Stop } catch { } }
$utf8Bom = New-Object Text.UTF8Encoding($true)
$nomeExe = 'Planejar Rotas - INSTALAR no Windows.exe'
$nomePdf = 'Planejar Rotas - Guia como manter online.pdf'

# 1) Manifesto atualizado (versão do cache e códigos de verificação).
& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'gerar_manifesto.ps1')

# 2) Programa do Windows (instalador e app num arquivo só; sem PowerShell nem scripts dentro).
$exe = Join-Path $dist $nomeExe
& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'gerar_exe.ps1') -Saida $exe
if (-not (Test-Path $exe)) { throw 'O programa .exe não foi gerado.' }

# 3) PDF "Como manter online" (Edge sem janela imprime o HTML em PDF).
$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
$pdf = Join-Path $dist $nomePdf
$html = (Join-Path $raiz 'docs\como-manter-online.html')
$perfil = Join-Path $env:TEMP ('pr-edge-' + [guid]::NewGuid())
& $edge --headless=new --disable-gpu --no-pdf-header-footer "--user-data-dir=$perfil" "--print-to-pdf=$pdf" ("file:///" + $html.Replace('\', '/')) | Out-Null
for ($i = 0; $i -lt 40 -and -not (Test-Path $pdf); $i++) { Start-Sleep -Milliseconds 500 }
Remove-Item -Recurse -Force $perfil -ErrorAction SilentlyContinue
if (-not (Test-Path $pdf)) { throw 'PDF não foi gerado.' }

# 4) Cópias para o site (página "Instalar aplicativo"): endereços simples; o nome amigável vem no download.
$baixar = Join-Path $raiz 'site\baixar'
New-Item -ItemType Directory -Force $baixar | Out-Null
Copy-Item $exe (Join-Path $baixar 'planejar-rotas-windows.exe') -Force
Copy-Item $pdf (Join-Path $baixar 'planejar-rotas-guia.pdf') -Force

# 5) Repositório completo para publicar (sem pastas locais e sem avisos temporários).
$repo = Join-Path $dist 'repositorio'
New-Item -ItemType Directory -Force $repo | Out-Null
foreach ($item in Get-ChildItem $raiz -Force) {
  if ($item.Name -in @('dist', '.claude', '__pycache__')) { continue }
  Copy-Item $item.FullName (Join-Path $repo $item.Name) -Recurse -Force
}
Get-ChildItem $repo -Recurse -Directory -Filter '__pycache__' | Remove-Item -Recurse -Force
Remove-Item (Join-Path $repo 'dados-estado\avisos.md') -ErrorAction SilentlyContinue
Compress-Archive -Path (Join-Path $repo '*') -DestinationPath (Join-Path $dist 'PlanejarRotas-Repositorio.zip') -Force
Remove-Item -Recurse -Force $repo

Get-ChildItem $dist -File | ForEach-Object { "{0,-66} {1,8:N0} KB" -f $_.Name, ($_.Length / 1KB) }
