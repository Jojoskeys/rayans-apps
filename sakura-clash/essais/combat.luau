-- Essai de toutes les techniques et règles de combat, chaque paire dans son coin, en même temps.
local Rig = require(game.ReplicatedStorage.Shared.Rig)
local now, out, wait_, n = Combat.now, {}, 0, 0
while not Combat.live do task.wait(0.2) end
local function pair(idA, idB, dist)
	n += 1
	local o = Vector3.new(-600 + n * 90, 200, -900)
	local g = Instance.new("Part") g.Anchored, g.Size, g.Position, g.Parent = true, Vector3.new(84, 2, 84), o - Vector3.new(0, 1, 0), workspace.Map
	local function mk(id, z)
		local m = Rig.make(id)
		m.Name = "Essai" .. n
		m:SetAttribute("Zone", "essai" .. n)
		m:PivotTo(CFrame.lookAt(o + Vector3.new(0, 3.2, z), o + Vector3.new(0, 3.2, z < 0 and 40 or -40)))
		local f = Combat.add(m, nil, { zone = "essai" .. n, dummy = true })
		m.Parent = workspace.Fighters
		m.HumanoidRootPart:SetNetworkOwner(nil)
		f.ifr = 0
		return f
	end
	local a, b = mk(idA, dist / 2), mk(idB, -dist / 2)
	task.wait(0.4)
	return a, b, -Vector3.zAxis, function() for _, f in { a, b } do Combat.remove(f) f.model:Destroy() end g:Destroy() end
end
local function essai(name, fn)
	wait_ += 1
	task.spawn(function()
		local ok, r = pcall(fn)
		out[name] = ok and r or "ERREUR " .. tostring(r)
		wait_ -= 1
	end)
	task.wait(0.03)
end
local function r1(x) return math.round(x * 10) / 10 end
for _, id in Config.Order do
	for s = 1, 4 do
		if id == "Shiden" and s == 3 then continue end
		essai(id .. s, function()
			local a, b, d, fin = pair(id, "Homura", 6)
			if s == 4 then
				Combat.skill(a, 4, d)
				if a.cds[4] then return "ultime parti SANS Éveil" end
				a.energy = 100 Combat.awaken(a) task.wait(0.95) b.root.CFrame = CFrame.new(a.root.Position + d * 6) task.wait(0.1)
			end
			Combat.skill(a, s, d)
			local went, frozen, slow, veil, down = a.cds[s] ~= nil, false, false, false, false
			local t = now()
			while now() - t < 2.3 do
				task.wait()
				if b.model:GetAttribute("Frozen") and b.frozen > now() then frozen = true end
				slow = slow or b.slow > now() veil = veil or a.hidden == true down = down or b.down > now()
			end
			local h = b.hum.Health
			local x = `parti={went} degats={r1(100 - h)} gele={frozen} ralenti={slow} voile={veil} a_terre={down} attaquant={r1(a.hum.Health)} eveil_apres={a.awake > now()}`
			fin() return x
		end)
	end
end
essai("contre", function() local a, b, d, fin = pair("Shiden", "Homura", 5) Combat.skill(a, 3, d) task.wait(0.2) Combat.m1(b, -d, false) task.wait(0.9) local x = `defenseur={a.hum.Health} attaquant={r1(b.hum.Health)}` fin() return x end)
essai("garde", function() local a, b, d, fin = pair("Homura", "Shiden", 5) Combat.block(b, true) task.wait(0.3) Combat.m1(a, d, false) task.wait(0.3) local x = `vie={b.hum.Health} jauge={b.guard}` fin() return x end)
essai("garde_dos", function() local a, b, d, fin = pair("Homura", "Shiden", 5) b.root.CFrame = CFrame.lookAt(b.root.Position, b.root.Position + d) Combat.block(b, true) task.wait(0.3) Combat.m1(a, d, false) task.wait(0.3) local x = `vie={b.hum.Health} (doit baisser)` fin() return x end)
essai("parade", function() local a, b, d, fin = pair("Homura", "Shiden", 5) Combat.m1(a, d, false) task.wait(0.05) Combat.block(b, true) task.wait(0.25) local x = `vie={b.hum.Health} attaquant_sonne={r1(a.stun - now())}` fin() return x end)
essai("garde_brisee", function() local a, b, d, fin = pair("Homura", "Shiden", 5) b.guard = 10 Combat.block(b, true) task.wait(0.3) Combat.m1(a, d, false) task.wait(0.25) local x = `vie={b.hum.Health} sonne={r1(b.stun - now())} garde={b.blocking}` fin() return x end)
essai("quatre_coups", function() local a, b, d, fin = pair("Homura", "Shiden", 5) for i = 1, 4 do Combat.m1(a, d, false) task.wait(0.31) end task.wait(0.2) local x = `vie={b.hum.Health} a_terre={b.down > now()}` fin() return x end)
essai("uppercut_aerien", function()
	local a, b, d, fin = pair("Homura", "Shiden", 5)
	for i = 1, 4 do Combat.m1(a, d, i == 4) task.wait(i < 4 and 0.31 or 0.36) end
	local ya, yb, air = a.root.Position.Y - 200, b.root.Position.Y - 200, a.airUntil
	Combat.m1(a, Combat.flat(b.root.Position - a.root.Position), true) task.wait(0.35)
	local x = `hauteur_att={r1(ya)} hauteur_vic={r1(yb)} fenetre={air ~= nil} vie={r1(b.hum.Health)} a_terre={b.down > now()} `
	task.wait(0.4) x ..= `hauteur_fin={r1(b.root.Position.Y - 200)}` fin() return x
end)
essai("burst", function() local a, b, d, fin = pair("Homura", "Shiden", 5) Combat.m1(a, d, false) task.wait(0.25) local s = b.stun > now() Combat.dash(b, d) local s2 = b.stun > now() task.wait(0.4) local x = `sonne_avant={s} apres={s2} ecart={r1((a.root.Position - b.root.Position).Magnitude)} attente={r1(b.burst - now())}` fin() return x end)
essai("esquive_intouchable", function() local a, b, d, fin = pair("Homura", "Shiden", 5) Combat.m1(a, d, false) task.wait(0.03) Combat.dash(b, Vector3.xAxis) task.wait(0.3) local x = `vie={b.hum.Health}` fin() return x end)
essai("ko", function() local a, b, d, fin = pair("Homura", "Shiden", 5) local got local old = Combat.onKill Combat.onKill = function(x, y, h) if y == b then got = x == a else old(x, y, h) end end b.lastHurt = now() b.hum.Health = 2 Combat.m1(a, d, false) task.wait(0.4) Combat.onKill = old local x = `ko_annonce={got} mort={b.dead}` fin() return x end)
while wait_ > 0 do task.wait(0.1) end
return out
