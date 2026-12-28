--!strict
-- Tous les réglages du jeu : temps en secondes, distances en studs.
local C = {}

C.MaxHealth = 100
C.Fighters = 6 -- combattants dans l'arène, robots compris
C.RoundTime = 180
C.ResultTime = 10
C.WalkSpeed = 21
C.AwakeSpeed = 25

C.M1 = {
	startup = 0.13,
	interval = 0.3,
	endlag = 0.55, -- après le 5e coup
	reset = 1.1, -- l'enchaînement repart à zéro
	damage = { 3, 3, 3, 3, 5 },
	stun = 0.5,
	reach = 6.5,
	width = 5.5,
}
C.Dash = { cooldown = 1.8, time = 0.22, speed = 78, iframes = 0.2 }
C.Block = { max = 100, m1 = 12, regen = 14, regenDelay = 1.5, parry = 0.16, parryStun = 0.95, breakStun = 1.7 }
C.Burst = { cooldown = 25, radius = 12 }
C.Awake = { time = 20, damage = 1.2, cooldown = 0.65 }
C.Scene = 3.1 -- durée de la transformation, pour ceux qui en ont une (intouchable pendant ce temps)
C.ComboLimit = 26 -- garde-fou : au-delà, la victime est projetée et protégée
-- Suites au saut : chacune relance le combo, mais une seule fois par combo (« used » garde t, s, l, a).
C.Follow = {
	tilt = { key = "t", lag = 0.4, stun = 1, clip = "upper" }, -- 2 coups, puis saut + coup : soulève
	slam = { key = "s", lag = 0.42, stun = 1.1, clip = "smash" }, -- 3 coups, puis saut + coup : écrase au sol
	launch = { key = "l", lag = 0.55, stun = 1.15, clip = "upper" }, -- 4 coups, puis saut + coup : envoie en l'air
	air = { key = "a", lag = 0.45, stun = 1.25, clip = "slamdown" }, -- le coup donné en l'air après l'envol
}
function C.follow(i: number, jump: boolean, used: string): string?
	local k = jump and ({ [3] = "tilt", [4] = "slam", [5] = "launch" })[i]
	return if k and not string.find(used, C.Follow[k].key) then k else nil
end
C.Energy = { deal = 1.25, take = 0.7 }
-- La Couronne des saisons
C.Point = { ko = 1, king = 2 }
C.Season = { grace = 4, every = 7, warn = 1.5, radius = 7, count = 3, aimed = 2, iceDash = 1.4 }
C.Seasons = {
	Homura = { fr = "ÉTÉ DE BRAISES", en = "EMBER SUMMER", rfr = "Le sol crache le feu", ren = "The ground spits fire" },
	Shiden = { fr = "SAISON DES ORAGES", en = "STORM SEASON", rfr = "La foudre cherche une proie", ren = "Lightning hunts for prey" },
	Setsu = { fr = "HIVER ÉTERNEL", en = "ENDLESS WINTER", rfr = "Le sol glisse : tes esquives vont plus loin", ren = "Slippery ground: dashes go further" },
	Kage = { fr = "NUIT D'ÉCLIPSE", en = "ECLIPSE NIGHT", rfr = "Les noms et les vies disparaissent", ren = "Names and health bars vanish" },
}
function C.dashSpeed(zone: string?)
	return C.Dash.speed * (zone == "arena" and workspace:GetAttribute("Season") == "Setsu" and C.Season.iceDash or 1)
end
C.Reward = { ko = 25, assist = 10, round = 30, win = 100, tutorial = 150 }

export type Skill = { role: string?, fr: string, en: string, dfr: string, den: string, cd: number, busy: number, clip: string, ult: boolean? }

local function rgb(r, g, b) return Color3.fromRGB(r, g, b) end

