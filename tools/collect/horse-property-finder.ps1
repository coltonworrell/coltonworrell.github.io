param([string]$Source, [string]$Out)
# Everything runs on a copy, so the app's own listings, notes and settings are never touched.
$copy = Join-Path ([IO.Path]::GetTempPath()) "property-finder-$(New-Guid)"
New-Item -ItemType Directory "$copy\data" | Out-Null
try {
	Copy-Item "$Source\lib", "$Source\public", "$Source\config.json", "$Source\package.json", "$Source\node_modules" $copy -Recurse
	Copy-Item "$Source\data\geo" "$copy\data\geo" -Recurse
	node --no-warnings "$PSScriptRoot\horse-property-finder\export.mjs" $Source $copy "$Out\web" | Out-Host
	if ($LASTEXITCODE -ne 0) { throw 'The property finder export failed. The reason is in the lines above.' }
} finally { Remove-Item $copy -Recurse -Force }
@{}