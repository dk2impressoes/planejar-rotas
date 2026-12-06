# © 2026 Grupo DK² — Planejar Rotas com Checklist. Forjada para programar o futuro.
# Gera o APK Android "Rotas DK²" (projeto em android-app). O app inteiro (pasta site, sem a pasta baixar) vai dentro
# do APK: funciona sem navegador e sem depender do site. O site só é usado para trazer versões novas e os dados do dia.
# Também gera android-app\assetlinks.json: publicado em https://grupodk2.com.br/.well-known/assetlinks.json, faz os
# links de viagem abrirem direto no app.
# Precisa: JDK 17, Android SDK e a chave em chave-apk-teste\ (fora do GitHub, ver .gitignore).
# Uso: powershell -NoProfile -File scripts\gerar_apk.ps1 [-Saida <arquivo.apk>]
param([string]$Saida)
$ErrorActionPreference = 'Stop'
$raiz = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$projeto = Join-Path $raiz 'android-app'
$chave = Join-Path $raiz 'chave-apk-teste'
$keystore = Join-Path $chave 'planejar-rotas-teste.keystore'
$senha = Join-Path $chave 'senha.txt'
$alias = 'planejar-rotas'
$pacote = 'br.com.grupodk2.rotasdk2'
$jdk = 'C:\Program Files\Eclipse Adoptium\jdk-17.0.21.10002-hotspot'
$sdk = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
$bt = Join-Path $sdk 'build-tools\36.0.0'
if (-not $Saida) { $Saida = Join-Path $raiz 'site\baixar\planejar-rotas-android.apk' }
$utf8 = New-Object Text.UTF8Encoding $false
foreach ($p in @($keystore, $senha, $jdk, $bt)) { if (-not (Test-Path $p)) { throw "Não encontrei: $p" } }

# 1) Versão do app (13.12.0 -> código 131200).
$texto = [IO.File]::ReadAllText((Join-Path $raiz 'site\js\offline\preparacao.js'))
$versao = [regex]::Match($texto, "VERSAO_APP\s*=\s*'([\d.]+)'").Groups[1].Value
$n = $versao.Split('.') | ForEach-Object { [int]$_ }
$codigo = $n[0] * 10000 + $n[1] * 100 + $n[2]

# 2) O app vai para dentro do APK (assets\app), sempre copiado do zero.
$assets = Join-Path $projeto 'app\src\main\assets\app'
if (Test-Path $assets) { Remove-Item -Recurse -Force $assets }
New-Item -ItemType Directory -Force $assets | Out-Null
Copy-Item (Join-Path $raiz 'site\*') $assets -Recurse
Remove-Item -Recurse -Force (Join-Path $assets 'baixar') -ErrorAction SilentlyContinue

# 3) Compila e assina.
$env:JAVA_HOME = $jdk
$env:Path = (Join-Path $jdk 'bin') + ';' + $env:Path
[IO.File]::WriteAllText((Join-Path $projeto 'local.properties'), 'sdk.dir=' + $sdk.Replace('\', '/') + "`n", $utf8)
Push-Location $projeto
try {
  & .\gradlew.bat assembleRelease --no-daemon -q "-PversaoNome=$versao" "-PversaoCodigo=$codigo"
  if ($LASTEXITCODE) { throw 'Compilação (gradle) falhou' }
  $alinhado = Join-Path $projeto 'app\build\rotas-dk2-alinhado.apk'
  $assinado = Join-Path $projeto 'app\build\rotas-dk2.apk'
  & (Join-Path $bt 'zipalign.exe') -f -p 4 'app\build\outputs\apk\release\app-release-unsigned.apk' $alinhado
  if ($LASTEXITCODE) { throw 'zipalign falhou' }
  & (Join-Path $bt 'apksigner.bat') sign --ks $keystore --ks-key-alias $alias --ks-pass "file:$senha" --out $assinado $alinhado
  if ($LASTEXITCODE) { throw 'Assinatura falhou' }
  $certs = & (Join-Path $bt 'apksigner.bat') verify --print-certs $assinado
  if ($LASTEXITCODE) { throw 'O APK assinado não passou na conferência' }
} finally { Pop-Location }

# 4) assetlinks.json com a impressão digital da chave.
$hex = ([regex]::Match(($certs -join "`n"), 'certificate SHA-256 digest: ([0-9a-f]{64})')).Groups[1].Value.ToUpper()
$digital = ($hex -split '(..)' | Where-Object { $_ }) -join ':'
$links = "[{`n  `"relation`": [`"delegate_permission/common.handle_all_urls`"],`n  `"target`": {`n    `"namespace`": `"android_app`",`n    `"package_name`": `"$pacote`",`n    `"sha256_cert_fingerprints`": [`"$digital`"]`n  }`n}]`n"
[IO.File]::WriteAllText((Join-Path $projeto 'assetlinks.json'), $links, $utf8)

New-Item -ItemType Directory -Force (Split-Path $Saida) | Out-Null
Copy-Item $assinado $Saida -Force
"APK Rotas DK² $versao pronto: $Saida ({0:N0} KB)" -f ((Get-Item $Saida).Length / 1KB)
