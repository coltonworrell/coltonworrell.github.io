<#
.SYNOPSIS
    Lists private things found in the files of a folder, also inside zip, jar, apk, mrpack and docx files.
.DESCRIPTION
    Looks for access keys and Windows user folders, and for what is listed in private-words.txt: names, PC names,
    addresses, one regular expression per line. Git ignores that file, because this repository is public.
#>
param([Parameter(Mandatory)][string]$Folder)

$patterns = @(
	'github_pat_\w{20,}', 'gh[pousr]_[A-Za-z0-9]{30,}', 'sk-(or|ant|proj)-[\w-]{16,}'
	'-----BEGIN [A-Z ]*PRIVATE KEY-----\s*\n?[A-Za-z0-9+/]{20}', '(?i:[A-Z]:[\\/]{1,2}Users[\\/]{1,2}(?!Public|Default|\w*%|<)\w+)'
	'(?i:secret|password)=[A-Za-z0-9+/]{16,}'
)
$list = "$PSScriptRoot\private-words.txt"
if (Test-Path $list) { $patterns += Get-Content $list | Where-Object { $_.Trim() } | ForEach-Object { "(?i:\b(?:$($_.Trim()))\b)" } }
else { Write-Warning "$list is missing, so names and PC names are not checked." }
$finder = [regex]::new(($patterns -join '|'), 'Compiled')

function Search-Bytes([byte[]]$Bytes, [string]$Name) {
	if ($Bytes.Length -gt 3 -and $Bytes[0] -eq 0x50 -and $Bytes[1] -eq 0x4B -and $Bytes[2] -eq 3) {
		$archive = [IO.Compression.ZipArchive]::new([IO.MemoryStream]::new($Bytes))
		foreach ($entry in $archive.Entries) {
			if (-not $entry.Length) { continue }
			$content = [IO.MemoryStream]::new()
			$stream = $entry.Open()
			$stream.CopyTo($content)
			$stream.Dispose()
			Search-Bytes $content.ToArray() "$Name > $($entry.FullName)"
		}
		$archive.Dispose()
		return
	}
	$text = [Text.Encoding]::Latin1.GetString($Bytes)
	# Windows programs store text with a zero after each letter.
	foreach ($version in $text, $text.Replace("`0", '')) {
		foreach ($match in $finder.Matches($version)) { "$Name contains `"$($match.Value.Substring(0, [Math]::Min(24, $match.Length)))`"" }
	}
}

Get-ChildItem $Folder -Recurse -File -Force | ForEach-Object {
	Search-Bytes ([IO.File]::ReadAllBytes($_.FullName)) ([IO.Path]::GetRelativePath($Folder, $_.FullName))
} | Sort-Object -Unique