-- La Couronne des saisons : le roi impose sa saison à toute l'arène. Des zones s'annoncent au sol, puis frappent
-- tout le monde sauf lui. Battre le roi, c'est prendre sa couronne et changer le monde.
local Combat = require(script.Parent.Combat)
local Config = require(game:GetService("ReplicatedStorage").Shared.Config)
local Seasons = {}
local rng = Random.new()
local king, nextOmen = nil, 0
Combat.zones = {} -- dangers annoncés, lus aussi par les robots

function Seasons.king() return king end
function Seasons.drop()
	if king and king.model.Parent then king.model:SetAttribute("Crown", nil) end
	king = nil
	table.clear(Combat.zones)
	workspace:SetAttribute("Season", nil)
end
function Seasons.crown(f)
	if not Combat.alive(f) then Seasons.drop() return end
	if king and king.model.Parent then king.model:SetAttribute("Crown", nil) end
	king = f
	table.clear(Combat.zones)
	f.model:SetAttribute("Crown", true)
	workspace:SetAttribute("Season", f.id)
	nextOmen = Combat.now() + Config.Season.grace
	Combat.cue("crown", f.model, f.id)
end

local UP = Vector3.yAxis
local STRIKE = {
	Homura = function(k, v) Combat.hit(k, v, { dmg = 6, stun = 0.9, up = true, heavy = true, push = UP * 52, time = 0.15, kind = "fire", pierce = true, env = true }) end,
	Shiden = function(k, v) Combat.hit(k, v, { dmg = 7, stun = 1, heavy = true, kind = "bolt", pierce = true, env = true }) end,
	Setsu = function(k, v) if Combat.hit(k, v, { dmg = 5, stun = 1, kind = "ice", pierce = true, env = true }) and Combat.alive(v) then Combat.freeze(v, 1) end end,
	Kage = function(k, v, p)
		local d = p - v.root.Position
		Combat.hit(k, v, { dmg = 6, stun = 0.8, heavy = true, kind = "shadow", pierce = true, env = true, push = Vector3.new(d.X, 0, d.Z) * 4, time = 0.2 })
	end,
}

local function omen(k)
	local S = Config.Season
	local prey, spots = {}, {}
	for _, v in Combat.all do if v ~= k and v.zone == "arena" and Combat.alive(v) and not v.hidden then table.insert(prey, v) end end
	rng:Shuffle(prey)
	for i = 1, math.min(S.aimed, #prey) do table.insert(spots, prey[i].root.Position) end
	while #spots < S.count do
		local a, r = rng:NextNumber(0, math.pi * 2), rng:NextNumber(8, 46)
		table.insert(spots, Vector3.new(math.cos(a) * r, 3, math.sin(a) * r))
	end
	local at = Combat.now() + S.warn
	local mine = {}
	for i, p in spots do
		spots[i] = Combat.ground(Vector3.new(p.X, 3, p.Z))
		mine[i] = { pos = spots[i], r = S.radius, at = at, brave = {} }
		table.insert(Combat.zones, mine[i])
	end
	Combat.cue("omen", k.id, spots, S.radius, at)
	task.delay(S.warn, function()
		for _, z in mine do
			local i = table.find(Combat.zones, z)
			if i then table.remove(Combat.zones, i) end
		end
		if king ~= k or not Combat.alive(k) or not Combat.live then return end
		Combat.cue("strike", k.id, spots, S.radius)
		for _, v in table.clone(Combat.all) do
			if v == k or v.zone ~= "arena" or not Combat.alive(v) then continue end
			for _, p in spots do
				local d = v.root.Position - p
				if Vector3.new(d.X, 0, d.Z).Magnitude < S.radius and d.Y < 12 then STRIKE[k.id](k, v, p) break end
			end
		end
	end)
end

task.spawn(function()
	while true do
		task.wait(0.2)
		if king and not Combat.alive(king) then Seasons.drop() end
		if king and Combat.live and Combat.now() >= nextOmen then
			nextOmen = Combat.now() + Config.Season.every
			local ok, e = pcall(omen, king)
			if not ok then warn("Saison : " .. tostring(e)) end
		end
	end
end)
return Seasons
