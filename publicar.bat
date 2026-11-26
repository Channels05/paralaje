@echo off
rem Publica Paralaje en Cloudflare Pages (proyecto "paralaje" -> https://paralaje.pages.dev).
rem La primera vez en otro computador pide iniciar sesion en Cloudflare.
cd /d "%~dp0"

echo Armando dist\index.html desde app.html...
powershell -NoProfile -ExecutionPolicy Bypass -File build.ps1
if errorlevel 1 goto fin

echo Subiendo a Cloudflare Pages...
call npx --yes wrangler@4 pages deploy dist --project-name paralaje --branch main --commit-dirty=true

:fin
pause