C.Order = { "Homura", "Shiden", "Setsu", "Kage" }
C.Roster = {
	Homura = {
		name = "HOMURA", kanji = "炎", price = 0, ease = 1,
		style = { fr = "Poings de feu", en = "Fire fists" },
		bio = { fr = "Fonce, colle l'adversaire et l'étouffe sous les coups. Idéal pour débuter.", en = "Rushes in and smothers the enemy with blows. Best pick for beginners." },
		color = rgb(255, 106, 48), light = rgb(255, 205, 120), dark = rgb(120, 22, 20), set = "fist",
		skills = {
			{ fr = "Poing Comète", en = "Comet Fist", dfr = "Charge en ligne droite et projette.", den = "Straight charge that sends flying.", role = "fin", cd = 7, busy = 0.75, clip = "comet" },
			{ fr = "Volée de Braises", en = "Ember Volley", dfr = "Huit frappes rapides devant toi.", den = "Eight rapid strikes in front of you.", role = "ext", cd = 10, busy = 1.25, clip = "volley" },
			{ fr = "Pilier Ardent", en = "Blazing Pillar", dfr = "Frappe le sol, tout autour s'envole.", den = "Slams the ground and launches everyone nearby.", role = "start", cd = 13, busy = 0.9, clip = "slam" },
			{ fr = "Soleil Levant", en = "Rising Sun", dfr = "Ultime : un soleil s'écrase devant toi.", den = "Ultimate: a sun crashes in front of you.", cd = 5, busy = 1.7, clip = "sun", ult = true },
		},
		-- techniques de la forme éveillée
		awake = {
			{ fr = "Croc du Soleil", en = "Sun Fang", dfr = "Charge, trois coups et un croc qui soulève.", den = "Rush, three blows and a rising fang.", role = "start", cd = 7, busy = 1.05, clip = "croc" },
			{ fr = "Pluie de Comètes", en = "Comet Rain", dfr = "Six poings de feu lancés en rafale.", den = "Six flaming fists thrown in a flurry.", role = "ext", cd = 9, busy = 1.15, clip = "jets" },
			{ fr = "Couronne Ardente", en = "Blazing Crown", dfr = "Un anneau de feu aspire tout, puis éclate.", den = "A ring of fire pulls everyone in, then bursts.", role = "ext", cd = 12, busy = 1.2, clip = "couronne" },
			{ fr = "Soleil Levant", en = "Rising Sun", dfr = "Ultime : un soleil géant s'écrase devant toi.", den = "Ultimate: a giant sun crashes in front of you.", cd = 5, busy = 1.7, clip = "sun", ult = true },
		},
	},
	Shiden = {
		name = "SHIDEN", kanji = "雷", price = 0, ease = 2,
		style = { fr = "Sabre de foudre", en = "Lightning blade" },
		bio = { fr = "Traverse l'arène en un éclair et punit la moindre erreur.", en = "Crosses the arena in a flash and punishes every mistake." },
		color = rgb(96, 170, 255), light = rgb(225, 240, 255), dark = rgb(28, 34, 86), set = "blade",
		skills = {
			{ fr = "Éclair Tranchant", en = "Flash Cut", dfr = "Traverse et coupe tout sur la ligne.", den = "Dashes through and cuts everything in line.", role = "start", cd = 8, busy = 0.7, clip = "flash" },
			{ fr = "Lame d'Orage", en = "Storm Crescent", dfr = "Un croissant de foudre à distance.", den = "A ranged crescent of lightning.", role = "ext", cd = 9, busy = 0.6, clip = "crescent" },
			{ fr = "Contre-Foudre", en = "Thunder Counter", dfr = "Si on te frappe, tu ripostes dans le dos.", den = "Get hit and you strike back from behind.", role = "spec", cd = 14, busy = 0.95, clip = "counter" },
			{ fr = "Mille Éclairs", en = "Thousand Bolts", dfr = "Ultime : dix coupes, puis le tonnerre.", den = "Ultimate: ten cuts, then the thunder.", cd = 5, busy = 1.9, clip = "thousand", ult = true },
		},
	},
	Setsu = {
		name = "SETSU", kanji = "氷", price = 400, ease = 2,
		style = { fr = "Danse de glace", en = "Ice dance" },
		bio = { fr = "Ralentit, enferme et gèle. Garde ses ennemis à distance.", en = "Slows, traps and freezes. Keeps enemies at a distance." },
		color = rgb(120, 225, 245), light = rgb(240, 253, 255), dark = rgb(38, 74, 122), set = "fist",
		skills = {
			{ fr = "Lances de Givre", en = "Frost Lances", dfr = "Trois éclats qui ralentissent.", den = "Three shards that slow enemies.", role = "start", cd = 7, busy = 0.6, clip = "cast" },
			{ fr = "Mur de Glace", en = "Ice Wall", dfr = "Un rempart jaillit et repousse.", den = "A rampart bursts out and pushes back.", role = "fin", cd = 13, busy = 0.7, clip = "raise" },
			{ fr = "Gel Absolu", en = "Absolute Freeze", dfr = "Un souffle qui gèle sur place.", den = "A breath that freezes enemies solid.", role = "ext", cd = 15, busy = 0.8, clip = "breath" },
			{ fr = "Hiver Éternel", en = "Endless Winter", dfr = "Ultime : tout gèle, puis tout éclate.", den = "Ultimate: everything freezes, then shatters.", cd = 5, busy = 1.9, clip = "sun", ult = true },
		},
	},
	Kage = {
		name = "KAGE", kanji = "影", price = 800, ease = 3,
		style = { fr = "Dagues d'ombre", en = "Shadow daggers" },
		bio = { fr = "Disparaît, surgit dans le dos et vole la vie. Pour joueurs patients.", en = "Vanishes, appears behind you and steals life. For patient players." },
		color = rgb(170, 84, 255), light = rgb(236, 205, 255), dark = rgb(24, 14, 38), set = "blade",
		skills = {
			{ fr = "Pas de l'Ombre", en = "Shadow Step", dfr = "Surgit derrière la cible la plus proche.", den = "Appears behind the nearest target.", role = "start", cd = 8, busy = 0.55, clip = "stab" },
			{ fr = "Griffes du Néant", en = "Void Claws", dfr = "Cinq griffes qui te soignent.", den = "Five claws that heal you.", role = "ext", cd = 11, busy = 0.95, clip = "claws" },
			{ fr = "Voile de Fumée", en = "Smoke Veil", dfr = "Invisible, puis prochain coup renforcé.", den = "Invisible, then your next hit is stronger.", role = "spec", cd = 16, busy = 0.35, clip = "vanish" },
			{ fr = "Éclipse", en = "Eclipse", dfr = "Ultime : un trou noir aspire puis explose.", den = "Ultimate: a black hole pulls in, then bursts.", cd = 5, busy = 1.8, clip = "sun", ult = true },
		},
	},
}

