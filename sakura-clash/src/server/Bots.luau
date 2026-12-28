-- Robots : ils complètent l'arène. Avec un débutant, ils frappent moins fort, moins vite et un seul à la fois.
local Combat = require(script.Parent.Combat)
local Config = require(game:GetService("ReplicatedStorage").Shared.Config)
local Bots = {}
Bots.list = {}
local rng = Random.new()
local RANGE = {
	Homura = { { 8, 26 }, { 0, 7 }, { 0, 10 }, { 6, 24 } },
	Shiden = { { 8, 28 }, { 10, 50 }, { 0, 7 }, { 0, 18 } },
	Setsu = { { 10, 45 }, { 0, 11 }, { 0, 14 }, { 0, 20 } },
	Kage = { { 8, 34 }, { 0, 7 }, { 14, 60 }, { 4, 22 } },
}

local function pick(f, t)
	local best, score
	for _, v in Combat.all do
		if v ~= f and v.zone == "arena" and Combat.alive(v) and not v.hidden and t > v.born + 2 then
			local d = (v.root.Position - f.root.Position).Magnitude
			local on = 0
			for _, b in Bots.list do if b ~= f and b.target == v then on += 1 end end
			if v.player and on >= (v.level == 0 and 1 or 2) then d += 400 end
			if on >= 2 then d += 60 end
			if v == f.target then d -= 12 end
			if v == f.grudge then d -= 25 end
			if v.model:GetAttribute("Crown") then d -= 18 end
			if not score or d < score then best, score = v, d end
		end
	end
	return best
end

function Bots.think(f)
	local t = Combat.now()
	if not Combat.alive(f) then return end
	if not Combat.live then f.hum:Move(Vector3.zero) return end
	if t > (f.repick or 0) or not f.target or not Combat.alive(f.target) then
		f.target, f.repick = pick(f, t), t + 1.2
	end
	local v = f.target
	local lvl = v and v.player and v.level or f.level or 1 -- s'adapte à l'adversaire
	if t < f.stun then
		if lvl >= 1 and rng:NextNumber() < 0.012 * lvl then Combat.burst(f) end
		return
	end
	if not v then f.hum:MoveTo(Vector3.new(0, 3, 0)) return end
	local to = v.root.Position - f.root.Position
	local d, dir = to.Magnitude, Combat.flat(to)
	if f.blocking then
		if t > f.blockTill then Combat.block(f, false) else f.root.CFrame = CFrame.lookAt(f.root.Position, f.root.Position + dir) end
		return
	end
	-- une zone va frapper : la plupart du temps, il en sort
	if not f.model:GetAttribute("Crown") then
		for _, z in Combat.zones or {} do
			local out = f.root.Position - z.pos
			out = Vector3.new(out.X, 0, out.Z)
			if out.Magnitude < z.r + 1.5 and z.at - t < 1.15 then
				if z.brave[f] == nil then z.brave[f] = rng:NextNumber() < 0.4 end
				if not z.brave[f] then f.hum:MoveTo(z.pos + Combat.flat(out) * (z.r + 5)) return end
			end
		end
	end
	-- déplacement
	local side = Vector3.new(-dir.Z, 0, dir.X) * (f.side or 1)
	if rng:NextNumber() < 0.02 then f.side = -(f.side or 1) end
	if d > 5.5 then f.hum:MoveTo(v.root.Position - dir * 3.5 + side * math.min(d * 0.25, 7))
	elseif t < (f.rest or 0) then f.hum:MoveTo(f.root.Position + side * 6 - dir * 4)
	else f.hum:Move(Vector3.zero) end
	if d > 8 and f.at and (f.at - f.root.Position).Magnitude < 0.25 and Combat.can(f) then f.hum.Jump = true end
	f.at = f.root.Position
	if not Combat.can(f) then return end
	local roll = rng:NextNumber()
	if f.energy >= 100 and roll < 0.04 + lvl * 0.04 then Combat.awaken(f) return end
	if d < 9 and v.busy > t and roll < 0.015 + 0.05 * lvl then
		Combat.block(f, true)
		f.blockTill = t + rng:NextNumber(0.3, 0.8)
		return
	end
	if rng:NextNumber() < 0.012 + 0.03 * lvl then
		local s = rng:NextInteger(1, 4)
		if s == 4 and t >= f.awake then s = rng:NextInteger(1, 3) end
		local r = (RANGE[f.id] or {})[s]
		if r and d >= r[1] and d <= r[2] and t >= (f.cds[s] or 0) then Combat.skill(f, s, dir) return end
	end
	if d > 14 and d < 34 and roll > 0.985 - 0.01 * lvl then Combat.dash(f, dir) return end
	if d < 7 and math.abs(to.Y) < 6 and t > (f.rest or 0) then
		if t > (f.nextM1 or 0) then
			Combat.m1(f, dir, f.idx >= 2 and rng:NextNumber() < (lvl == 0 and 0.08 or 0.3))
			f.nextM1 = t + (lvl == 0 and 0.42 or 0.31)
			if f.idx == 0 or rng:NextNumber() < 0.06 then f.rest = t + (lvl == 0 and rng:NextNumber(1.3, 2.2) or rng:NextNumber(0.3, 1.1) / lvl) end
		end
	end
end

task.spawn(function()
	while true do
		task.wait(0.1)
		for _, f in table.clone(Bots.list) do
			local ok, e = pcall(Bots.think, f)
			if not ok then warn("Robot : " .. tostring(e)) end
		end
	end
end)
return Bots
