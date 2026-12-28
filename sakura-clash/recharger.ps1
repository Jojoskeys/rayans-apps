param([switch]$Essais) # -Essais : version avec la prise d'essai, jamais publiée
# Ferme seulement le Studio de Sakura Clash, refabrique la place, la rouvre.
if (Get-Process | Where-Object { $_.ProcessName -match '^(VALORANT|League of Legends|LeagueClient)' }) { "JEU EN COURS : on attend"; exit 1 }
$s = Get-Process RobloxStudioBeta -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle -match 'SakuraClash' }
if ($s) { $s | ForEach-Object { Stop-Process -Id $_.Id -Force; $_.WaitForExit(8000) | Out-Null } }
$nom = if ($Essais) { "essais" } else { "default" }
$place = if ($Essais) { "SakuraClash-essais" } else { "SakuraClash" }
& "C:\Program Files\Git\bin\sh.exe" "$PSScriptRoot/build.sh" $nom $place
Remove-Item "$PSScriptRoot\$place.rbxlx.lock" -ErrorAction SilentlyContinue
$exe = (Get-ChildItem "$env:LOCALAPPDATA\Roblox\Versions\*\RobloxStudioBeta.exe" | Select-Object -Last 1).FullName
Start-Process $exe -ArgumentList "`"$PSScriptRoot\$place.rbxlx`""
# Studio met une quinzaine de secondes à s'ouvrir : on rend la main tout de suite.
