param([string]$Source, [string]$Out)
# release.ps1 in the game's folder makes this build. It has just run when it is what called the publish tool.
$web = "$Source\builds\web"
if (-not (Test-Path "$web\index.html")) { throw "There is no web build in $web. Run .\release.ps1 itch in $Source first." }
Copy-Item $web "$Out\web" -Recurse
$apk = "$Source\builds\android\Resilience.apk"
$downloads = @()
if (Test-Path $apk) {
	Copy-Item $apk "$Out\downloads"
	$downloads += @{ file = 'Resilience.apk'; label = 'Download for Android' }
} else { Write-Warning "There is no $apk, so the site offers no Android download." }
@{ version = [regex]::Match((Get-Content "$Source\resilience\export_presets.cfg" -Raw), 'version/name="([^"]+)"').Groups[1].Value; downloads = $downloads }