$ErrorActionPreference = 'Stop'

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$environmentFile = Join-Path $projectRoot 'backend\.env'
$taskName = 'BMOS'

if (-not (Test-Path $environmentFile -PathType Leaf)) {
    throw "Copy backend\.env.example to backend\.env and configure production values before installing."
}

$environment = Get-Content $environmentFile -Raw
foreach ($requiredSetting in @(
    '(?m)^NODE_ENV=production\s*$',
    '(?m)^HOST=127\.0\.0\.1\s*$',
    '(?m)^PORT=5000\s*$',
    '(?m)^TRUST_PROXY_HOPS=1\s*$',
    '(?m)^DATABASE_URL=["'']?mysql://[^"''\r\n]+["'']?\s*$',
    '(?m)^JWT_SECRET=["'']?[0-9a-fA-F]{64}["'']?\s*$',
    '(?m)^JWT_REFRESH_SECRET=["'']?[0-9a-fA-F]{64}["'']?\s*$',
    '(?m)^CORS_ORIGIN=https://\S+\s*$',
    '(?m)^APP_URL=https://\S+\s*$'
)) {
    if ($environment -notmatch $requiredSetting) {
        throw "backend\.env must contain the production setting matching: $requiredSetting"
    }
}

$node = Get-Command node.exe -ErrorAction Stop
$npm = Get-Command npm.cmd -ErrorAction Stop
$nodeVersion = & $node.Source --version
$nodeMajorVersion = [int]($nodeVersion -replace '^v(\d+)\..*$', '$1')
if ($nodeMajorVersion -lt 22) {
    throw "Node.js 22 or newer is required; found $nodeVersion."
}

Push-Location $projectRoot
try {
    & $npm.Source ci
    if ($LASTEXITCODE -ne 0) {
        throw "npm ci failed with exit code $LASTEXITCODE"
    }

    $previousViteApiUrl = $env:VITE_API_URL
    $env:VITE_API_URL = '/api'
    & $npm.Source run build
    $buildExitCode = $LASTEXITCODE
    if ($null -eq $previousViteApiUrl) {
        Remove-Item Env:\VITE_API_URL
    }
    else {
        $env:VITE_API_URL = $previousViteApiUrl
    }
    if ($buildExitCode -ne 0) {
        throw "Production build failed with exit code $buildExitCode"
    }

    & $npm.Source run prisma:migrate:deploy --workspace=bmos-backend
    if ($LASTEXITCODE -ne 0) {
        throw "Database migrations failed with exit code $LASTEXITCODE"
    }

    $startScript = Join-Path $PSScriptRoot 'Start-BMOS.ps1'
    $powershell = Join-Path $PSHOME 'powershell.exe'
    $action = New-ScheduledTaskAction -Execute $powershell -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$startScript`""
    $trigger = New-ScheduledTaskTrigger -AtStartup
    $identity = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
    $principal = New-ScheduledTaskPrincipal -UserId $identity -LogonType S4U -RunLevel Highest
    $settings = New-ScheduledTaskSettingsSet -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew -StartWhenAvailable -ExecutionTimeLimit ([TimeSpan]::Zero)

    Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description 'Starts the BMOS production server at Windows startup.' -Force | Out-Null
    Start-ScheduledTask -TaskName $taskName

    $healthUrl = 'http://127.0.0.1:5000/health'
    $deadline = (Get-Date).AddSeconds(60)
    do {
        Start-Sleep -Seconds 2
        try {
            $response = Invoke-WebRequest -Uri $healthUrl -UseBasicParsing -TimeoutSec 3
            if ($response.StatusCode -eq 200) {
                Write-Host "BMOS is healthy at $healthUrl"
                Write-Host "Startup task '$taskName' is installed for $identity."
                exit 0
            }
        }
        catch {
            $lastHealthError = $_.Exception.Message
        }
    } while ((Get-Date) -lt $deadline)

    $task = Get-ScheduledTask -TaskName $taskName
    $taskInfo = Get-ScheduledTaskInfo -TaskName $taskName
    throw "BMOS did not become healthy. Task state: $($task.State); last result: $($taskInfo.LastTaskResult); last health error: $lastHealthError. Check backend\logs\server.log."
}
finally {
    Pop-Location
}
