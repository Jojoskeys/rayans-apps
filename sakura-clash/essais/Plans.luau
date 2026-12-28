-- Plans des films : mise en place côté serveur, trajet de caméra côté client. Absent du jeu livré.
-- Le soleil est vers -X : une caméra qui regarde vers -X filme à contre-jour.
local V = Vector3.new
local P = {}
local function lisse(t, a, b) local x = math.clamp((t - a) / (b - a), 0, 1) return x * x * (3 - 2 * x) end
local function entre(a, b, k) return a + (b - a) * k end
P.lisse, P.entre = lisse, entre
local Z = Vector3.zAxis

-- Teaser ------------------------------------------------------------------
P.silhouettes = { dur = 3.4, zone = "menu", cam = function(t) local k = t / 3.4 return V(entre(253, 249, k), 3.2, entre(-1.2, 1.2, k)), V(230, 5.4, 0), 42 end }
P.shiden = { dur = 2.4, acteurs = { { "Shiden", V(0, 0, 13), -Z }, { "Kage", V(0, 0, -13), Z } },
	cam = function(t) return V(entre(5.2, 4.6, t / 2.4), 4.3, 6.6), V(0.2, 4.5, 13), 32 end }
P.face = { dur = 2.4, acteurs = P.shiden.acteurs, cam = function(t) return V(2.6, 5.4, entre(18.6, 17.8, t / 2.4)), V(-0.6, 3.8, -13), 30 end }
local function fragile(_, a) a[2].hum.Health = 4 a[2].lastHurt = 1e12 end -- tombera au prochain coup, sans se soigner
P.coup = { dur = 5, acteurs = P.shiden.acteurs, avant = fragile, attente = 0.4, -- 2,4 s d'attente, puis Éclair Tranchant ; le K.O. change la saison
	actes = { { 2.4 - 0.17, function(E, a) E.Combat.skill(a[1], 1, -Z) end } },
	cam = function(t) return V(entre(31, 29, t / 5), 3, 0), V(0, 6.4, 0), 50 end }
P.ciel = { dur = 5, acteurs = { { "Shiden", V(40, 0, -50), -Z } }, avant = function(E, a) E.Seasons.crown(a[1]) end, attente = 2, cam = function(t) return V(40, 5, entre(-2, 2, t / 5)), V(-70, 26, 0), 50 end }

-- Bande-annonce : deux techniques par combattant -----------------------------
local function duo(id, autre, d, s, quand, cam, dur, avant)
	return { dur = dur or 2.8, acteurs = { { id, V(0, 0, d / 2), -Z }, { autre, V(0, 0, -d / 2), Z } }, avant = avant,
		actes = { { quand or 0.6, function(E, a) E.Combat.skill(a[1], s, -Z) end } }, cam = cam }
end
local function cote(x, h, z, vise, fov, pousse) return function(t) return V(x - (pousse or 1.5) * t / 2.8, h, z), vise, fov end end
P.homura1 = duo("Homura", "Setsu", 20, 1, 0.6, cote(20, 3, 6, V(0, 4, -4), 52))
P.homura3 = duo("Homura", "Shiden", 8, 3, 0.6, cote(24, 2.4, -6, V(0, 7, 0), 56))
P.shiden1 = duo("Shiden", "Kage", 18, 1, 0.6, function(t) return V(9, 4, entre(-20, -17, t / 2.8)), V(-1, 4, 2), 50 end)
P.shiden3 = duo("Shiden", "Homura", 5, 3, 0.4, cote(15, 3.4, 3, V(0, 4, 0), 48))
P.shiden3.actes[2] = { 0.85, function(E, a) E.Combat.m1(a[2], Z, false) end }
P.setsu3 = duo("Setsu", "Homura", 11, 3, 0.6, cote(18, 3, 8, V(0, 4, -3), 50))
P.setsu2 = duo("Setsu", "Kage", 9, 2, 0.6, cote(22, 3, -12, V(0, 5, 0), 52))
P.kage1 = duo("Kage", "Shiden", 24, 1, 0.6, function(t) return V(11, 3.6, entre(-20, -18, t / 2.8)), V(0, 4, -8), 50 end)
P.kage2 = duo("Kage", "Setsu", 6, 2, 0.5, cote(16, 3.2, 5, V(0, 4, -2), 48))
local function eveil(E, a) a[1].energy = 100 E.Combat.awaken(a[1]) end
P.eveil = { dur = 2.4, acteurs = { { "Homura", V(0, 0, 9), -Z }, { "Kage", V(0, 0, -9), Z } }, actes = { { 0.5, eveil } },
	cam = function(t) return V(entre(10, 8, t / 2.4), 2.2, 3), V(0, 4.6, 9), 44 end }
P.soleil = { dur = 4.6, acteurs = P.eveil.acteurs, avant = eveil, attente = 1.2,
	actes = { { 0.4, function(E, a) a[2].hum.Health = 5 a[2].lastHurt = E.Combat.now() E.Combat.skill(a[1], 4, -Z) end } },
	cam = function(t) return V(entre(44, 40, t / 4.6), 4, 14), V(0, 10, -4), 58 end }
