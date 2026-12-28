-- Les seize techniques. Chacune : effets annoncés aux clients (cue) + coups validés ici.
local RunService = game:GetService("RunService")
local C = require(script.Parent.Combat)
local S = { Homura = {}, Shiden = {}, Setsu = {}, Kage = {} }
local UP = Vector3.yAxis
local hit, box, sphere, after, push, cue = C.hit, C.box, C.sphere, C.after, C.push, C.cue

-- Avance jusqu'à un mur au plus, en restant dans l'arène.
local function reach(f, dir, dist)
	local p = f.root.Position
	local w = C.wall(p, p + dir * dist)
	return w and math.max(0, w.Distance - 2.5) or dist
end

local function shoot(f, from, dir, speed, life, radius, onHit, stopAtFirst)
	local pos, t0, seen, act = from, C.now(), {}, f.model
	local con
	con = RunService.Heartbeat:Connect(function(dt)
		if C.now() - t0 > life or not act.Parent then con:Disconnect() return end
		local nxt = pos + dir * speed * dt
		if C.wall(pos, nxt) then con:Disconnect() return end
		pos = nxt
		for _, v in sphere(f, pos, radius) do
			if not seen[v] then
				seen[v] = true
				onHit(v, pos)
				if stopAtFirst then con:Disconnect() return end
			end
		end
	end)
end

-- HOMURA --------------------------------------------------------------
S.Homura[1] = function(f, dir)
	after(f, 0.16, function()
		local d = reach(f, dir, 30)
		local near = d + 3 -- la charge s'arrête au contact de la première cible : le client avance avant de savoir qu'il a touché
		for _, v in box(f, f.root.Position, dir, d + 2, 5) do near = math.min(near, (v.root.Position - f.root.Position):Dot(dir)) end
		d = math.max(1, near - 3)
		push(f, dir * 105, d / 105)
		cue("comet", f.model, dir, d / 105)
		if not f.player then task.delay(d / 105, function() if f.root.Parent and C.now() >= f.stun then f.root.AssemblyLinearVelocity = Vector3.zero end end) end
		local done = false
		for i = 0, 7 do
			after(f, i * 0.04, function()
				if done or i * 0.04 > d / 105 + 0.06 then return end
				for _, v in box(f, f.root.Position, dir, 6, 6) do
					done = true
					C.stopPush(f)
					hit(f, v, { dmg = 11, down = true, push = dir * 78 + UP * 26, kind = "fire", guard = 34 })
				end
			end)
		end
	end)
end
S.Homura[2] = function(f, dir)
	cue("volley", f.model, dir)
	for i = 1, 8 do
		after(f, 0.08 + i * 0.11, function()
			if i < 8 then push(f, dir * 11, 0.09) end
			for _, v in box(f, f.root.Position, dir, 7.5, 6.5) do
				hit(f, v, i < 8 and { dmg = 1.3, stun = 0.45, weight = 0.4, push = dir * 11, time = 0.09, kind = "fire", guard = 6 }
					or { dmg = 4, stun = 0.95, free = 0.12, heavy = true, push = C.gather(f, v, dir), kind = "fire", guard = 12 })
			end
		end)
	end
end
S.Homura[3] = function(f)
	push(f, UP * 34, 0.12, true)
	after(f, 0.16, function() push(f, UP * -90, 0.12, true) end)
	local near = C.nearest(f, 13)
	after(f, 0.28, function()
		local g = C.ground(f.root.Position)
		cue("pillar", g, 13)
		for _, v in sphere(f, f.root.Position, 13) do
			hit(f, v, { dmg = 8, stun = 1.25, free = 0.3, up = true, heavy = true, push = UP * 30 + (v == near and C.flat(f.root.Position - v.root.Position) * math.max(0, (v.root.Position - f.root.Position).Magnitude - 4) * 6 or Vector3.zero), time = 0.16, kind = "fire", guard = 40 })
		end
	end)
