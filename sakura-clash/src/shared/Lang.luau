--!strict
-- Français si le joueur est en français, anglais sinon.
local id = game:GetService("LocalizationService").RobloxLocaleId
local fr = string.sub(string.lower(id), 1, 2) == "fr"
return {
	fr = fr,
	T = function(f: string, e: string): string return if fr then f else e end,
	P = function(t: any): string return if fr then t.fr else t.en end,
	D = function(t: any): string return if fr then t.dfr else t.den end,
}