-- Techniques du moment : celles de la forme éveillée quand il y en a.
function C.skills(id: string, awake: boolean)
	local r = C.Roster[id]
	return awake and r.awake or r.skills
end

-- Combos à essayer au dojo : un nombre = coups simples, un mot = suite au saut, s1 à s4 = techniques.
C.Routes = {
	Homura = { { 3, "slam", 5 }, { 3, "slam", 3, "s2", 3, "s1" }, { "s3", 2, "tilt", 3, "slam", 4, "launch", "air", "s2", "s1" } },
	Shiden = { { 3, "slam", 5 }, { "s1", 3, "slam", 3, "s2" }, { 2, "tilt", 3, "slam", 4, "launch", "air", "s1", 5 } },
	Setsu = { { 3, "slam", 5 }, { "s3", 3, "slam", 3, "s2" }, { 2, "tilt", 3, "slam", 4, "launch", "air", "s3", 3, "s2" } },
	Kage = { { 3, "slam", 5 }, { "s1", 3, "slam", 3, "s2" }, { 2, "tilt", 3, "slam", 4, "launch", "air", "s2", 5 } },
}

-- Sons sous licence de la bibliothèque Roblox (Pro Sound Effects, KPM, Juice Music).
C.Sounds = {
	swing = { 9120728815, 9120729007, 9120728883 }, blade = { 9120972321, 9120972444, 9120972323 },
	punch = { 9117969687, 9117969717, 9117969584, 9117969878 }, cut = { 9119746751, 9119746759, 9119746592 },
	heavy = { 9114036511, 9113525643 }, block = { 9116654737, 9116656130 }, parry = { 9116654525 },
	guardbreak = { 9114591567 }, dash = { 9120972724 }, rock = { 9118617342, 9118616114 },
	fire = { 9114446852, 9114446802 }, boom = { 9117982450 }, bolt = { 9114277757, 9114277402 }, thunder = { 9126069487 },
	freeze = { 9125611419 }, shatter = { 9114855870, 9114856749 }, gong = { 9116654108 }, click = { 9118138906 },
	draw = { 9119748903 },
}
C.Music = { fight = 1841476670, menu = 1839872620 }

return C
