<#
.SYNOPSIS
    Puts a project's newest build on coltonworrell.github.io.
.DESCRIPTION
    Collects the build with tools\collect\<id>.ps1, checks it for private things, uploads it to the "builds" release
    of this repository, and starts the deploy. The site is up to date about two minutes later.
.EXAMPLE
    .\tools\publish.ps1 resilience
.EXAMPLE
    .\tools\publish.ps1 resilience -Background
    Returns at once and never fails, for build scripts and git hooks. The result ends up in builds\resilience.log.
.EXAMPLE
    .\tools\publish.ps1 resilience -LocalOnly
    Only collects the build. See it with: node tools/build.mjs, then node tools/serve.mjs
#>
param(
	[Parameter(Mandatory, Position = 0)][string]$Id,
	[switch]$Background,
	[switch]$LocalOnly
)
$ErrorActionPreference = 'Stop'
$repository = 'coltonworrell/coltonworrell.github.io'
$root = Split-Path $PSScriptRoot
$projects = Get-Content "$root\src\projects.json" -Raw | ConvertFrom-Json
$project = $projects | Where-Object id -eq $Id
if (-not $project) { throw "There is no project '$Id'. Known projects: $($projects.id -join ', ')" }

# A git hook is told which repository it runs in. That must not reach the git commands of other folders.
Remove-Item Env:GIT_* -ErrorAction Ignore

# One at a time: two commits in a row would otherwise build into the same folder.
$turn = [Threading.Mutex]::new($false, 'coltonworrell.github.io publish')

if ($Background) {
	$log = "$root\builds\$Id.log"
	New-Item -ItemType Directory "$root\builds" -Force | Out-Null
	if ((Test-Path $log) -and (Get-Content $log -Raw -ErrorAction Ignore) -match '(?m)^FAILED: .*') { Write-Host "The last website update of $($project.name) did not work. $($Matches[0])" }
	$script = @"
`$turn = [Threading.Mutex]::new(`$false, 'coltonworrell.github.io publish')
try { `$null = `$turn.WaitOne() } catch [Threading.AbandonedMutexException] { }
& { try { & '$PSCommandPath' '$Id' } catch { "FAILED: `$_" } } *> '$log'
"@
	Start-Process pwsh "-NoProfile -EncodedCommand $([Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($script)))" -WindowStyle Hidden -WorkingDirectory $root
	Write-Host "Updating $($project.name) on coltonworrell.github.io in the background. The result will be in $log"
	return
}

if (-not $LocalOnly) {
	# This PC has two GitHub accounts. The site belongs to coltonworrell, whichever one is active.
	$token = gh auth token --hostname github.com --user coltonworrell 2>$null
	if (-not $token) { throw 'GitHub does not know coltonworrell on this PC. Colton has to run: gh auth login --web --scopes workflow' }
}

try { $null = $turn.WaitOne() } catch [Threading.AbandonedMutexException] { }
try {
	$new = "$root\builds\$Id.new"
	if (Test-Path $new) { Remove-Item $new -Recurse -Force }
	New-Item -ItemType Directory "$new\downloads" -Force | Out-Null
	$about = & "$PSScriptRoot\collect\$Id.ps1" $project.source $new

	$found = & "$PSScriptRoot\scan.ps1" $new
	if ($found) { throw "Nothing was published, because $($project.name) contains private things: $($found -join '; ')" }

	$downloads = @(foreach ($download in $about.downloads) {
		$file = Get-Item "$new\downloads\$($download.file)"
		[ordered]@{ file = $file.Name; label = $download.label; size = $file.Length; sha256 = (Get-FileHash $file).Hash.ToLower() }
	})
	[ordered]@{ version = $about.version; published = (Get-Date).ToUniversalTime().ToString('o'); downloads = $downloads } |
		ConvertTo-Json -Depth 4 | Set-Content "$new\build.json"
	$build = "$root\builds\$Id"
	if (Test-Path $build) { Remove-Item $build -Recurse -Force }
	Rename-Item $new $Id
	if ($LocalOnly) { return "Collected $($project.name) in $build. Nothing was uploaded." }

	$staging = Join-Path ([IO.Path]::GetTempPath()) "publish-$(New-Guid)"
	New-Item -ItemType Directory $staging | Out-Null
	$before = $env:GH_TOKEN
	$env:GH_TOKEN = $token
	try {
		$files = @($downloads | ForEach-Object { "$build\downloads\$($_.file)" })
		if (Test-Path "$build\web") {
			[IO.Compression.ZipFile]::CreateFromDirectory("$build\web", "$staging\$Id.web.zip")
			$files += "$staging\$Id.web.zip"
		}
		# Last, so that it never describes files that are not there yet.
		Copy-Item "$build\build.json" "$staging\$Id.build.json"
		$files += "$staging\$Id.build.json"
		foreach ($file in $files) {
			gh release upload builds $file --clobber --repo $repository
			if ($LASTEXITCODE -ne 0) { throw "GitHub did not accept $(Split-Path $file -Leaf)." }
		}
		gh workflow run deploy.yml --repo $repository
		if ($LASTEXITCODE -ne 0) { throw 'The files are uploaded, but the deploy did not start.' }
	} finally {
		Remove-Item $staging -Recurse -Force
		$env:GH_TOKEN = $before
	}
	"Published $($project.name). It will be on https://coltonworrell.github.io in about two minutes."
} finally { $turn.ReleaseMutex() }
