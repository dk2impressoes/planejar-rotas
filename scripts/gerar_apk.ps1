# © 2026 Grupo DK² — Planejar Rotas com Checklist. Forjada para programar o futuro.
# Gera o APK Android (TWA: o app publicado aberto pelo Chrome, sem barra de endereço quando o site confirma o app).
# O endereço do app fica SÓ aqui (-Endereco). Para mudar de endereço (ex.: domínio próprio), rode de novo com o novo
# endereço e publique o android-twa\assetlinks.json gerado em <raiz do domínio>/.well-known/assetlinks.json.
# Precisa: Node + @bubblewrap/cli, JDK 17, Android SDK e a chave em chave-apk-teste\ (fora do GitHub, ver .gitignore).
# Uso: powershell -NoProfile -File scripts\gerar_apk.ps1 [-Endereco https://dk2impressoes.github.io/planejar-rotas/]
param([string]$Endereco = 'https://dk2impressoes.github.io/planejar-rotas/')
$ErrorActionPreference = 'Stop'
$raiz = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$twa = Join-Path $raiz 'android-twa'
$chave = Join-Path $raiz 'chave-apk-teste'
$keystore = Join-Path $chave 'planejar-rotas-teste.keystore'
$senha = Join-Path $chave 'senha.txt'
$alias = 'planejar-rotas'
$jdk = 'C:\Program Files\Eclipse Adoptium\jdk-17.0.21.10002-hotspot'
$sdk = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
$bt = Join-Path $sdk 'build-tools\36.0.0'
$saida = Join-Path $raiz 'site\baixar\planejar-rotas-android.apk'
$utf8 = New-Object Text.UTF8Encoding $false
foreach ($p in @($keystore, $senha, $jdk, $bt)) { if (-not (Test-Path $p)) { throw "Não encontrei: $p" } }

# 1) Endereço e versão no twa-manifest.json (a versão vem do app: 13.9.0 -> código 130900).
$u = [Uri]$Endereco
if ($u.Scheme -ne 'https' -or -not $Endereco.EndsWith('/')) { throw 'O endereço precisa começar com https:// e terminar com /' }
$texto = [IO.File]::ReadAllText((Join-Path $raiz 'site\js\offline\preparacao.js'))
$versao = [regex]::Match($texto, "VERSAO_APP\s*=\s*'([\d.]+)'").Groups[1].Value
$n = $versao.Split('.') | ForEach-Object { [int]$_ }
$m = Get-Content (Join-Path $twa 'twa-manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$m.host = $u.Host
$m.startUrl = $u.AbsolutePath
$m.fullScopeUrl = $Endereco
$m.webManifestUrl = $Endereco + 'manifest.webmanifest'
$m.iconUrl = $Endereco + 'icons/icon-512.png'
$m.maskableIconUrl = $Endereco + 'icons/icon-maskable-512.png'
$m.appVersionName = $versao; $m.appVersion = $versao
$m.appVersionCode = $n[0] * 10000 + $n[1] * 100 + $n[2]
[IO.File]::WriteAllText((Join-Path $twa 'twa-manifest.json'), ($m | ConvertTo-Json -Depth 10), $utf8)

# 2) Projeto Android a partir do twa-manifest.json, compilação e assinatura.
$env:JAVA_HOME = $jdk
$env:Path = (Join-Path $jdk 'bin') + ';' + $env:Path
Push-Location $twa
try {
  & bubblewrap update --skipVersionUpgrade --manifest=./twa-manifest.json
  if ($LASTEXITCODE) { throw 'bubblewrap update falhou' }
  [IO.File]::WriteAllText((Join-Path $twa 'local.properties'), 'sdk.dir=' + $sdk.Replace('\', '/') + "`n", $utf8)
  & .\gradlew.bat assembleRelease --no-daemon -q
  if ($LASTEXITCODE) { throw 'Compilação (gradle) falhou' }
  $alinhado = Join-Path $twa 'app-release-aligned.apk'
  $assinado = Join-Path $twa 'app-release-signed.apk'
  & (Join-Path $bt 'zipalign.exe') -f -p 4 'app\build\outputs\apk\release\app-release-unsigned.apk' $alinhado
  if ($LASTEXITCODE) { throw 'zipalign falhou' }
  & (Join-Path $bt 'apksigner.bat') sign --ks $keystore --ks-key-alias $alias --ks-pass "file:$senha" --out $assinado $alinhado
  if ($LASTEXITCODE) { throw 'Assinatura falhou' }
  $certs = & (Join-Path $bt 'apksigner.bat') verify --print-certs $assinado
  if ($LASTEXITCODE) { throw 'O APK assinado não passou na conferência' }
} finally { Pop-Location }

# 3) assetlinks.json com a impressão digital da chave (vai na raiz do domínio, em /.well-known/).
$hex = ([regex]::Match(($certs -join "`n"), 'certificate SHA-256 digest: ([0-9a-f]{64})')).Groups[1].Value.ToUpper()
$digital = ($hex -split '(..)' | Where-Object { $_ }) -join ':'
$links = "[{`n  `"relation`": [`"delegate_permission/common.handle_all_urls`"],`n  `"target`": {`n    `"namespace`": `"android_app`",`n    `"package_name`": `"$($m.packageId)`",`n    `"sha256_cert_fingerprints`": [`"$digital`"]`n  }`n}]`n"
[IO.File]::WriteAllText((Join-Path $twa 'assetlinks.json'), $links, $utf8)

Copy-Item $assinado $saida -Force
Write-Host "APK $versao pronto: $saida"
Write-Host "Endereço: $Endereco"
Write-Host "Publique android-twa\assetlinks.json em https://$($u.Host)/.well-known/assetlinks.json para os links abrirem no app."
