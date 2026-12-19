$ErrorActionPreference = 'Stop'

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$backendPath = Join-Path $projectRoot 'backend'
$nodePath = (Get-Command node.exe -ErrorAction Stop).Source
$environmentFile = Join-Path $backendPath '.env'
$logDirectory = Join-Path $backendPath 'logs'
$logFile = Join-Path $logDirectory 'server.log'

if (-not (Test-Path $environmentFile -PathType Leaf)) {
    throw "Missing production environment file: $environmentFile"
}

if (-not (Test-Path (Join-Path $backendPath 'dist\server.js') -PathType Leaf)) {
    throw 'Production build is missing. Run deploy\windows\Install-BMOS.ps1 first.'
}

New-Item -ItemType Directory -Force -Path $logDirectory | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $backendPath 'uploads') | Out-Null

Push-Location $backendPath
try {
    & $nodePath (Join-Path $backendPath 'dist\server.js') *>> $logFile
    exit $LASTEXITCODE
}
finally {
    Pop-Location
}
