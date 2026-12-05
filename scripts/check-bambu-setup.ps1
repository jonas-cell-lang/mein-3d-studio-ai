[CmdletBinding()]
param(
    [string]$BambuStudioPath
)
$ErrorActionPreference = "Continue"
$checks = @()

function Add-Check {
    param([string]$Name, [bool]$Passed, [string]$Details, [string]$Hint = "")
    $script:checks += [pscustomobject]@{
        Check = $Name
        Status = if ($Passed) { "OK" } else { "PRÜFEN" }
        Details = $Details
        Hinweis = $Hint
    }
}

$node = Get-Command node.exe -ErrorAction SilentlyContinue
$npm = Get-Command npm.cmd -ErrorAction SilentlyContinue
Add-Check "Windows" ($env:OS -eq "Windows_NT") ($env:OS)
Add-Check "PowerShell" ($PSVersionTable.PSVersion.Major -ge 5) ("Version " + $PSVersionTable.PSVersion)
if ($node) {
    $nodeVersion = (& $node.Source --version 2>$null | Select-Object -First 1)
    Add-Check "Node.js" ([bool]$nodeVersion) ([string]$nodeVersion)
} else {
    Add-Check "Node.js" $false "Nicht im PATH gefunden." "Node.js muss bereits installiert sein."
}
if ($npm) {
    $npmVersion = (& $npm.Source --version 2>$null | Select-Object -First 1)
    Add-Check "npm" ([bool]$npmVersion) ([string]$npmVersion)
} else {
    Add-Check "npm" $false "Nicht im PATH gefunden." "Prüfe die vorhandene Node.js-Installation."
}

$root = Split-Path -Parent $PSScriptRoot
Add-Check "SILMO-Projekt" (Test-Path -LiteralPath (Join-Path $root "index.html") -PathType Leaf) $root
Add-Check "Bambu-Adapter" (Test-Path -LiteralPath (Join-Path $PSScriptRoot "bambu-studio-bridge.ps1") -PathType Leaf) "scripts/bambu-studio-bridge.ps1"
Add-Check "Lokaler Bambu-Dienst" (Test-Path -LiteralPath (Join-Path $PSScriptRoot "bambu-local-service.mjs") -PathType Leaf) "scripts/bambu-local-service.mjs"

$exe = $null
if ($BambuStudioPath) {
    if (Test-Path -LiteralPath $BambuStudioPath -PathType Leaf) { $exe = (Resolve-Path -LiteralPath $BambuStudioPath).Path }
} else {
    foreach ($commandName in @("bambu-studio.exe", "BambuStudio.exe")) {
        $command = Get-Command $commandName -ErrorAction SilentlyContinue
        if ($command -and $command.Source -and (Test-Path -LiteralPath $command.Source)) { $exe = $command.Source; break }
    }
    if (-not $exe) {
        $candidates = @(
            (Join-Path $env:ProgramFiles "Bambu Studio\\bambu-studio.exe"),
            (Join-Path $env:ProgramFiles "Bambu Studio\\BambuStudio.exe"),
            (Join-Path $env:LOCALAPPDATA "Programs\\Bambu Studio\\bambu-studio.exe"),
            (Join-Path $env:LOCALAPPDATA "Programs\\Bambu Studio\\BambuStudio.exe")
        ) | Where-Object { $_ }
        foreach ($candidate in $candidates) {
            if (Test-Path -LiteralPath $candidate -PathType Leaf) { $exe = (Resolve-Path -LiteralPath $candidate).Path; break }
        }
    }
}
Add-Check "Bambu-Studio-Programm" ([bool]$exe) $(if ($exe) { $exe } else { "Nicht automatisch gefunden." }) "Falls installiert, den EXE-Pfad beim Diagnoseaufruf mit -BambuStudioPath angeben."

foreach ($port in @(4173, 4174)) {
    $listener = $null
    try {
        $client = New-Object System.Net.Sockets.TcpClient
        $async = $client.BeginConnect("127.0.0.1", $port, $null, $null)
        $connected = $async.AsyncWaitHandle.WaitOne(250)
        if ($connected -and $client.Connected) { $listener = $true }
        $client.Close()
    } catch { }
    Add-Check ("Port " + $port) (-not $listener) $(if ($listener) { "Bereits belegt oder Dienst läuft." } else { "Frei auf 127.0.0.1." }) "Wenn SILMO bereits läuft, ist ein belegter Port normal; sonst den anderen Prozess schliessen."
}

$profileRoots = @(
    (Join-Path $env:APPDATA "BambuStudio\\user"),
    (Join-Path $env:APPDATA "BambuStudioBeta\\user")
) | Where-Object { $_ -and (Test-Path -LiteralPath $_ -PathType Container) }
$profileCount = 0
foreach ($profileRoot in $profileRoots) {
    foreach ($kind in @("machine", "process", "filament")) {
        $folder = Join-Path $profileRoot ("*" + "\\" + $kind)
        $profileCount += @(Get-ChildItem -Path $folder -Filter "*.json" -File -ErrorAction SilentlyContinue).Count
    }
}
Add-Check "Bambu-Benutzerprofile" ($profileCount -gt 0) ($profileCount.ToString() + " JSON-Profil(e) in den gefundenen Benutzerordnern.") "Bambu Studio einmal starten und prüfen, ob Profile eingerichtet sind."

$failed = @($checks | Where-Object { $_.Status -ne "OK" })
Write-Output ""
Write-Output "SILMO / BAMBU – LOKALE DIAGNOSE (nur lesende Prüfung)"
Write-Output "Keine Profile werden geändert. Kein Druckauftrag wird gestartet."
$checks | Format-Table -AutoSize -Wrap
Write-Output ("Ergebnis: " + ($checks.Count - $failed.Count) + "/" + $checks.Count + " Prüfungen OK.")
if ($failed.Count -gt 0) { exit 1 }
exit 0
