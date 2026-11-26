# Arma dist/ (página completa + archivos de app instalable) a partir de app.html, para publicarla fuera de claude.ai
# (Cloudflare Pages, GitHub Pages o un servidor local). Uso:  .\build.ps1
$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
$body = [System.IO.File]::ReadAllText((Join-Path $root "app.html"), [System.Text.Encoding]::UTF8)
$head = @'
<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#000000">
<meta name="description" content="Fotos 3D con el celular: wigglegram desde una foto con IA o varias vistas, con look de película.">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" type="image/png" sizes="192x192" href="icon-192.png">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Paralaje">
<style>:root{padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}body{margin:0}img{max-width:100%}</style>
<script>if ("serviceWorker" in navigator && location.protocol === "https:") addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));</script>
</head>
<body>
'@
$html = $head + $body + "`n</body>`n</html>`n"
$dist = Join-Path $root "dist"
New-Item -ItemType Directory -Force $dist | Out-Null
[System.IO.File]::WriteAllText((Join-Path $dist "index.html"), $html, (New-Object System.Text.UTF8Encoding $false))
# Archivos de la app instalable: manifiesto, íconos, service worker y cabeceras de Cloudflare.
Copy-Item -Path (Join-Path $root "pwa\*") -Destination $dist -Force
Write-Output "Listo: dist\index.html + archivos de la app"
