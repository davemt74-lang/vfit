[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Archive,
    [Parameter(Mandatory)][ValidatePattern('^[a-fA-F0-9]{64}$')][string]$Digest
)
$ErrorActionPreference = 'Stop'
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
$out = Join-Path $env:RUNNER_TEMP 'expanded-fitness'
$start = (Get-Date).AddMinutes(-5)
try {
    foreach ($target in @($zip, $out)) {
        if ($target -eq $out) { Expand-Archive -LiteralPath $zip -DestinationPath $out }
        Write-Host "Microsoft Defender custom scan of $target"
        & $scan -Scan -ScanType 3 -File $target
        if ($LASTEXITCODE -ne 0) { throw "Microsoft Defender could not clear $target ($LASTEXITCODE)" }
        if (!(Test-Path -LiteralPath $target)) { throw 'Scan target is missing' }
    }
    if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $Digest) { throw 'Archive changed during scan' }
    $files = @(Get-ChildItem -LiteralPath $out -Force -Recurse -File)
    $manifest = Get-Content -LiteralPath tests/r27.sha256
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
