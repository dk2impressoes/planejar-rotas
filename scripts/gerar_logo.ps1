# © 2026 Grupo DK² — Planejar Rotas com Checklist
# Gera a abertura e os ícones do app a partir da logo do Grupo DK² (marca/logo-grupo-dk2.jpg).
#   site/icons/abertura-dk2.jpg      medalhão com o lema escrito embaixo (tela de abertura e "Sobre").
#                                    O lema da logo original é antigo: o novo é escrito aqui ($Lema).
#   site/icons/marca-dk2-192.png     medalhão (rodapé da assinatura)
param([string]$Logo = (Join-Path $PSScriptRoot '..\marca\logo-grupo-dk2.jpg'), [string]$Lema = 'Forjada para mudar seu futuro!')
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$saida = Join-Path $PSScriptRoot '..\site\icons'
$src = [System.Drawing.Image]::FromFile((Resolve-Path $Logo))

function Salvar-Recorte($recorte, $largura, $altura, $arquivo, $fundo = [System.Drawing.Color]::White, $escala = 1.0, $formato = 'png') {
  $bmp = New-Object System.Drawing.Bitmap $largura, $altura
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = 'HighQualityBicubic'; $g.SmoothingMode = 'HighQuality'; $g.PixelOffsetMode = 'HighQuality'
  $g.Clear($fundo)
  $w = [int]($largura * $escala); $h = [int]($altura * $escala)
  $g.DrawImage($src, (New-Object System.Drawing.Rectangle ([int](($largura - $w) / 2)), ([int](($altura - $h) / 2)), $w, $h), $recorte, [System.Drawing.GraphicsUnit]::Pixel)
  $g.Dispose()
  $destino = Join-Path $saida $arquivo
  if ($formato -eq 'jpg') {
    $codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object MimeType -eq 'image/jpeg'
    $p = New-Object System.Drawing.Imaging.EncoderParameters 1
    $p.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 82L
    $bmp.Save($destino, $codec, $p)
  } else { $bmp.Save($destino, [System.Drawing.Imaging.ImageFormat]::Png) }
  $bmp.Dispose()
  '{0,-28} {1,6:N0} KB' -f $arquivo, ((Get-Item $destino).Length / 1KB)
}

# Proporções medidas na logo original (1376 x 768): medalhão e logo com o lema.
$k = $src.Width / 1376
$medalhao = New-Object System.Drawing.Rectangle ([int](377 * $k)), ([int](13 * $k)), ([int](620 * $k)), ([int](620 * $k))
$inteira = New-Object System.Drawing.Rectangle ([int](368 * $k)), ([int](8 * $k)), ([int](640 * $k)), ([int](716 * $k))

# Abertura: medalhão com a faixa "GRUPO DK²" (sem o lema antigo da logo) e o lema novo escrito embaixo.
$semLema = New-Object System.Drawing.Rectangle ([int](368 * $k)), ([int](8 * $k)), ([int](640 * $k)), ([int](628 * $k))
$bmp = New-Object System.Drawing.Bitmap 480, 537
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.InterpolationMode = 'HighQualityBicubic'; $g.SmoothingMode = 'HighQuality'; $g.PixelOffsetMode = 'HighQuality'
$g.TextRenderingHint = 'AntiAliasGridFit'
$g.Clear([System.Drawing.Color]::White)
$g.DrawImage($src, (New-Object System.Drawing.Rectangle 0, 0, 480, 471), $semLema, [System.Drawing.GraphicsUnit]::Pixel)
$fonte = New-Object System.Drawing.Font 'Georgia', 25, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
$formatoTexto = New-Object System.Drawing.StringFormat
$formatoTexto.Alignment = 'Center'; $formatoTexto.LineAlignment = 'Center'
$cor = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(31, 31, 40))
$g.DrawString($Lema, $fonte, $cor, (New-Object System.Drawing.RectangleF 0, 476, 480, 54), $formatoTexto)
$g.Dispose()
$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object MimeType -eq 'image/jpeg'
$p = New-Object System.Drawing.Imaging.EncoderParameters 1
$p.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 82L
$destino = Join-Path $saida 'abertura-dk2.jpg'
$bmp.Save($destino, $codec, $p); $bmp.Dispose()
'{0,-28} {1,6:N0} KB' -f 'abertura-dk2.jpg', ((Get-Item $destino).Length / 1KB)
Salvar-Recorte $medalhao 192 192 'marca-dk2-192.png'
# Os ícones do app (icon-*.png, favicon) vêm de scripts/gerar_icones.ps1.
$src.Dispose()