end
S.Homura[4] = function(f, dir)
	local g = C.ground(f.root.Position + dir * reach(f, dir, 20))
	cue("sun", f.model, g, 0.95)
	after(f, 0.95, function()
		cue("sunburst", g, 19)
		for _, v in sphere(f, g + UP * 3, 19) do
			hit(f, v, { dmg = 34, down = true, push = C.flat(v.root.Position - g) * 80 + UP * 48, time = 0.22, kind = "fire", guard = 100 })
		end
	end)
end

-- HOMURA éveillé ------------------------------------------------------
S.HomuraEveil = {}
S.HomuraEveil[1] = function(f, dir)
	after(f, 0.16, function()
		local d = reach(f, dir, 34)
		local near = d + 3
		for _, v in box(f, f.root.Position, dir, d + 2, 6) do near = math.min(near, (v.root.Position - f.root.Position):Dot(dir)) end
		d = math.max(1, near - 3)
		local time = d / 130
		push(f, dir * 130, time)
		cue("comet", f.model, dir, time)
		if not f.player then task.delay(time, function() if f.root.Parent and C.now() >= f.stun then f.root.AssemblyLinearVelocity = Vector3.zero end end) end
		for i = 1, 4 do
			after(f, time + (i - 1) * 0.11, function()
				cue("croc", f.model, dir, i)
				for _, v in box(f, f.root.Position, dir, 8, 7, 9) do
					local to = C.gather(f, v, dir)
					hit(f, v, i < 4 and { dmg = 2.5, stun = 0.6, weight = 0.5, push = to, time = 0.09, kind = "fire", guard = 9 }
						or { dmg = 5, stun = 1.3, free = 0.22, up = true, heavy = true, push = to + UP * 38, time = 0.13, kind = "fire", guard = 20 })
				end
			end)
		end
	end)
end
S.HomuraEveil[2] = function(f, dir)
	for i = 1, 6 do
		after(f, 0.1 + i * 0.12, function()
			local side = Vector3.new(-dir.Z, 0, dir.X) * (i % 2 == 0 and -1.6 or 1.6)
			local from = f.root.Position + dir * 2 + side
			local d = (dir * 26 - side).Unit
			cue("braise", from, d, 105, 0.42)
			shoot(f, from, d, 105, 0.42, 4, function(v)
				hit(f, v, i < 6 and { dmg = 2.2, stun = 0.55, weight = 0.5, push = dir * 8, time = 0.08, kind = "fire", guard = 7 }
					or { dmg = 5, stun = 1.05, free = 0.1, heavy = true, push = dir * 10, kind = "fire", guard = 14 })
			end, true)
		end)
	end
end
S.HomuraEveil[3] = function(f)
	local c = f.root.Position
	cue("couronne", c, 17, 0.75)
	for i = 0, 4 do
		after(f, 0.2 + i * 0.11, function()
			for _, v in sphere(f, c, 17) do
				local d = c - v.root.Position
				local flat = Vector3.new(d.X, 0, d.Z)
				hit(f, v, { tick = true, dmg = 0.8, stun = 0.5, kind = "fire", guard = 5, push = flat.Magnitude > 5 and flat.Unit * math.min(60, (flat.Magnitude - 4) * 7) or Vector3.zero, time = 0.1 })
			end
		end)
	end
	after(f, 0.78, function()
		cue("pillar", C.ground(c), 13)
		for _, v in sphere(f, c, 14) do
			hit(f, v, { dmg = 8, stun = 1.25, free = 0.25, up = true, heavy = true, push = UP * 32, time = 0.14, kind = "fire", guard = 40 })
		end
	end)
end
S.HomuraEveil[4] = S.Homura[4]

-- SHIDEN --------------------------------------------------------------
S.Shiden[1] = function(f, dir)
	after(f, 0.17, function()
		local from, d = f.root.Position, reach(f, dir, 30)
		local far -- on s'arrête juste derrière la dernière cible traversée, pour rester dans le combat
		for _, v in box(f, from, dir, d + 2, 5) do far = math.max(far or 0, (v.root.Position - from):Dot(dir)) end
		if far then d = math.min(d, far + 6) end
		C.warp(f, CFrame.lookAt(from + dir * d, from + dir * (d + 1)))
		cue("flash", f.model, from, from + dir * d)
		for _, v in box(f, from, dir, d + 2, 5) do
			hit(f, v, { dmg = 8, stun = 1.05, free = 0.22, kind = "bolt", heavy = true, push = dir * 8, guard = 32 })
		end
	end)
