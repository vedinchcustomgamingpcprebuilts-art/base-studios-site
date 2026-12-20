$ErrorActionPreference = "Stop"

$repo = "vedinchcustomgamingpcprebuilts-art/base-studios-site"
$branch = (& git branch --show-current).Trim()
if ($branch -ne "main") {
  throw "Switch to the main branch before publishing. Current branch: $branch"
}

$baseDuelsZip = "C:\Users\vedin\Downloads\Base Studios Website\downloads\baseduels.zip"
$vortexZip = "C:\Users\vedin\Downloads\Base Studios product downloads\vortex-anticheat.zip"
$coreEncryptedZip = Join-Path (Get-Location) "downloads/essencecore.zip.enc"
foreach ($path in @($baseDuelsZip, $vortexZip, $coreEncryptedZip)) {
  if (-not (Test-Path -LiteralPath $path -PathType Leaf)) {
    throw "Package not found: $path"
  }
}

& gh auth status *> $null
if ($LASTEXITCODE -ne 0) {
  throw "Sign in to GitHub CLI first with: gh auth login"
}

$scratch = Join-Path $env:TEMP ("base-studios-license-" + [guid]::NewGuid().ToString("N"))
[System.IO.Directory]::CreateDirectory($scratch) | Out-Null

function Set-RepositorySecret {
  param([string]$Name, [string]$Value)
  $file = Join-Path $scratch ($Name + ".txt")
  [System.IO.File]::WriteAllText($file, "$Name=$Value", [System.Text.Encoding]::ASCII)
  & gh secret set --repo $repo --env-file $file
  if ($LASTEXITCODE -ne 0) { throw "Could not set GitHub Actions secret $Name." }
  Remove-Item -LiteralPath $file -Force
}

try {
  $secretNames = @(& gh secret list --repo $repo --json name --jq '.[].name')
  if ($LASTEXITCODE -ne 0) { throw "Could not read GitHub Actions secret names." }
  if ($secretNames -notcontains "ESSENCECORE_PACKAGE_KEY") {
    throw "ESSENCECORE_PACKAGE_KEY is missing. Create the private upload key before deploying this package."
  }
  if ($secretNames -notcontains "BASEDUELS_LICENSE_KEY_SECRET") {
    $signingBytes = [System.Security.Cryptography.RandomNumberGenerator]::GetBytes(48)
    Set-RepositorySecret "BASEDUELS_LICENSE_KEY_SECRET" ([Convert]::ToBase64String($signingBytes))
    [Array]::Clear($signingBytes, 0, $signingBytes.Length)
  }

  $essentialsJar = "C:\Users\vedin\Downloads\EssenceEssentials-1.0.0-obfuscated.jar"
  if (-not (Test-Path -LiteralPath $essentialsJar -PathType Leaf)) { throw "Essentials JAR not found: $essentialsJar" }
  $essentialsEncoded = [Convert]::ToBase64String([System.IO.File]::ReadAllBytes($essentialsJar))
  $essentialsChunkSize = 25000
  $essentialsPartCount = [Math]::Ceiling($essentialsEncoded.Length / $essentialsChunkSize)
  if ($essentialsPartCount -ne 3) { throw "The Essentials JAR requires $essentialsPartCount secret parts; workflow expects three." }
  for ($part = 0; $part -lt $essentialsPartCount; $part++) {
    $offset = $part * $essentialsChunkSize
    $length = [Math]::Min($essentialsChunkSize, $essentialsEncoded.Length - $offset)
    $name = "ESSENCE_ESSENTIALS_JAR_B64_PART$($part + 1)"
    Set-RepositorySecret $name $essentialsEncoded.Substring($offset, $length)
  }
  $essentialsEncoded = $null

  $baseDuelsEncoded = [Convert]::ToBase64String([System.IO.File]::ReadAllBytes($baseDuelsZip))
  Set-RepositorySecret "BASEDUELS_ZIP_B64" $baseDuelsEncoded
  $baseDuelsEncoded = $null

  $vortexEncoded = [Convert]::ToBase64String([System.IO.File]::ReadAllBytes($vortexZip))
  $chunkSize = 40000
  $partCount = [Math]::Ceiling($vortexEncoded.Length / $chunkSize)
  if ($partCount -ne 5) {
    throw "The workflow expects five Vortex ZIP secret parts; this archive requires $partCount."
  }
  for ($part = 0; $part -lt $partCount; $part++) {
    $offset = $part * $chunkSize
    $length = [Math]::Min($chunkSize, $vortexEncoded.Length - $offset)
    $name = "VORTEX_ANTICHEAT_ZIP_B64_PART$($part + 1)"
    Set-RepositorySecret $name $vortexEncoded.Substring($offset, $length)
  }
  $vortexEncoded = $null

  & git push origin main
  if ($LASTEXITCODE -ne 0) { throw "Could not publish the prepared website commit to origin/main." }

  & gh workflow run deploy-supabase-functions.yml --repo $repo --ref main
  if ($LASTEXITCODE -ne 0) { throw "Could not start the Supabase deployment workflow." }
  Write-Output "The site commit is published and the Supabase deployment has started. Check Actions → Deploy Supabase functions for completion."
}
finally {
  Remove-Item -LiteralPath $scratch -Recurse -Force -ErrorAction SilentlyContinue
  $baseDuelsEncoded = $null
  $essentialsEncoded = $null
  $vortexEncoded = $null
}
