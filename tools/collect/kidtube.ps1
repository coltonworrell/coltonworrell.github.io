param([string]$Source, [string]$Out)
# The APKs for the family's TVs hold a private update key. This builds one without it, which cannot update itself.
$jdk = Get-ChildItem 'C:\Program Files\Eclipse Adoptium' -Directory -Filter 'jdk-17*' | Select-Object -Last 1
$before = $env:JAVA_HOME
$env:JAVA_HOME = $jdk.FullName
$started = Get-Date
Push-Location $Source
try { & .\gradlew.bat :smarttubetv:assembleStkidsRelease -PkidPublic --console=plain | Out-Host } finally { Pop-Location; $env:JAVA_HOME = $before }
if ($LASTEXITCODE -ne 0) { throw 'KidTube did not build. The reason is in the lines above.' }
$apk = Get-ChildItem "$Source\smarttubetv\build\outputs\apk\stkids\release" -Filter '*universal.apk' | Sort-Object LastWriteTime | Select-Object -Last 1
if ($apk.LastWriteTime -lt $started) { throw "Gradle made no new APK; $($apk.Name) is from $($apk.LastWriteTime)." }
Move-Item $apk.FullName "$Out\downloads\KidTube.apk"
@{
	version   = [regex]::Match($apk.Name, '_([\d.]+)-').Groups[1].Value
	downloads = @(@{ file = 'KidTube.apk'; label = 'Download for Android TV' })
}