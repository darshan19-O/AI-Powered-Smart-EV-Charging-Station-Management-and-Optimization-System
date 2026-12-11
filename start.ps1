$ErrorActionPreference = "Stop"

$nodeRoot = "$env:LOCALAPPDATA\Programs\nodejs"
if (Test-Path $nodeRoot) {
    $env:PATH = "$nodeRoot;$env:PATH"
}

Write-Host "Starting VoltAI Flask + ML Backend on http://127.0.0.1:5000 ..." -ForegroundColor Green
$backendJob = Start-Process -FilePath "c:\Users\sanja\Darsh\backend\.venv\Scripts\python.exe" `
    -ArgumentList "app.py" `
    -WorkingDirectory "c:\Users\sanja\Darsh\backend" `
    -PassThru

Write-Host "Starting VoltAI React Frontend on http://localhost:5173 ..." -ForegroundColor Cyan
$frontendJob = Start-Process -FilePath "npm.cmd" `
    -ArgumentList "run", "dev" `
    -WorkingDirectory "c:\Users\sanja\Darsh\frontend" `
    -PassThru

Write-Host "Press Enter to stop both servers..." -ForegroundColor Yellow
Read-Host | Out-Null

Stop-Process -Id $backendJob.Id -ErrorAction SilentlyContinue
Stop-Process -Id $frontendJob.Id -ErrorAction SilentlyContinue