P.mille = { dur = 3.4, acteurs = { { "Shiden", V(0, 0, 5), -Z }, { "Homura", V(-4, 0, -5), Z } }, avant = eveil, attente = 1.2,
	actes = { { 0.4, function(E, a) E.Combat.skill(a[1], 4, -Z) end } }, cam = function() return V(40, 7, 6), V(0, 6, 0), 54 end }
P.hiver = { dur = 3.4, acteurs = { { "Setsu", V(0, 0, 5), -Z }, { "Kage", V(-4, 0, -6), Z } }, avant = eveil, attente = 1.2,
	actes = { { 0.4, function(E, a) E.Combat.skill(a[1], 4, -Z) end } }, cam = function() return V(42, 8, -8), V(0, 6, 0), 54 end }
P.eclipse = { dur = 3.4, acteurs = { { "Kage", V(0, 0, 9), -Z }, { "Shiden", V(-3, 0, -9), Z } }, avant = eveil, attente = 1.2,
	actes = { { 0.4, function(E, a) E.Combat.skill(a[1], 4, -Z) end } }, cam = function() return V(42, 5, 4), V(0, 8, -4), 54 end }

-- La Couronne des saisons -----------------------------------------------------
-- Prise de couronne : le K.O. tombe, l'arène change dans le même plan. a[2] porte la couronne d'avant.
local function prise(id, roi, d, s, cam, quand)
	return { dur = 4.2, acteurs = { { id, V(0, 0, d / 2), -Z }, { roi, V(0, 0, -d / 2), Z } }, attente = 2.2,
		avant = function(E, a) E.Seasons.crown(a[2]) fragile(E, a) end,
		actes = { { quand or 1, function(E, a) E.Combat.skill(a[1], s, -Z) end } }, cam = cam }
end
P.roiHomura = prise("Homura", "Kage", 18, 1, cote(24, 4, 8, V(0, 5.6, -3), 54))
P.roiShiden = prise("Shiden", "Homura", 20, 1, cote(24, 3.4, -9, V(0, 5.6, -1), 56))
P.roiSetsu = prise("Setsu", "Shiden", 10, 3, cote(20, 3.6, 7, V(0, 5.4, -1), 52))
P.roiKage = prise("Kage", "Setsu", 22, 1, cote(24, 3.4, -9, V(0, 5.6, -1), 58))
-- Zones : la saison frappe tout le monde, sauf le roi au centre.
local function zones(id, x, y, z2)
	return { dur = 4, grace = 2, attente = 1.6, avant = function(E, a) E.Seasons.crown(a[1]) end,
		acteurs = { { id, V(0, 0, 14), -Z }, { x, V(-13, 0, -3), Z }, { y, V(11, 0, -9), Z } },
		cam = function(t) return V(entre(6, 4, t / 4), 9, entre(33, 31, t / 4)), V(0, 6, -8), 56 end }
end
P.zonesHomura = zones("Homura", "Shiden", "Setsu")
P.zonesShiden = zones("Shiden", "Homura", "Kage")
P.zonesSetsu = zones("Setsu", "Homura", "Shiden")
P.zonesKage = zones("Kage", "Setsu", "Homura")
-- Ouverture à froid : Homura attaque le roi Kage et tombe.
P.defaite = { dur = 2.8, acteurs = { { "Kage", V(0, 0, -7), Z }, { "Homura", V(0, 0, 8), -Z } }, attente = 2.2,
	avant = function(E, a) E.Seasons.crown(a[1]) fragile(E, a) end,
	actes = { { 0.35, function(E, a) E.Combat.m1(a[2], -Z, false) end }, { 1.1, function(E, a) E.Combat.skill(a[1], 1, Z) end } },
	cam = function(t) return V(entre(15, 13, t / 2.8), 2.6, 12), V(0, 4, 3), 48 end }
P.arene = { dur = 5.2, cam = function(t) local k = t / 5.2 return V(entre(40, 20, k), entre(18, 6, k), entre(42, 30, k)), V(0, 4, -2), 56 end,
	acteurs = { { "Homura", V(4, 0, 22), -Z }, { "Shiden", V(-10, 0, 0), Z }, { "Setsu", V(10, 0, -8), Z }, { "Kage", V(0, 0, -18), Z } } }
-- Finale : Éveil, silence, Soleil Levant sur le roi Kage, l'été gagne l'arène.
P.eveil.avant, P.eveil.attente = function(E, a) E.Seasons.crown(a[2]) end, 2.2
P.soleil.avant, P.soleil.attente = function(E, a) E.Seasons.crown(a[2]) eveil(E, a) end, 2.4
-- Le roi, en contre-plongée, soleil noir derrière lui.
P.couronne = { dur = 2.8, acteurs = { { "Kage", V(0, 0, 0), Vector3.xAxis } }, avant = function(E, a) E.Seasons.crown(a[1]) end, attente = 2.4,
	cam = function(t) return V(entre(10.5, 8.2, t / 2.8), 2.4, entre(4.6, 3.6, t / 2.8)), V(0, 5.5, 0), 48 end }
P.ete = { dur = 5.4, acteurs = { { "Homura", V(40, 0, -50), -Z } }, avant = P.ciel.avant, attente = 2, cam = function(t) return V(40, 5, entre(2, -2, t / 5.4)), V(-70, 26, 0), 50 end }
return P
