# scripts/dev.ps1
# One-command dev bring-up for Windows (Postgres via Docker + cloud-api + admin-web)
# Usage:
#   .\scripts\dev.ps1
#   .\scripts\dev.ps1 -SmokeTest

param(
  [switch]$SmokeTest
)

$ErrorActionPreference = "Stop"

function Test-PortListening {
  param([int]$Port)
  $line = netstat -ano | Select-String ":$Port\s+.*LISTENING"
  return ($null -ne $line)
}

function Start-IfFree {
  param(
    [int]$Port,
    [string]$Title,
    [string]$WorkDir,
    [string]$Command
  )

  if (Test-PortListening -Port $Port) {
    Write-Host "[$Title] Port $Port is already in use. Skipping start." -ForegroundColor Yellow
    return
  }

  Write-Host "[$Title] Starting on port $Port..." -ForegroundColor Cyan
  $arg = "-NoExit -Command `"cd '$WorkDir'; $Command`""
  Start-Process powershell -ArgumentList $arg | Out-Null
}

Write-Host "=== Choyxona Platform: Dev Bring-up ===" -ForegroundColor Green

# Go to repo root (parent of scripts/)
$repoRoot = (Split-Path $PSScriptRoot -Parent)
Set-Location $repoRoot

# 1) Ensure Postgres is running
Write-Host "[Postgres] docker compose up -d postgres" -ForegroundColor Cyan
docker compose up -d postgres | Out-Null
Write-Host "[Postgres] OK" -ForegroundColor Green

# 2) Start cloud-api (local) if port free
Start-IfFree -Port 3000 -Title "cloud-api" -WorkDir "$repoRoot\apps\cloud-api" -Command "pnpm dev"

# 3) Start admin-web if port free (Vite default 5173)
Start-IfFree -Port 5173 -Title "admin-web" -WorkDir "$repoRoot\apps\admin-web" -Command "pnpm dev"

Write-Host ""
Write-Host "URLs:" -ForegroundColor Green
Write-Host " API:   http://localhost:3000" -ForegroundColor Green
Write-Host " Admin: http://localhost:5173" -ForegroundColor Green
Write-Host ""

if ($SmokeTest) {
  Write-Host "Running smoke test..." -ForegroundColor Cyan
  try {
    curl -UseBasicParsing http://localhost:3000/admin/tenants | Out-Host
    curl -UseBasicParsing "http://localhost:3000/admin/settings?tenantCode=choyxona_main" | Out-Host
    curl -UseBasicParsing "http://localhost:3000/admin/orders?tenantCode=choyxona_main" | Out-Host
    Write-Host "Smoke test: OK" -ForegroundColor Green
  } catch {
    Write-Host "Smoke test: FAIL" -ForegroundColor Red
    throw
  }
}
