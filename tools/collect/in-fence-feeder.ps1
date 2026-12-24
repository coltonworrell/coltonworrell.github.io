param([string]$Source, [string]$Out)
New-Item -ItemType Directory "$Out\web" | Out-Null
# The two pages link to each other by file name, and the website cares about capital letters.
(Get-Content "$Source\3D model.html" -Raw).Replace('href="Write-up.html"', 'href="write-up.html"') | Set-Content "$Out\web\index.html" -NoNewline
(Get-Content "$Source\Write-up.html" -Raw).Replace('href="3D model.html"', 'href="./"') | Set-Content "$Out\web\write-up.html" -NoNewline
@{ version = [regex]::Match((Get-Content "$Source\Write-up.html" -Raw), 'version (\d+)').Groups[1].Value }