end
S.Shiden[2] = function(f, dir)
	after(f, 0.18, function()
		local from = f.root.Position + dir * 3
		cue("crescent", from, dir, 85, 0.75)
		shoot(f, from, dir, 85, 0.75, 4.2, function(v)
			hit(f, v, { dmg = 8, stun = 0.95, free = 0.15, push = dir * 20, time = 0.12, kind = "bolt", guard = 26 })
		end)
	end)
end
S.Shiden[3] = function(f)
	f.counter = C.now() + 0.85
	cue("stance", f.model, 0.85)
end
function S.riposte(f, a)
	f.act += 1
	f.ifr = C.now() + 0.6
	C.put(f, "Busy", C.now() + 0.35)
	C.put(a, "Stun", C.now() + 0.6)
	a.act += 1
	local back = a.root.Position - a.root.CFrame.LookVector * 4
	local from = f.root.Position
	C.warp(f, CFrame.lookAt(back, Vector3.new(a.root.Position.X, back.Y, a.root.Position.Z)))
	cue("flash", f.model, from, back)
	cue("clip", f.model, "blade5", C.now(), "skill")
	f.tag = "s3"
	after(f, 0.13, function()
		local d = C.flat(a.root.Position - f.root.Position)
		hit(f, a, { dmg = 13, down = true, pierce = true, push = d * 70 + UP * 26, kind = "bolt" })
	end)
end
S.Shiden[4] = function(f)
	local c = f.root.Position
	cue("domain", c, 22, 1.45)
	for i = 1, 10 do
		after(f, 0.1 + i * 0.1, function()
			for _, v in sphere(f, c, 22) do
				hit(f, v, { tick = true, dmg = 1.7, stun = 0.5, kind = "bolt", guard = 8 })
				cue("cutmark", v.root.Position)
			end
		end)
	end
	after(f, 1.45, function()
		cue("thunder", c, 22)
		for _, v in sphere(f, c, 23) do
			hit(f, v, { dmg = 20, down = true, push = C.flat(v.root.Position - c) * 60 + UP * 50, kind = "bolt", guard = 60 })
		end
	end)
end

-- SETSU ---------------------------------------------------------------
S.Setsu[1] = function(f, dir)
	after(f, 0.17, function()
		local from = f.root.Position + dir * 2.5
		for i = -1, 1 do
			local d = CFrame.Angles(0, math.rad(i * 9), 0):VectorToWorldSpace(dir)
			cue("lance", from, d, 95, 0.6)
			shoot(f, from, d, 95, 0.6, 3, function(v)
				if hit(f, v, { dmg = 4, stun = 0.9, free = 0.1, weight = 0.5, push = dir * 10, kind = "ice", guard = 13 }) then C.chill(v, 2.5) end
			end, true)
		end
	end)
end
S.Setsu[2] = function(f, dir)
	after(f, 0.2, function()
		local p = C.ground(f.root.Position + dir * reach(f, dir, 9))
		local cf = CFrame.lookAt(p, p + dir)
		cue("icewall", cf, 4)
		for _, v in box(f, f.root.Position, dir, 13, 15) do
			hit(f, v, { dmg = 7, down = true, push = dir * 58 + UP * 26, kind = "ice", guard = 34 })
		end
		local w = Instance.new("Part") -- le vrai obstacle ; le client dessine les cristaux
		w.Size, w.CFrame, w.Anchored, w.Transparency = Vector3.new(16, 9, 2.4), cf * CFrame.new(0, 4.5, 0), true, 1
		w.Name, w.CanTouch = "IceWall", false
		w.Parent = workspace.Map
		game:GetService("Debris"):AddItem(w, 4)
	end)
