--!strict
-- Deux langues. Au départ : français si Roblox est en français, anglais sinon. Le bouton du menu change tout de suite.
local id = game:GetService("LocalizationService").RobloxLocaleId
local fr = string.sub(string.lower(id), 1, 2) == "fr"
local L = {}
local twin: { [string]: { [string]: string } } = { fr = {}, en = {} } -- textes déjà affichés : anglais -> français, et l'inverse
local function pick(f: string, e: string): string
	twin.fr[e], twin.en[f] = f, e
	return if fr then f else e
end
function L.isFr(): boolean return fr end
L.T = pick
function L.P(t: any): string return pick(t.fr, t.en) end
function L.D(t: any): string return pick(t.dfr, t.den) end
-- Retraduit les textes posés une fois pour toutes ; les autres se refont seuls.
function L.set(french: boolean, roots: { Instance })
	if french == fr then return end
	fr = french
	local map = if fr then twin.fr else twin.en
	local parts = {}
	for from in map do if #from >= 4 then table.insert(parts, from) end end
	table.sort(parts, function(a, b) return #a > #b end)
	for _, root in roots do
		for _, x in root:GetDescendants() do
			if not (x:IsA("TextLabel") or x:IsA("TextButton")) or x.Text == "" then continue end
			local s = x.Text
			local to = map[s]
			if not to then
				for _, from in parts do -- texte composé, par exemple « ENTRAÎNEMENT 1 / 7 »
					local a, b = string.find(s, from, 1, true)
					if a and b then to = string.sub(s, 1, a - 1) .. map[from] .. string.sub(s, b + 1) s = to end
				end
			end
			if to then x.Text = to end
		end
	end
end
return L
