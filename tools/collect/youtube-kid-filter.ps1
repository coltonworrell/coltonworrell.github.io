param([string]$Source, [string]$Out)
# Built from src\ in a temporary folder, so the copy that is loaded in the browser stays as it is.
$copy = Join-Path ([IO.Path]::GetTempPath()) "kid-filter-$(New-Guid)"
New-Item -ItemType Directory $copy | Out-Null
try {
	Copy-Item "$Source\build.js", "$Source\src" $copy -Recurse
	node "$copy\build.js" | Out-Host
	if ($LASTEXITCODE -ne 0) { throw 'The extension did not build. The reason is in the lines above.' }
	$downloads = foreach ($browser in @{ folder = 'brave-edge'; label = 'Download for Brave, Edge or Chrome' }, @{ folder = 'firefox'; label = 'Download for Firefox (untested)' }) {
		$file = "youtube-kid-filter-$($browser.folder).zip"
		Compress-Archive "$copy\$($browser.folder)\*" "$Out\downloads\$file"
		@{ file = $file; label = $browser.label }
	}
	@{ version = (Get-Content "$copy\brave-edge\manifest.json" -Raw | ConvertFrom-Json).version; downloads = $downloads }
} finally { Remove-Item $copy -Recurse -Force }
