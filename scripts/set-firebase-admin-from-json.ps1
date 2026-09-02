param(
  [Parameter(Mandatory = $true)][string]$ServiceAccountJson,
  [string]$ProjectRoot = (Get-Location).Path
)

$ErrorActionPreference = 'Stop'

function Read-EnvValue {
  param([string]$Path, [string]$Name)

  $line = Get-Content -LiteralPath $Path |
    Where-Object { $_ -match "^\s*$([regex]::Escape($Name))\s*=" } |
    Select-Object -First 1
  if (-not $line) { return $null }

  $value = ($line -replace "^\s*$([regex]::Escape($Name))\s*=\s*", '').Trim()
  return $value.Trim('"').Trim("'")
}

function Set-EnvValue {
  param([string[]]$Lines, [string]$Name, [string]$Value)

  $replacement = "$Name=`"$Value`""
  $found = $false
  $updated = foreach ($line in $Lines) {
    if ($line -match "^\s*$([regex]::Escape($Name))\s*=") {
      $found = $true
      $replacement
    } else {
      $line
    }
  }
  if (-not $found) { $updated += $replacement }
  return ,$updated
}

$webEnv = Join-Path $ProjectRoot 'apps\web\.env.local'
$apiEnv = Join-Path $ProjectRoot 'apps\api\.env'

if (-not (Test-Path -LiteralPath $webEnv)) { throw "Missing $webEnv" }
if (-not (Test-Path -LiteralPath $apiEnv)) { throw "Missing $apiEnv" }
if (-not (Test-Path -LiteralPath $ServiceAccountJson)) {
  throw "Service-account JSON not found: $ServiceAccountJson"
}

$service = Get-Content -LiteralPath $ServiceAccountJson -Raw | ConvertFrom-Json
$projectId = [string]$service.project_id
$clientEmail = [string]$service.client_email
$privateKey = [string]$service.private_key
$webProjectId = Read-EnvValue $webEnv 'NEXT_PUBLIC_FIREBASE_PROJECT_ID'

if (-not $projectId -or -not $clientEmail -or -not $privateKey) {
  throw 'This is not a valid Firebase service-account JSON file.'
}
if ($webProjectId -ne $projectId) {
  throw "Wrong Firebase project: web='$webProjectId', JSON='$projectId'. Generate the key from the same project used by apps/web/.env.local."
}

$escapedPrivateKey = $privateKey.Replace("`r`n", '\n').Replace("`n", '\n').Trim()
$lines = Get-Content -LiteralPath $apiEnv
$lines = Set-EnvValue $lines 'FIREBASE_PROJECT_ID' $projectId
$lines = Set-EnvValue $lines 'FIREBASE_CLIENT_EMAIL' $clientEmail
$lines = Set-EnvValue $lines 'FIREBASE_PRIVATE_KEY' $escapedPrivateKey

$backup = "$apiEnv.backup-$(Get-Date -Format 'yyyyMMdd-HHmmss')"
Copy-Item -LiteralPath $apiEnv -Destination $backup -Force
[System.IO.File]::WriteAllLines($apiEnv, $lines, [System.Text.UTF8Encoding]::new($false))

Write-Host 'Firebase Admin credentials updated successfully.' -ForegroundColor Green
Write-Host "Backup: $backup"
Write-Host 'No credential value was printed.'
