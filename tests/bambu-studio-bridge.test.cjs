const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const script = fs.readFileSync('scripts/bambu-studio-bridge.ps1', 'utf8');
const docs = fs.readFileSync('docs/BAMBU_STUDIO_INTEGRATION.md', 'utf8');

test('Bambu Studio bridge exposes intended local actions', () => {
  for (const action of ['Detect', 'Open', 'Info', 'Prepare', 'Slice']) assert.match(script, new RegExp(action));
  for (const flag of ['--info', '--orient', '--arrange', '--slice', '--export-3mf']) assert.ok(script.includes(flag));
});

test('bridge validates input and separates source from output', () => {
  assert.match(script, /Test-Path -LiteralPath \$InputFile/);
  assert.match(script, /\.3mf/);
  assert.match(script, /\.stl/);
  assert.match(script, /if \(\$output -eq \$input\)/);
});

test('bridge does not start prints or contact network services', () => {
  assert.doesNotMatch(script, /mqtt|https?:\/\/|print\s+start|access.?code/i);
  assert.match(docs, /startet keine Druckaufträge/);
  assert.match(docs, /localhost/);
});

test('bridge can list local user profiles without changing profile files', () => {
  assert.match(script, /ValidateSet\("Detect", "Profiles"/);
  assert.match(script, /function Get-BambuProfileCatalog/);
  assert.match(script, /BambuStudioBeta/);
  assert.match(script, /ConvertTo-Json -Depth 5 -Compress/);
  assert.match(script, /Get-ChildItem -LiteralPath \$folder -Filter "\*\.json" -File/);
  assert.doesNotMatch(script, /Set-Content|Out-File|Copy-Item|Remove-Item.*profile/i);
});

test('selected profile IDs resolve only against discovered local profile entries', () => {
  assert.match(script, /function Get-SelectedProfileArguments/);
  assert.match(script, /Where-Object \{ \$_\.id -eq \$selection\.machineId -and \$_\.type -eq "machine" \}/);
  assert.match(script, /Where-Object \{ \$_\.id -eq \$selection\.processId -and \$_\.type -eq "process" \}/);
  assert.match(script, /Where-Object \{ \$_\.id -eq \$id -and \$_\.type -eq "filament" \}/);
  assert.match(script, /--load-settings/);
  assert.match(script, /--load-filaments/);
  assert.match(script, /ProfileSelectionJson/);
});

test('profile catalog exposes compatibility metadata without exposing paths to the UI', () => {
  assert.match(script, /compatiblePrinters = @\(\$config\.compatible_printers/);
  assert.match(script, /\$compatiblePrintersCondition = ""/);
  assert.match(script, /\$compatiblePrinters = @\(\)/);
  assert.match(script, /inherits = if \(\$config\.inherits\)/);
});
