param([string]$Source, [string]$Out)
# tools\export-friends-pack.ps1 in the project makes both packs.
$pack = Get-ChildItem "$Source\dist" -Filter 'MinecraftParty-*.mrpack' | Sort-Object LastWriteTime | Select-Object -Last 1
Copy-Item $pack.FullName, "$Source\dist\MinecraftParty-server.zip" "$Out\downloads"
@{
	downloads = @(
		@{ file = $pack.Name; label = 'Download the player pack' }
		@{ file = 'MinecraftParty-server.zip'; label = 'Download the server pack' }
	)
}