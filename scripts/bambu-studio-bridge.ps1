[CmdletBinding()]
param(
    [ValidateSet("Detect", "Profiles", "Open", "Info", "Prepare", "Slice")]
    [string]$Action = "Detect",
    [string]$InputFile,
    [string]$OutputFile,
    [string]$BambuStudioPath,
    [string]$ProcessSettingsJson,
    [string]$ProfileSelectionJson
)
$ErrorActionPreference = "Stop"

function Resolve-BambuStudio {
    param([string]$ExplicitPath)
    if ($ExplicitPath) {
        if (-not (Test-Path -LiteralPath $ExplicitPath -PathType Leaf)) { throw "Bambu-Studio-Programm nicht gefunden: $ExplicitPath" }
        return (Resolve-Path -LiteralPath $ExplicitPath).Path
    }
    foreach ($commandName in @("bambu-studio.exe", "BambuStudio.exe")) {
        $command = Get-Command $commandName -ErrorAction SilentlyContinue
        if ($command -and $command.Source -and (Test-Path -LiteralPath $command.Source)) { return $command.Source }
    }
    $candidates = @(
        (Join-Path $env:ProgramFiles "Bambu Studio\bambu-studio.exe"),
        (Join-Path $env:ProgramFiles "Bambu Studio\BambuStudio.exe"),
        (Join-Path $env:LOCALAPPDATA "Programs\Bambu Studio\bambu-studio.exe"),
        (Join-Path $env:LOCALAPPDATA "Programs\Bambu Studio\BambuStudio.exe")
    ) | Where-Object { $_ }
    foreach ($candidate in $candidates) {
        if (Test-Path -LiteralPath $candidate -PathType Leaf) { return (Resolve-Path -LiteralPath $candidate).Path }
    }
    throw "Bambu Studio wurde nicht automatisch gefunden. Übergib -BambuStudioPath mit dem Pfad zur installierten EXE."
}

function Get-BambuProfileCatalog {
    $roots = @(
        (Join-Path $env:APPDATA "BambuStudio"),
        (Join-Path $env:APPDATA "BambuStudioBeta")
    ) | Where-Object { $_ -and (Test-Path -LiteralPath $_ -PathType Container) }
    $entries = @()
    $seen = @{}
    foreach ($root in $roots) {
        $userRoot = Join-Path $root "user"
        if (Test-Path -LiteralPath $userRoot -PathType Container) {
            foreach ($userFolder in Get-ChildItem -LiteralPath $userRoot -Directory -ErrorAction SilentlyContinue) {
                foreach ($kind in @("machine", "process", "filament")) {
                    $folder = Join-Path $userFolder.FullName $kind
                    if (-not (Test-Path -LiteralPath $folder -PathType Container)) { continue }
                    foreach ($file in Get-ChildItem -LiteralPath $folder -Filter "*.json" -File -ErrorAction SilentlyContinue) {
                        if ($file.Length -gt 5MB) { continue }
                        try {
                            $config = Get-Content -LiteralPath $file.FullName -Raw | ConvertFrom-Json
                            $label = $null
                            foreach ($key in @("name", "printer_settings_id", "print_settings_id", "filament_settings_id")) {
                                if ($config.PSObject.Properties.Name -contains $key) {
                                    $value = $config.$key
                                    if ($value -is [array]) { $value = $value[0] }
                                    if ($value) { $label = [string]$value; break }
                                }
                            }
                            if (-not $label) { $label = [IO.Path]::GetFileNameWithoutExtension($file.Name) }
                            $canonical = [IO.Path]::GetFullPath($file.FullName)
                            $hash = [Security.Cryptography.SHA256]::Create()
                            try {
                                $bytes = [Text.Encoding]::UTF8.GetBytes($canonical.ToLowerInvariant())
                                $id = ([BitConverter]::ToString($hash.ComputeHash($bytes))).Replace("-", "").ToLowerInvariant()
                            } finally { $hash.Dispose() }
                            if (-not $seen.ContainsKey($id)) {
                                $seen[$id] = $true
                                $inherits = ""
                                if ($config.inherits) { $inherits = [string]$config.inherits }
                                $compatiblePrinters = @()
                                if ($config.compatible_printers -is [array]) {
                                    $compatiblePrinters = @($config.compatible_printers | Where-Object { $_ -is [string] })
                                }
                                $compatiblePrintersCondition = ""
                                if ($config.compatible_printers_condition) {
                                    $compatiblePrintersCondition = [string]$config.compatible_printers_condition
                                }
                                $entries += [pscustomobject]@{
                                    id = $id; type = $kind; name = $label
                                    source = "Benutzerprofil"; fileName = $file.Name; path = $canonical
                                    inherits = $inherits
                                    compatiblePrinters = $compatiblePrinters
                                    compatiblePrintersCondition = $compatiblePrintersCondition
                                }
                            }
                        } catch { }
                    }
                }
            }
        }
    }
    return @($entries | Sort-Object type, name)
}

