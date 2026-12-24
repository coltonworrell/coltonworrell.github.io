param([string]$Source, [string]$Out)
# src\build.ps1 in the project makes the installer.
Copy-Item "$Source\dist\LemnisCouch-Setup.exe" "$Out\downloads"
@{ downloads = @(@{ file = 'LemnisCouch-Setup.exe'; label = 'Download for Windows' }) }