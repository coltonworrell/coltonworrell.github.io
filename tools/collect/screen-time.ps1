param([string]$Source, [string]$Out)
Copy-Item "$Source\web" "$Out\web" -Recurse
@{}
