<#
  prune-r2.ps1 — Borra las copias redundantes del bucket co-olimpica y deja
  una sola imagen por objeto canónico.

  Uso (una sola vez):
      powershell -ExecutionPolicy Bypass -File .\scripts\prune-r2.ps1

  · Pide las credenciales con Read-Host (el secreto no se muestra ni se guarda).
  · Solo toca el bucket co-olimpica y el prefijo media/.
  · Primero hace una pasada en seco y pide confirmación antes de borrar.
  · Borra con DeleteObjects (1000 claves por petición, concurrencia 2, 120 ms
    entre lotes, reintentos con backoff ante 429/5xx).
#>
param(
  [switch]$Force
)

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

Write-Host ''
Write-Host ("Access Key ID : " + $env:R2_ACCESS_KEY_ID.Substring(0,4) + '…' + $env:R2_ACCESS_KEY_ID.Substring(28) + "  (len $($env:R2_ACCESS_KEY_ID.Length))")
Write-Host ("Secret       : " + '…' + $env:R2_SECRET_ACCESS_KEY.Substring(60) + "  (len $($env:R2_SECRET_ACCESS_KEY.Length))")

if ($env:R2_ACCESS_KEY_ID.Length -ne 32 -or $env:R2_SECRET_ACCESS_KEY.Length -ne 64) {
  throw "Credenciales con longitud incorrecta: se esperan 32 y 64 caracteres."
}

$env:R2_BUCKET = $BUCKET

Write-Host ''
Write-Host '== 1/3 Comprobando credenciales y bucket ==' -ForegroundColor Cyan
node .\scripts\r2-seed.mjs --probe
if ($LASTEXITCODE -ne 0) { throw 'No se pudo validar el token (revisa permisos Object Read & Write sobre co-olimpica).' }

Write-Host ''
Write-Host '== 2/3 Pasada en seco (no borra nada) ==' -ForegroundColor Cyan
node .\scripts\r2-prune.mjs --dry-run
if ($LASTEXITCODE -ne 0) { throw 'La pasada en seco falló.' }

if (-not $Force) {
  Write-Host ''
  $answer = Read-Host 'Escribe DELETE para borrar las copias redundantes (cualquier otra cosa cancela)'
  if ($answer -ne 'DELETE') { Write-Host 'Cancelado. No se borró nada.' -ForegroundColor Yellow; exit 0 }
}

Write-Host ''
Write-Host '== 3/3 Borrando copias redundantes ==' -ForegroundColor Cyan
node .\scripts\r2-prune.mjs --yes --concurrency 2 --sleep 120
if ($LASTEXITCODE -ne 0) { throw 'El borrado terminó con error.' }

Write-Host ''
Write-Host '== Resumen final del bucket ==' -ForegroundColor Cyan
node .\scripts\r2-usage.mjs --bucket $BUCKET

Write-Host ''
Write-Host 'Listo. Si el total queda por debajo de 10 GB-mes, el coste es $0.' -ForegroundColor Green
