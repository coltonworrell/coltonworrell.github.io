param([string]$Source, [string]$Out)
Push-Location $Source
try { & "$Source\node_modules\.bin\vite.cmd" build --base ./ --outDir "$Out\web" --emptyOutDir --logLevel warn | Out-Host } finally { Pop-Location }
if ($LASTEXITCODE -ne 0) { throw 'The hay feeder workshop did not build. The reason is in the lines above.' }

# The workshop's own server saves dimensions in the project folder. On the website they live in the visitor's browser.
$saved = node --input-type=module -e "import { existsSync, readFileSync } from 'node:fs'; import { pathToFileURL } from 'node:url'; const { overridesPath } = await import(pathToFileURL(process.argv[1] + '/scripts/read-parameters.mjs')); console.log(existsSync(overridesPath) ? JSON.stringify(JSON.parse(readFileSync(overridesPath, 'utf8'))) : '{}')" $Source
$script = (Get-Content "$PSScriptRoot\hay-feeder\dimensions.js" -Raw).Replace('/* the saved dimensions */ {}', $saved)
$page = "$Out\web\index.html"
$html = (Get-Content $page -Raw).Replace('<meta charset="utf-8">', "<meta charset=`"utf-8`"><script>$script</script>")
if (-not $html.Contains($script)) { throw 'The page of the hay feeder workshop has changed: the script that keeps dimensions was not added.' }
Set-Content $page $html -NoNewline
@{}