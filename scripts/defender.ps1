[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Archive,
    [Parameter(Mandatory)][ValidatePattern('^[a-fA-F0-9]{64}$')][string]$Digest
)
$ErrorActionPreference = 'Stop'
if ($env:RUNNER_ENVIRONMENT -ne 'github-hosted') { throw 'Use a disposable GitHub-hosted Windows runner' }
$zip = (Resolve-Path -LiteralPath $Archive).Path
if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $Digest) { throw 'Installer hash mismatch' }
Write-Host "Installer SHA256 $Digest"
$feature = Get-WindowsFeature -Name Windows-Defender
$feature | Format-List Name,InstallState
if (-not $feature.Installed) {
    $installed = Install-WindowsFeature -Name Windows-Defender
    if (!$installed.Success -or $installed.RestartNeeded -eq 'Yes') { throw 'Defender installation requires a new runner' }
}
Get-Service WinDefend | Format-List Name,Status,StartType
if ((Get-Service WinDefend).Status -ne 'Running') {
    Set-Service WinDefend -StartupType Automatic
    Start-Service WinDefend
}
try { Update-MpSignature -UpdateSource MMPC } catch { Write-Warning $_.Exception.Message }
$status = Get-MpComputerStatus
$status | Format-List AMServiceEnabled,AntivirusEnabled,AMEngineVersion,AntivirusSignatureVersion,AntivirusSignatureLastUpdated,AntivirusSignatureAge
if (!$status.AMServiceEnabled -or !$status.AntivirusEnabled -or !$status.AntivirusSignatureVersion -or $status.AntivirusSignatureAge -gt 2) {
    throw 'Defender or current security intelligence unavailable'
}
$scan = Join-Path $env:ProgramFiles 'Windows Defender\MpCmdRun.exe'
# Hosted Windows images exclude entire drives by default. Remove the exclusion
# for the Downloads drive on this disposable VM so its contents are scanned.
$drive = [System.IO.Path]::GetPathRoot($env:USERPROFILE)
if ((Get-MpPreference).ExclusionPath -contains $drive) { Remove-MpPreference -ExclusionPath $drive }
if ((Get-MpPreference).ExclusionPath -contains $drive) { throw 'Downloads drive excluded from scanning' }
if ((Get-MpPreference).DisableRealtimeMonitoring) { Set-MpPreference -DisableRealtimeMonitoring $false }

# Copy the release to the user Downloads folder, verify both hashes and insist
# on a complete scan. A skipped scan may otherwise return a zero exit code.
# Allow the antivirus engine to reload policy before writing the scan target.
Start-Sleep -Seconds 20
$platform = Get-ChildItem "$env:ProgramData\Microsoft\Windows Defender\Platform" -Filter MpCmdRun.exe -Recurse -ErrorAction SilentlyContinue |
    Where-Object { $_.Directory.Name -match '^\d+\.' } |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1
if ($platform) { $scan = $platform.FullName }
Write-Host "Scan engine $scan"
$root = Join-Path $env:USERPROFILE ('Downloads\Fitness-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $root -Force | Out-Null
Copy-Item -LiteralPath $zip -Destination $root
$zip = Join-Path $root (Split-Path -Leaf $zip)
if ((Get-FileHash -LiteralPath $zip).Hash -ne $Digest) { throw 'Copied installer differs' }
$out = Join-Path $root 'expanded'
if ((Get-MpPreference).DisableArchiveScanning) { Set-MpPreference -DisableArchiveScanning $false }
if ((Get-MpPreference).DisableArchiveScanning) { throw 'Archive scanning unavailable' }
$pref = Get-MpPreference
Write-Host "Archive scanning enabled. Real time protection: $((Get-MpComputerStatus).RealTimeProtectionEnabled)"
Write-Host "Excluded paths: $($pref.ExclusionPath -join ', ')"
Write-Host "Excluded extensions: $($pref.ExclusionExtension -join ', ')"
$start = (Get-Date).AddMinutes(-5)
try {
    if (!(Get-MpComputerStatus).RealTimeProtectionEnabled) { throw 'Real-time scanning unavailable' }
    Add-Type -Path "$PSScriptRoot/attachment-check.cs"
    $source = "$env:GITHUB_SERVER_URL/$env:GITHUB_REPOSITORY/actions/runs/$env:GITHUB_RUN_ID"
    [FitnessAttachmentCheck]::Check($zip, $source)
    if ((Get-FileHash -LiteralPath $zip).Hash -ne $Digest) { throw 'Attachment check changed the ZIP' }
    Write-Host 'Windows Attachment Manager accepted the downloaded installer'
    foreach ($target in @($zip, $out)) {
        if ($target -eq $out) { Expand-Archive -LiteralPath $zip -DestinationPath $out }
        & $scan -CheckExclusion -Path $target | Write-Host
        if ($LASTEXITCODE -ne 1) { throw "Unable to confirm scan coverage for $target" }
        Write-Host "Microsoft Defender custom scan of $target"
        $report = & $scan -Scan -ScanType 3 -File $target
        $result = $LASTEXITCODE
        $report | Write-Host
        if ($result -ne 0 -or ($report -match 'skipped|excluded') -or !($report -match 'found no threats')) {
            throw "Microsoft Defender did not complete a clean scan ($result)"
        }
        if (!(Test-Path -LiteralPath $target)) { throw 'Scan target is missing' }
    }
    if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $Digest) { throw 'Archive changed during scan' }
    $files = @(Get-ChildItem -LiteralPath $out -Force -Recurse -File)
    $manifest = Get-Content -LiteralPath tests/r33.1.sha256
    if ($files.Count -ne $manifest.Count) { throw 'Wrong number of extracted files' }
    foreach ($line in $manifest) {
        $hash, $name = $line -split '\s+',2
        if ((Get-FileHash -LiteralPath (Join-Path $out $name)).Hash -ne $hash) { throw "Missing or changed file $name" }
    }
    Write-Host "Verified all $($files.Count) extracted files"
} finally {
    $findings = @(Get-MpThreatDetection | Where-Object { $_.InitialDetectionTime -ge $start })
    if ($findings.Count) {
        $findings | Format-List InitialDetectionTime,ThreatID,Resources,ActionSuccess
        Get-MpThreat | Format-List ThreatName,ThreatID,SeverityID
        throw 'Microsoft Defender reported a detection'
    }
}