end
S.Setsu[3] = function(f, dir)
	after(f, 0.27, function()
		cue("breath", f.model, dir)
		for i = 0, 2 do
			after(f, i * 0.1, function()
				for _, v in box(f, f.root.Position, dir, 17, 10) do
					if v.model:GetAttribute("Frozen") and v.frozen > C.now() then continue end
					if hit(f, v, { dmg = 7, stun = 1.4, free = 0.2, kind = "ice", guard = 38 }) then C.freeze(v, 1.4) end
				end
			end)
		end
	end)
end
S.Setsu[4] = function(f)
	local c = f.root.Position
	cue("winter", c, 25, 1.5)
	after(f, 0.55, function()
		for _, v in sphere(f, c, 25) do
			if hit(f, v, { dmg = 8, stun = 1.3, kind = "ice", guard = 45 }) then C.freeze(v, 1.05) end
		end
	end)
	after(f, 1.5, function()
		cue("shatter", c, 25)
		for _, v in sphere(f, c, 26) do
			hit(f, v, { dmg = 27, down = true, push = C.flat(v.root.Position - c) * 62 + UP * 40, kind = "ice", guard = 60 })
		end
	end)
end

-- KAGE ----------------------------------------------------------------
S.Kage[1] = function(f, dir)
	local from = f.root.Position
	cue("smoke", from)
	after(f, 0.1, function()
		local v = C.nearest(f, 38, dir, 0.5)
		if v then
			local look = v.root.CFrame.LookVector
			local spot = v.root.Position - C.flat(look) * 3.6
			if C.wall(v.root.Position, spot) then spot = v.root.Position + C.flat(look) * 3.6 end
			C.warp(f, CFrame.lookAt(spot, Vector3.new(v.root.Position.X, spot.Y, v.root.Position.Z)))
		else
			C.warp(f, CFrame.lookAt(from + dir * reach(f, dir, 18), from + dir * 40))
		end
		cue("smoke", f.root.Position)
		after(f, 0.12, function()
			local d = v and C.flat(v.root.Position - f.root.Position) or dir
			for _, x in box(f, f.root.Position, d, 7, 5) do
				hit(f, x, { dmg = 8, stun = 0.95, free = 0.18, kind = "shadow", heavy = true, push = d * 8, guard = 28 })
			end
		end)
	end)
end
S.Kage[2] = function(f, dir)
	for i = 1, 5 do
		after(f, 0.08 + i * 0.15, function()
			push(f, dir * 16, 0.1)
			cue("claw", f.model, dir, i)
			for _, v in box(f, f.root.Position, dir, 8, 7.5) do
				if hit(f, v, i < 5 and { dmg = 2.2, stun = 0.5, weight = 0.6, push = dir * 15, kind = "shadow", guard = 8 }
					or { dmg = 4, stun = 0.95, free = 0.12, heavy = true, push = C.gather(f, v, dir), kind = "shadow", guard = 12 }) then
					f.hum.Health = math.min(f.hum.MaxHealth, f.hum.Health + 1.5)
				end
			end
		end)
	end
end
S.Kage[3] = function(f)
	cue("smoke", f.root.Position)
	f.veil = C.now() + 2.8
	f.hidden = true
	f.veilHit = C.now() + 4
	f.ifr = math.max(f.ifr, C.now() + 0.3)
	f.model:SetAttribute("Veil", f.veil)
end
S.Kage[4] = function(f, dir)
	local c = f.root.Position + dir * reach(f, dir, 14) + UP * 5
	cue("eclipse", c, 24, 0.35, 1.3)
	for i = 0, 9 do
		after(f, 0.35 + i * 0.1, function()
			for _, v in sphere(f, c, 24) do
				local d = c - v.root.Position
				if hit(f, v, { tick = true, dmg = 0.9, stun = 0.35, kind = "shadow", guard = 5 }) and d.Magnitude > 3 then push(v, d.Unit * 42, 0.12, true) end
			end
		end)
	end
	after(f, 1.4, function()
		cue("implode", c, 20)
		for _, v in sphere(f, c, 18) do
			hit(f, v, { dmg = 25, down = true, push = C.flat(v.root.Position - c) * 74 + UP * 44, kind = "shadow", guard = 70 })
		end
	end)
end

return S