function Get-SelectedProfileArguments {
    param([string]$SelectionJson)
    if (-not $SelectionJson) { return @() }
    $selection = ConvertFrom-Json -InputObject $SelectionJson
    $allowed = @("machineId", "processId", "filamentIds")
    foreach ($property in $selection.PSObject.Properties) { if ($property.Name -notin $allowed) { throw "Unbekannte Profil-Auswahl." } }
    $catalog = @(Get-BambuProfileCatalog)
    $argsOut = @()
    $machine = $null
    $process = $null
    if ($selection.machineId) {
        if ([string]$selection.machineId -notmatch "^[a-f0-9]{64}$") { throw "Ungültige Druckerprofil-ID." }
        $machine = $catalog | Where-Object { $_.id -eq $selection.machineId -and $_.type -eq "machine" } | Select-Object -First 1
        if (-not $machine) { throw "Druckerprofil wurde nicht gefunden." }
    }
    if ($selection.processId) {
        if ([string]$selection.processId -notmatch "^[a-f0-9]{64}$") { throw "Ungültige Prozessprofil-ID." }
        $process = $catalog | Where-Object { $_.id -eq $selection.processId -and $_.type -eq "process" } | Select-Object -First 1
        if (-not $process) { throw "Prozessprofil wurde nicht gefunden." }
    }
    if ($machine -or $process) {
        $machinePath = if ($machine) { $machine.path } else { "" }
        $processPath = if ($process) { $process.path } else { "" }
        if (($machinePath + $processPath) -match ";") { throw "Profilpfad enthält ein nicht unterstütztes Trennzeichen." }
        $argsOut += @("--load-settings", "$machinePath;$processPath")
    }
    if ($null -ne $selection.filamentIds) {
        if ($selection.filamentIds -isnot [array] -or $selection.filamentIds.Count -gt 8) { throw "Ungültige Filamentprofil-Auswahl." }
        $filamentPaths = @()
        foreach ($id in $selection.filamentIds) {
            if ([string]$id -notmatch "^[a-f0-9]{64}$") { throw "Ungültige Filamentprofil-ID." }
            $profile = $catalog | Where-Object { $_.id -eq $id -and $_.type -eq "filament" } | Select-Object -First 1
            if (-not $profile) { throw "Filamentprofil wurde nicht gefunden." }
            if ($profile.path -match ";") { throw "Filamentprofilpfad enthält ein nicht unterstütztes Trennzeichen." }
            $filamentPaths += $profile.path
        }
        if ($filamentPaths.Count -gt 0) { $argsOut += @("--load-filaments", ($filamentPaths -join ";")) }
    }
    return $argsOut
}

function Quote-ProcessArgument {
    param([string]$Value)
    if ($Value -match '[\s"]') {
        return '"' + ($Value -replace '(\\*)"', '$1$1\"' -replace '(\\+)$', '$1$1') + '"'
    }
    return $Value
}

function Invoke-BambuCli {
    param([string]$Executable, [string[]]$Arguments, [switch]$Wait)
    $quoted = @($Arguments | ForEach-Object { Quote-ProcessArgument $_ })
    $stdout = Join-Path ([IO.Path]::GetTempPath()) ("silmo-bambu-" + [guid]::NewGuid().ToString("N") + ".out.txt")
    $stderr = Join-Path ([IO.Path]::GetTempPath()) ("silmo-bambu-" + [guid]::NewGuid().ToString("N") + ".err.txt")
    $process = $null
    try {
        if (-not $Wait) {
            Start-Process -FilePath $Executable -ArgumentList ($quoted -join " ") | Out-Null
            return
        }
        $process = Start-Process -FilePath $Executable -ArgumentList ($quoted -join " ") -PassThru -Wait -RedirectStandardOutput $stdout -RedirectStandardError $stderr
        $outText = if (Test-Path -LiteralPath $stdout) { Get-Content -LiteralPath $stdout -Raw } else { "" }
        $errText = if (Test-Path -LiteralPath $stderr) { Get-Content -LiteralPath $stderr -Raw } else { "" }
        if ($outText) { Write-Output $outText }
        if ($errText) { Write-Warning $errText }
        if ($process.ExitCode -ne 0) { throw "Bambu Studio meldet Exit-Code $($process.ExitCode). Details: $stderr" }
        return $process
    }
    finally {
        if ($process -and $process.ExitCode -eq 0) {
            Remove-Item -LiteralPath $stdout, $stderr -Force -ErrorAction SilentlyContinue
        }
    }
}

