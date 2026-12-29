param(
  [switch]$Force
)

# prune-r2.ps1 - deja UNA imagen por objeto canonico y borra las copias viejas.
# Uso:  powershell -ExecutionPolicy Bypass -File .\scripts\prune-r2.ps1
# Solo toca el bucket co-olimpica y el prefijo media/.
# ASCII puro: Windows PowerShell 5.1 lo lee sin problemas.

$ErrorActionPreference = 'Stop'
$BUCKET = 'co-olimpica'

Set-Location -Path (Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path))

if (-not $env:R2_ACCESS_KEY_ID -or $env:R2_ACCESS_KEY_ID.Length -ne 32) {
  $env:R2_ACCESS_KEY_ID = Read-Host 'Pega el Access Key ID (32 caracteres)'
}
if (-not $env:R2_SECRET_ACCESS_KEY -or $env:R2_SECRET_ACCESS_KEY.Length -ne 64) {
  $sec = Read-Host 'Pega el Secret Access Key (64 caracteres)' -AsSecureString
  $env:R2_SECRET_ACCESS_KEY = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
    [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
  )
}
if ($env:R2_ACCESS_KEY_ID.Length -ne 32 -or $env:R2_SECRET_ACCESS_KEY.Length -ne 64) {
  throw 'Credenciales con longitud incorrecta: se esperan 32 y 64 caracteres.'
}
$env:R2_BUCKET = $BUCKET

$shown = $env:R2_ACCESS_KEY_ID.Substring(0, 4) + '...' + $env:R2_ACCESS_KEY_ID.Substring(28)
Write-Host ''
Write-Host ('Access Key ID : ' + $shown + '  (len ' + $env:R2_ACCESS_KEY_ID.Length + ')')
Write-Host ('Secret        : ...' + $env:R2_SECRET_ACCESS_KEY.Substring(60) + '  (len ' + $env:R2_SECRET_ACCESS_KEY.Length + ')')

Write-Host ''
Write-Host '== 1/3 Comprobando credenciales y bucket ==' -ForegroundColor Cyan
node .\scripts\r2-seed.mjs --probe
if ($LASTEXITCODE -ne 0) { throw 'No se pudo validar el token (revisa permisos Object Read & Write sobre co-olimpica).' }

Write-Host ''
Write-Host '== 2/3 Pasada en seco: renombrar 1 copia por imagen y borrar el resto (no toca nada) ==' -ForegroundColor Cyan
node .\scripts\r2-prune.mjs --rekey --dry-run
if ($LASTEXITCODE -ne 0) { throw 'La pasada en seco fallo.' }

if (-not $Force) {
  Write-Host ''
  $answer = Read-Host 'Escribe DELETE para renombrar y borrar las copias redundantes (otra cosa cancela)'
  if ($answer -ne 'DELETE') {
    Write-Host 'Cancelado. No se toco nada.' -ForegroundColor Yellow
    exit 0
  }
}

Write-Host ''
Write-Host '== 3/3 Renombrando y borrando ==' -ForegroundColor Cyan
node .\scripts\r2-prune.mjs --rekey --yes --concurrency 4 --sleep 100
if ($LASTEXITCODE -ne 0) { throw 'La operacion termino con error.' }

Write-Host ''
Write-Host '== Resumen final del bucket ==' -ForegroundColor Cyan
node .\scripts\r2-usage.mjs --bucket $BUCKET
Write-Host ''
Write-Host 'Listo.' -ForegroundColor Green