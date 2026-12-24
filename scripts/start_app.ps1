# PowerShell Script to start SignBridge with backend integration
param (
    [switch]$Desktop = $false
)

$ErrorActionPreference = "Stop"

Write-Host "[*] Starting SignBridge..." -ForegroundColor Cyan

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $ScriptDir

# Check backend
$backendUrl = "http://127.0.0.1:8000"
$backendRunning = $false

try {
    $response = Invoke-WebRequest -Uri "$backendUrl/docs" -UseBasicParsing -TimeoutSec 2 -ErrorAction SilentlyContinue
    if ($response.StatusCode -eq 200) {
        $backendRunning = $true
    }
} catch {
    $backendRunning = $false
}

$BackendProcess = $null
if ($backendRunning) {
    Write-Host "[OK] Backend already running on port 8000" -ForegroundColor Green
} else {
    Write-Host "[*] Starting backend server..." -ForegroundColor Yellow
    $backendDir = Join-Path $ProjectRoot "backend"
    $pythonExe = Join-Path $backendDir "py311_venv\Scripts\python.exe"

    if (-not (Test-Path $pythonExe)) {
        Write-Error "Python virtual environment not found at $pythonExe"
        exit 1
    }

    $BackendProcess = Start-Process -FilePath $pythonExe -ArgumentList "run_backend.py" -WorkingDirectory $backendDir -PassThru
    Write-Host "[*] Waiting for backend to start..." -ForegroundColor Yellow

    $started = $false
    for ($i = 1; $i -le 30; $i++) {
        Start-Sleep -Seconds 1
        try {
            $response = Invoke-WebRequest -Uri "$backendUrl/docs" -UseBasicParsing -TimeoutSec 2 -ErrorAction SilentlyContinue
            if ($response.StatusCode -eq 200) {
                Write-Host "[OK] Backend started successfully (PID: $($BackendProcess.Id))" -ForegroundColor Green
                $started = $true
                break
            }
        } catch {}
    }

    if (-not $started) {
        Write-Error "[FAIL] Backend failed to start within 30 seconds"
        if ($BackendProcess -and -not $BackendProcess.HasExited) {
            Stop-Process -Id $BackendProcess.Id -Force
        }
        exit 1
    }
}

# Start Frontend
$frontendDir = Join-Path $ProjectRoot "frontend"
if ($Desktop) {
    Write-Host "[*] Starting Tauri Desktop App..." -ForegroundColor Cyan
    Set-Location $frontendDir
    npm run tauri:dev
} else {
    Write-Host "[*] Starting Vite Frontend Server..." -ForegroundColor Cyan
    Write-Host "[+] App available at: http://localhost:5173" -ForegroundColor Green
    Write-Host "[+] Backend available at: http://127.0.0.1:8000" -ForegroundColor Green
    Set-Location $frontendDir
    npm run dev
}