try {
    $exe = Resolve-BambuStudio -ExplicitPath $BambuStudioPath
    if ($Action -eq "Detect") {
        [pscustomobject]@{ Found = $true; Executable = $exe; Note = "Vorhandene Bambu-Studio-Version wird verwendet." } | Format-List
        exit 0
    }
    if ($Action -eq "Profiles") {
        Get-BambuProfileCatalog | ConvertTo-Json -Depth 5 -Compress
        exit 0
    }
    if (-not $InputFile -or -not (Test-Path -LiteralPath $InputFile -PathType Leaf)) {
        throw "Bitte eine vorhandene STL- oder 3MF-Datei mit -InputFile angeben."
    }
    $input = (Resolve-Path -LiteralPath $InputFile).Path
    $extension = [IO.Path]::GetExtension($input).ToLowerInvariant()
    if ($extension -notin @(".3mf", ".stl")) { throw "Unterstützt werden nur .3mf- und .stl-Dateien." }
    if ($Action -eq "Open") {
        Invoke-BambuCli -Executable $exe -Arguments @($input)
        Write-Output "Datei wurde an Bambu Studio übergeben."
        exit 0
    }
    if ($Action -eq "Info") {
        Invoke-BambuCli -Executable $exe -Arguments @("--info", $input) -Wait | Out-Host
        exit 0
    }
    if (-not $OutputFile) {
        $base = [IO.Path]::GetFileNameWithoutExtension($input)
        $folder = Split-Path -Parent $input
        $suffix = if ($Action -eq "Prepare") { "-vorbereitet" } else { "-gesliced" }
        $OutputFile = Join-Path $folder ($base + $suffix + ".3mf")
    }
    $output = [IO.Path]::GetFullPath($OutputFile)
    if ([IO.Path]::GetExtension($output).ToLowerInvariant() -ne ".3mf") { throw "Die Ausgabedatei muss die Endung .3mf haben." }
    if ($output -eq $input) { throw "Eingabe und Ausgabe dürfen nicht dieselbe Datei sein." }
    if ($Action -eq "Prepare") {
        $arguments = @("--debug", "2", "--orient", "--arrange", "1", "--export-3mf", $output, $input)
    }
    elseif ($Action -eq "Slice") {
        $arguments = @("--debug", "2", "--slice", "0")
        $arguments += @(Get-SelectedProfileArguments -SelectionJson $ProfileSelectionJson)
        if ($ProcessSettingsJson) {
            $settings = ConvertFrom-Json -InputObject $ProcessSettingsJson
            $allowed = @("layerHeight", "wallLoops", "infillPercent", "supportEnabled")
            foreach ($property in $settings.PSObject.Properties) {
                if ($property.Name -notin $allowed) { throw "Nicht unterstützte Druckeinstellung: $($property.Name)" }
            }
            if ($settings.PSObject.Properties.Name -contains "layerHeight") {
                $v = [double]$settings.layerHeight
                if ($v -lt 0.04 -or $v -gt 0.4 -or [math]::Abs($v / 0.01 - [math]::Round($v / 0.01)) -gt 0.000001) { throw "Ungültige Schichthöhe." }
                $arguments += "--layer_height=$($v.ToString([Globalization.CultureInfo]::InvariantCulture))"
            }
            if ($settings.PSObject.Properties.Name -contains "wallLoops") {
                $v = [int]$settings.wallLoops
                if ($v -lt 1 -or $v -gt 10 -or [double]$settings.wallLoops -ne $v) { throw "Ungültige Anzahl Wandlinien." }
                $arguments += "--wall_loops=$v"
            }
            if ($settings.PSObject.Properties.Name -contains "infillPercent") {
                $v = [int]$settings.infillPercent
                if ($v -lt 0 -or $v -gt 100 -or [double]$settings.infillPercent -ne $v) { throw "Ungültige Fülldichte." }
                $arguments += "--sparse_infill_density=$v"
            }
            if ($settings.PSObject.Properties.Name -contains "supportEnabled") {
                if ($settings.supportEnabled -isnot [bool]) { throw "Stützstrukturen müssen EIN oder AUS sein." }
                $supportValue = if ($settings.supportEnabled) { 1 } else { 0 }
                $arguments += "--enable_support=$supportValue"
            }
        }
        $arguments += @("--export-3mf", $output, $input)
    }
    else { throw "Unbekannte Aktion: $Action" }
    Invoke-BambuCli -Executable $exe -Arguments $arguments -Wait | Out-Host
    if (Test-Path -LiteralPath $output -PathType Leaf) { Write-Output "Fertig: $output" }
    else { throw "Bambu Studio hat keine erwartete 3MF-Ausgabe erstellt. Prüfe CLI-Logs und Druckprofile." }
}
catch {
    Write-Error $_
    exit 1
}
