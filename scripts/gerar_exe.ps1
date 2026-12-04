# © 2026 Grupo DK² — Planejar Rotas com Checklist. Forjada para programar o futuro.
# Gera o programa do Windows (instalador e app num arquivo só) a partir de instalador-exe/PlanejarRotas.cs.
# Usa o compilador C# que já vem no Windows (.NET Framework 4). Sem PowerShell no programa gerado.
# Uso: powershell -NoProfile -File scripts\gerar_exe.ps1 [-Saida <arquivo.exe>]
param([string]$Saida)
$ErrorActionPreference = 'Stop'
$raiz = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
if (-not $Saida) { $Saida = Join-Path $raiz 'site\baixar\planejar-rotas-windows.exe' }
$Saida = [IO.Path]::GetFullPath($Saida)
$temp = Join-Path $env:TEMP ('pr-exe-' + [guid]::NewGuid())
New-Item -ItemType Directory -Force (Join-Path $temp 'app') | Out-Null
try {
  # 1) O app (pasta site, sem os instaladores) vai dentro do programa como "app.zip".
  Copy-Item (Join-Path $raiz 'site\*') (Join-Path $temp 'app') -Recurse
  Remove-Item -Recurse -Force (Join-Path $temp 'app\baixar') -ErrorAction SilentlyContinue
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $zip = Join-Path $temp 'app.zip'
  [IO.Compression.ZipFile]::CreateFromDirectory((Join-Path $temp 'app'), $zip)

  # 2) Ícone .ico (PNG de 256 px dentro do .ico).
  Add-Type -AssemblyName System.Drawing
  $png = New-Object System.Drawing.Bitmap 256, 256
  $g = [System.Drawing.Graphics]::FromImage($png)
  $g.InterpolationMode = 'HighQualityBicubic'
  $g.DrawImage([System.Drawing.Image]::FromFile((Join-Path $raiz 'site\icons\icon-512.png')), 0, 0, 256, 256)
  $ms = New-Object IO.MemoryStream
  $png.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
  $bytes = $ms.ToArray()
  $ico = Join-Path $temp 'planejar-rotas.ico'
  $f = [IO.File]::Create($ico); $w = New-Object IO.BinaryWriter $f
  $w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]1)
  $w.Write([byte]0); $w.Write([byte]0); $w.Write([byte]0); $w.Write([byte]0)
  $w.Write([uint16]1); $w.Write([uint16]32); $w.Write([uint32]$bytes.Length); $w.Write([uint32]22)
  $w.Write($bytes); $w.Close()

  # 3) Compila.
  $csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
  if (-not (Test-Path $csc)) { $csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe' }
  New-Item -ItemType Directory -Force (Split-Path $Saida) | Out-Null
  # As bibliotecas do WebView2 (janela própria) vão dentro do .exe; o programa as grava na pasta dele.
  $wv2 = Join-Path $raiz 'instalador-exe\webview2'
  $recursos = @(
    "/resource:$wv2\Microsoft.Web.WebView2.Core.dll,wv2/Microsoft.Web.WebView2.Core.dll",
    "/resource:$wv2\Microsoft.Web.WebView2.WinForms.dll,wv2/Microsoft.Web.WebView2.WinForms.dll",
    "/resource:$wv2\WebView2Loader-x64.dll,wv2/WebView2Loader-x64.dll",
    "/resource:$wv2\WebView2Loader-x86.dll,wv2/WebView2Loader-x86.dll",
    "/resource:$wv2\WebView2Loader-arm64.dll,wv2/WebView2Loader-arm64.dll",
    "/resource:$wv2\LICENCA-MICROSOFT.txt,wv2/LICENCA-WEBVIEW2.txt")
  & $csc /nologo /target:winexe /optimize+ /codepage:65001 "/out:$Saida" "/win32icon:$ico" "/resource:$zip,app.zip" @recursos `
    /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll /r:System.Windows.Forms.dll /r:System.Web.Extensions.dll `
    /r:System.Drawing.dll "/r:$wv2\Microsoft.Web.WebView2.Core.dll" "/r:$wv2\Microsoft.Web.WebView2.WinForms.dll" `
    (Join-Path $raiz 'instalador-exe\PlanejarRotas.cs')
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path $Saida)) { throw 'O programa .exe não foi gerado.' }
  "Gerado: $Saida ({0:N0} KB)" -f ((Get-Item $Saida).Length / 1KB)
} finally {
  Remove-Item -Recurse -Force $temp -ErrorAction SilentlyContinue
}
