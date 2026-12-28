-- Essai de toutes les techniques et règles de combat, chaque paire dans son coin, en même temps.
local Rig = require(game.ReplicatedStorage.Shared.Rig)
local now, out, wait_, n = Combat.now, {}, 0, 0
local suivi, vrai = {}, Combat.onHit -- journal des coups reçus, par victime
Combat.onHit = function(a, v, kind, tag) if suivi[v] then table.insert(suivi[v], tostring(tag) .. "@" .. math.round((v.root.Position - a.root.Position).Magnitude) .. (v.down > now() and "!" or "")) end return vrai(a, v, kind, tag) end
while not Combat.live do task.wait(0.2) end
local function pair(idA, idB, dist)
	n += 1
	local o = Vector3.new(-600 + n * 90, 200, -900)
	local g = Instance.new("Part") g.Anchored, g.Size, g.Position, g.Parent = true, Vector3.new(84, 2, 240), o - Vector3.new(0, 1, 0), workspace.Map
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
				a.energy = 100 Combat.awaken(a) task.wait((Config.Roster[id].awake and Config.Scene or 0.9) + 0.05) b.root.CFrame = CFrame.new(a.root.Position + d * 6) task.wait(0.1)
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
for id, r in Config.Roster do if r.awake then for s = 1, 3 do -- techniques propres à la forme éveillée
	essai(id .. "Eveil" .. s, function()
		local a, b, d, fin = pair(id, "Shiden", 9)
		a.energy = 100 Combat.awaken(a) task.wait(1)
		Combat.m1(b, -d, false) task.wait(Config.Scene - 0.95)
		local intact = a.hum.Health
		b.root.CFrame = CFrame.new(a.root.Position + d * 8) task.wait(0.1)
		Combat.skill(a, s, d)
		local t, down, max = now(), false, 0
		while now() - t < 2.2 do task.wait() down = down or b.down > now() max = math.max(max, b.stun - now()) end
		local x = `parti={a.cds[s] ~= nil} degats={r1(100 - b.hum.Health)} sonne_max={r1(max)} a_terre={down} intouchable_pendant_la_scene={intact == a.hum.MaxHealth}`
		fin() return x
	end)
end end end
essai("contre", function() local a, b, d, fin = pair("Shiden", "Homura", 5) Combat.skill(a, 3, d) task.wait(0.2) Combat.m1(b, -d, false) task.wait(0.9) local x = `defenseur={a.hum.Health} attaquant={r1(b.hum.Health)}` fin() return x end)
essai("garde", function() local a, b, d, fin = pair("Homura", "Shiden", 5) Combat.block(b, true) task.wait(0.3) Combat.m1(a, d, false) task.wait(0.3) local x = `vie={b.hum.Health} jauge={b.guard}` fin() return x end)
essai("garde_dos", function() local a, b, d, fin = pair("Homura", "Shiden", 5) b.root.CFrame = CFrame.lookAt(b.root.Position, b.root.Position + d) Combat.block(b, true) task.wait(0.3) Combat.m1(a, d, false) task.wait(0.3) local x = `vie={b.hum.Health} (doit baisser)` fin() return x end)
essai("parade", function() local a, b, d, fin = pair("Homura", "Shiden", 5) Combat.m1(a, d, false) task.wait(0.05) Combat.block(b, true) task.wait(0.25) local x = `vie={b.hum.Health} attaquant_sonne={r1(a.stun - now())}` fin() return x end)
essai("garde_brisee", function() local a, b, d, fin = pair("Homura", "Shiden", 5) b.guard = 10 Combat.block(b, true) task.wait(0.3) Combat.m1(a, d, false) task.wait(0.25) local x = `vie={b.hum.Health} sonne={r1(b.stun - now())} garde={b.blocking}` fin() return x end)
essai("cinq_coups", function() local a, b, d, fin = pair("Homura", "Shiden", 5) for i = 1, 5 do Combat.m1(a, d, false) task.wait(0.31) end task.wait(0.1) local x = `vie={r1(b.hum.Health)} a_terre={b.down > now()} (doit etre true)` fin() return x end)
-- Chaque combo du carnet, joué touche par touche : la victime ne doit jamais redevenir libre avant la fin.
for _, id in Config.Order do for n, seq in Config.Routes[id] do
	essai("combo_" .. id .. n, function()
		local a, b, d, fin = pair(id, id == "Homura" and "Kage" or "Homura", 5)
		b.immortal, suivi[b] = true, {}
		local log, miss, dealt, t0 = {}, {}, 0, now()
		local function act(fn, tag, wait0)
			local t1, hp, n0 = now(), b.hum.Health, #log
			while now() - t1 < 1.2 do
				local dir = Combat.flat(b.root.Position - a.root.Position)
				local before = a.act
				fn(dir)
				if a.act ~= before then break end
				task.wait()
			end
			if b.stun <= now() and #log > 0 then table.insert(miss, "libre avant " .. tag) end
			local t2 = now()
			while now() - t2 < 1.4 and b.hum.Health >= hp - 0.01 do task.wait() end
			dealt += math.max(0, hp - b.hum.Health)
			if b.hum.Health >= hp - 0.01 then table.insert(miss, tag .. " rate a " .. r1((a.root.Position - b.root.Position).Magnitude) .. " dy " .. r1(b.root.Position.Y - a.root.Position.Y)) end
			b.hum.Health = 100
			table.insert(log, tag)
		end
		for k, x in seq do
			if type(x) == "number" then for i = 1, x do act(function(dir) Combat.m1(a, dir, false) end, "m" .. i) end
			elseif string.sub(x, 1, 1) == "s" and #x == 2 then
				local s = tonumber(string.sub(x, 2))
				act(function(dir) Combat.skill(a, s, dir) end, x)
				local t3 = now() while now() - t3 < 1.3 and a.free <= t3 - 0.02 and k < #seq do task.wait() end
			else act(function(dir) Combat.m1(a, dir, true) end, x) end
		end
		local x = `{#miss == 0 and "OK" or "!! " .. table.concat(miss, " ; ") .. " [" .. table.concat(suivi[b], " ") .. "]"} coups={#log} duree={r1(now() - t0)}s`
		fin() return x
	end)
end end
essai("burst", function() local a, b, d, fin = pair("Homura", "Shiden", 5) Combat.m1(a, d, false) task.wait(0.25) local s = b.stun > now() Combat.dash(b, d) local s2 = b.stun > now() task.wait(0.4) local x = `sonne_avant={s} apres={s2} ecart={r1((a.root.Position - b.root.Position).Magnitude)} attente={r1(b.burst - now())}` fin() return x end)
essai("esquive_intouchable", function() local a, b, d, fin = pair("Homura", "Shiden", 5) Combat.m1(a, d, false) task.wait(0.03) Combat.dash(b, Vector3.xAxis) task.wait(0.3) local x = `vie={b.hum.Health}` fin() return x end)
essai("ko", function() local a, b, d, fin = pair("Homura", "Shiden", 5) local got local old = Combat.onKill Combat.onKill = function(x, y, h) if y == b then got = x == a else old(x, y, h) end end b.lastHurt = now() b.hum.Health = 2 Combat.m1(a, d, false) task.wait(0.4) Combat.onKill = old local x = `ko_annonce={got} mort={b.dead}` fin() return x end)
while wait_ > 0 do task.wait(0.1) end
Combat.onHit = vrai
return out
