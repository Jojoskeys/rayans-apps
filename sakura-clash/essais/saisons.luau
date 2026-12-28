-- Essai de la Couronne des saisons, dans la vraie arène, robots retirés le temps de l'essai (une vingtaine de secondes).
local Rig = require(game.ReplicatedStorage.Shared.Rig)
local out, now = {}, Combat.now
while not Combat.live do task.wait(0.2) end
local S = Config.Season
local oldF, oldG, oldE = Config.Fighters, S.grace, S.every
Config.Fighters = 0
for _, f in table.clone(Bots.list) do if Seasons.king() == f then Seasons.drop() end Combat.remove(f) f.model:Destroy() end
table.clear(Bots.list)
Seasons.drop()
local made = {}
local function mk(id, x)
	local m = Rig.make(id)
	m.Name = "Saison_" .. id
	m:SetAttribute("Zone", "arena") m:SetAttribute("Label", id)
	m:PivotTo(CFrame.new(x, 3.4, 20))
	local f = Combat.add(m, nil, { zone = "arena", label = id })
	m.Parent = workspace.Fighters
	m.HumanoidRootPart:SetNetworkOwner(nil)
	f.ifr = 0
	table.insert(made, f)
	return f
end
local function ko(a, v) v.ifr = 0 v.blocking = false v.hum.Health = 1 Combat.hit(a, v, { dmg = 5, kind = "punch" }) end
local function say(k, ok, x) out[k] = (ok and "OK " or "ECHEC ") .. tostring(x) end
local ok, e = pcall(function()
	S.every = 1e6
	local ids = Config.Order
	for i, id in ids do
		Seasons.drop()
		S.grace = 0.3
		local k, v, w = mk(id, -14), mk(ids[i % 4 + 1], 14), mk("Homura", 0)
		ko(k, w)
		say(id .. "_premier_ko", Seasons.king() == k and workspace:GetAttribute("Season") == id and k.pts == 1, `saison={workspace:GetAttribute("Season")} points={k.pts}`)
		local hp, khp = v.hum.Health, k.hum.Health
		local froze, top = false, 0
		local t = now()
		while now() - t < S.warn + 1.1 do task.wait() froze = froze or v.frozen ~= nil and v.frozen > now() top = math.max(top, v.root.Position.Y) end
		say(id .. "_zone", v.hum.Health < hp and k.hum.Health >= khp and (id ~= "Setsu" or froze) and (id ~= "Homura" or top > 6), `victime {hp}->{math.round(v.hum.Health * 10) / 10} roi {khp}->{k.hum.Health} gele={froze} hauteur={math.round(top)}`)
		ko(v, k)
		say(id .. "_roi_battu", Seasons.king() == v and v.pts == 2 and workspace:GetAttribute("Season") == v.id, `nouveau roi={Seasons.king() and Seasons.king().id} points={v.pts}`)
		Combat.remove(v) task.wait(0.3)
		say(id .. "_roi_parti", Seasons.king() == nil and workspace:GetAttribute("Season") == nil, "couronne libre")
		for _, f in made do Combat.remove(f) f.model:Destroy() end
		table.clear(made)
	end
end)
if not ok then out.ERREUR = tostring(e) end
for _, f in made do Combat.remove(f) f.model:Destroy() end
Seasons.drop()
Config.Fighters, S.grace, S.every = oldF, oldG, oldE
return out
