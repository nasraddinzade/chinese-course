# Рисует иконку и кладёт ярлык «Китайский» на рабочий стол.   powershell -ExecutionPolicy Bypass -File scripts\shortcut.ps1
param([ValidateSet('ru', 'az', 'en')][string]$Lang = 'ru')
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent; $ico = Join-Path $PSScriptRoot 'course.ico'
Add-Type -AssemblyName System.Drawing

function New-IconImage([int]$s) {
  $b = New-Object Drawing.Bitmap $s, $s; $g = [Drawing.Graphics]::FromImage($b); $g.SmoothingMode = 'AntiAlias'
  $r = [single]($s * 0.44); $w = [single]($s - 1); $p = New-Object Drawing.Drawing2D.GraphicsPath
  $p.AddArc(0, 0, $r, $r, 180, 90); $p.AddArc($w - $r, 0, $r, $r, 270, 90); $p.AddArc($w - $r, $w - $r, $r, $r, 0, 90); $p.AddArc(0, $w - $r, $r, $r, 90, 90); $p.CloseFigure()
  $g.FillPath((New-Object Drawing.SolidBrush ([Drawing.ColorTranslator]::FromHtml('#14463a'))), $p)
  # Четыре тона: ровно, вверх, вниз-вверх, вниз. На мелкой иконке они сливаются, там только третий.
  if ($s -ge 48) { $tones = @(@('#f0b45a', .13, .30, .43, .30), @('#7fd6a0', .57, .42, .87, .18), @('#9dbcff', .13, .60, .25, .82, .43, .56), @('#eba0d8', .57, .58, .87, .82)) } else { $tones = @(, @('#f3f6f4', .22, .34, .44, .72, .80, .26)) }
  foreach ($t in $tones) {
    $pen = New-Object Drawing.Pen ([Drawing.ColorTranslator]::FromHtml($t[0])), ([single]($s * $(if ($s -ge 48) { .085 } else { .15 }))); $pen.StartCap = 'Round'; $pen.EndCap = 'Round'; $pen.LineJoin = 'Round'
    $pts = for ($i = 1; $i -lt $t.Count; $i += 2) { New-Object Drawing.PointF ([single]($t[$i] * $s)), ([single]($t[$i + 1] * $s)) }
    $g.DrawLines($pen, [Drawing.PointF[]]$pts)
  }
  $g.Dispose(); $m = New-Object IO.MemoryStream
  if ($s -ge 256) { $b.Save($m, [Drawing.Imaging.ImageFormat]::Png) } else {
    # Мелкие размеры в старом формате (BMP снизу вверх плюс пустая маска): его понимают все программы
    $o = New-Object IO.BinaryWriter $m; foreach ($v in 40, $s, ($s * 2)) { $o.Write([int]$v) }; $o.Write([uint16]1); $o.Write([uint16]32); foreach ($v in 0, 0, 0, 0, 0, 0) { $o.Write([int]$v) }
    for ($y = $s - 1; $y -ge 0; $y--) { for ($x = 0; $x -lt $s; $x++) { $o.Write([int]$b.GetPixel($x, $y).ToArgb()) } }
    $o.Write((New-Object byte[] ([int]([Math]::Ceiling($s / 32) * 4 * $s)))); $o.Flush()
  }
  $b.Dispose(); , $m.ToArray()
}

$sizes = 16, 24, 32, 48, 64, 128, 256; $img = @{}; foreach ($s in $sizes) { $img[$s] = New-IconImage $s }
$f = New-Object IO.BinaryWriter ([IO.File]::Create($ico))
$f.Write([uint16]0); $f.Write([uint16]1); $f.Write([uint16]$sizes.Count); $at = 6 + 16 * $sizes.Count
foreach ($s in $sizes) { $f.Write([byte]($s % 256)); $f.Write([byte]($s % 256)); $f.Write([uint16]0); $f.Write([uint16]1); $f.Write([uint16]32); $f.Write([uint32]$img[$s].Length); $f.Write([uint32]$at); $at += $img[$s].Length }
foreach ($s in $sizes) { $f.Write([byte[]]$img[$s]) }; $f.Close()

# WScript.Shell портит кириллицу в имени файла, поэтому создаём латиницей и переименовываем
$desk = [Environment]::GetFolderPath('Desktop'); $tmp = Join-Path $desk 'chinese-course.lnk'; $link = Join-Path $desk (@{ ru = 'Китайский'; az = 'Çin dili'; en = 'Chinese course' }[$Lang] + '.lnk')
$l = (New-Object -ComObject WScript.Shell).CreateShortcut($tmp)
$l.TargetPath = Join-Path $PSScriptRoot 'start.cmd'; $l.WorkingDirectory = $root; $l.IconLocation = "$ico,0"; $l.WindowStyle = 7; $l.Description = 'Chinese course'; $l.Save()
Move-Item -LiteralPath $tmp -Destination $link -Force
"Готово: $link"
