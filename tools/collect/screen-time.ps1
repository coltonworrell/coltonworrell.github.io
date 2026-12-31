param([string]$Source, [string]$Out)
Copy-Item "$Source\web" "$Out\web" -Recurse
# The app that Build-Tv.ps1 made. Devices that have it get newer ones from the Screen Time server (Publish-Tv.ps1).
$app = "$Source\tv\build\screentime-tv.apk"
$about = Get-Content "$Source\tv\build\tv.json" -Raw | ConvertFrom-Json
if ((Get-FileHash $app).Hash -ne $about.sha256) { throw 'tv.json does not belong to the app. Run tools\Build-Tv.ps1 again.' }
Copy-Item $app "$Out\web\screentime.apk"
@{ version = "$($about.version)" }
