<#
.SYNOPSIS
    Sets up this PC: a commit in a project's own repository updates the website, and pushes here use the right account.
.DESCRIPTION
    Adds git hooks to every project with "publishOn": "commit" in src\projects.json. Git does not copy hooks along with
    a repository, so run this again after cloning a project anew, on a new PC, or after adding a project.
#>
$ErrorActionPreference = 'Stop'
$mark = 'installed by coltonworrell.github.io/tools/install-hooks.ps1'
$publish = "$PSScriptRoot\publish.ps1".Replace('\', '/')
foreach ($project in Get-Content "$(Split-Path $PSScriptRoot)\src\projects.json" -Raw | ConvertFrom-Json | Where-Object publishOn -eq 'commit') {
	$hooks = "$($project.source)\.git\hooks"
	if (-not (Test-Path "$($project.source)\.git")) { Write-Warning "$($project.name): $($project.source) has no git repository."; continue }
	New-Item -ItemType Directory $hooks -Force | Out-Null
	foreach ($name in 'post-commit', 'post-merge') {
		$file = "$hooks\$name"
		if ((Test-Path $file) -and -not (Select-String -LiteralPath $file -Pattern $mark -SimpleMatch -Quiet)) { Write-Warning "$($project.name) already has its own $name hook. Add this line to it: pwsh -NoProfile -File '$publish' $($project.id) -Background"; continue }
		[IO.File]::WriteAllText($file, @"
#!/bin/sh
# Updates $($project.name) on coltonworrell.github.io, $mark
# Only for the main branch in the project's own folder: a worktree or another branch is not finished work.
case "`$(git rev-parse --git-dir)" in */worktrees/*) exit 0 ;; esac
case "`$(git symbolic-ref --short -q HEAD)" in main|master) ;; *) exit 0 ;; esac
[ -f "$publish" ] || exit 0
pwsh -NoProfile -File "$publish" $($project.id) -Background
exit 0
"@.Replace("`r`n", "`n") + "`n")
	}
	"$($project.name): a commit now updates the website."
}

# This PC has two GitHub accounts. Pushes of this repository go out as coltonworrell, whichever one is active.
$key = 'credential.https://github.com.helper'
$site = Split-Path $PSScriptRoot
git -C $site config --local --unset-all $key
git -C $site config --local --add $key ''
git -C $site config --local --add $key '!f() { test "$1" = get || exit 0; echo username=coltonworrell; echo "password=$(gh auth token --hostname github.com --user coltonworrell)"; }; f'
'This repository: pushes use the account coltonworrell.'
