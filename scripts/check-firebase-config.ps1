param([string]$ProjectRoot = (Get-Location).Path)

$ErrorActionPreference = 'Stop'

function Read-EnvValue {
  param([string]$Path, [string]$Name)

  if (-not (Test-Path -LiteralPath $Path)) { return $null }

  $line = Get-Content -LiteralPath $Path |
    Where-Object { $_ -match "^\s*$([regex]::Escape($Name))\s*=" } |
    Select-Object -First 1

  if (-not $line) { return $null }

  $value = ($line -replace "^\s*$([regex]::Escape($Name))\s*=\s*", '').Trim()
  return $value.Trim('"').Trim("'")
}

$webEnv = Join-Path $ProjectRoot 'apps\web\.env.local'
$apiEnv = Join-Path $ProjectRoot 'apps\api\.env'

$webProjectId = Read-EnvValue $webEnv 'NEXT_PUBLIC_FIREBASE_PROJECT_ID'
$apiProjectId = Read-EnvValue $apiEnv 'FIREBASE_PROJECT_ID'
$clientEmail = Read-EnvValue $apiEnv 'FIREBASE_CLIENT_EMAIL'
$privateKey = Read-EnvValue $apiEnv 'FIREBASE_PRIVATE_KEY'
$apiUrl = Read-EnvValue $webEnv 'NEXT_PUBLIC_API_URL'

$serviceAccountProject = $null
if ($clientEmail -match '@(.+)\.iam\.gserviceaccount\.com$') {
  $serviceAccountProject = $Matches[1]
}

$result = [PSCustomObject]@{
  WebEnvExists = Test-Path -LiteralPath $webEnv
  ApiEnvExists = Test-Path -LiteralPath $apiEnv
  WebProjectId = $webProjectId
  ApiProjectId = $apiProjectId
  ServiceAccountProject = $serviceAccountProject
  WebAndApiProjectMatch = [bool]($webProjectId -and $apiProjectId -and $webProjectId -eq $apiProjectId)
  ApiAndServiceAccountMatch = [bool]($apiProjectId -and $serviceAccountProject -and $apiProjectId -eq $serviceAccountProject)
  PrivateKeyLooksComplete = [bool]($privateKey -and $privateKey.Contains('BEGIN PRIVATE KEY') -and $privateKey.Contains('END PRIVATE KEY'))
  PrivateKeyUsesEscapedNewlines = [bool]($privateKey -and $privateKey.Contains('\n'))
  ApiUrl = $apiUrl
}

$result | Format-List

$hasPlaceholder = @($webProjectId, $apiProjectId, $clientEmail) |
  Where-Object { $_ -match 'your-|example|replace-with' }

if ($hasPlaceholder) {
  Write-Host 'FAIL: One or more Firebase values still contain placeholders.' -ForegroundColor Red
  exit 1
}
if (-not $result.WebAndApiProjectMatch) {
  Write-Host 'FAIL: apps/web/.env.local and apps/api/.env use different Firebase project IDs.' -ForegroundColor Red
  exit 2
}
if (-not $result.ApiAndServiceAccountMatch) {
  Write-Host 'FAIL: The service-account email belongs to a different Firebase project.' -ForegroundColor Red
  exit 3
}
if (-not $result.PrivateKeyLooksComplete) {
  Write-Host 'FAIL: FIREBASE_PRIVATE_KEY is missing or incomplete.' -ForegroundColor Red
  exit 4
}
if (-not $result.PrivateKeyUsesEscapedNewlines) {
  Write-Host 'FAIL: FIREBASE_PRIVATE_KEY must stay on one .env line with literal \n characters.' -ForegroundColor Red
  exit 5
}

Write-Host 'PASS: Firebase frontend and API configuration match.' -ForegroundColor Green
exit 0
