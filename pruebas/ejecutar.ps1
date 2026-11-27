# Arma una página de pruebas (la app + cámara simulada + pruebas) y la sirve en este computador.
# Uso:  .\pruebas\ejecutar.ps1   y abrir  http://127.0.0.1:8741/pagina.html?pruebas
#       (o ?pruebas=completas para incluir las que descargan la IA: órbita desde video y pincel).
# El resultado aparece abajo en la página y en window.__resultado. Ctrl+C cierra el servidor.
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
& (Join-Path $root "build.ps1") | Out-Null
$html = [System.IO.File]::ReadAllText((Join-Path $root "dist/index.html"), [System.Text.Encoding]::UTF8)
$html = $html.Replace("<head>", "<head>`n<script src=""camara-simulada.js""></script>")
$html = $html.Replace("</body>", "<script src=""escena.js""></script>`n<script src=""pruebas.js""></script>`n</body>")
[System.IO.File]::WriteAllText((Join-Path $PSScriptRoot "pagina.html"), $html, (New-Object System.Text.UTF8Encoding $false))
Write-Output "Pruebas listas: abre http://127.0.0.1:8741/pagina.html?pruebas  (Ctrl+C para cerrar)"
python -m http.server 8741 --bind 127.0.0.1 --directory $PSScriptRoot
