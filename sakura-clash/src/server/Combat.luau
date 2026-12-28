-- Cœur du combat, côté serveur : c'est lui qui décide de chaque coup. Le client ne fait que demander.
local RunService = game:GetService("RunService")
local Players = game:GetService("Players")
local Shared = game:GetService("ReplicatedStorage").Shared
local Config = require(Shared.Config)
local Net = game:GetService("ReplicatedStorage"):WaitForChild("Net")

local Combat = {}
Combat.live = true -- faux pendant l'écran de fin de manche
Combat.onKill = function(_killer, _victim, _helpers) end
Combat.onHit = function(_att, _vic, _kind) end
Combat.onAct = function(_f, _name) end
local all = {}
Combat.all = all
local Skills

local function now() return workspace:GetServerTimeNow() end
Combat.now = now
function Combat.cue(kind: string, ...) Net.Cue:FireAllClients(kind, ...) end

local rayMap = RaycastParams.new()
rayMap.FilterType = Enum.RaycastFilterType.Include
function Combat.setMap(list) rayMap.FilterDescendantsInstances = list end
function Combat.wall(from: Vector3, to: Vector3) return workspace:Raycast(from, to - from, rayMap) end
function Combat.ground(p: Vector3): Vector3
	local r = workspace:Raycast(p + Vector3.new(0, 6, 0), Vector3.new(0, -60, 0), rayMap)
	return r and r.Position or p - Vector3.new(0, 3, 0)
end

function Combat.add(model: Model, player: Player?, opts)
	local f = {
		model = model, hum = model.Humanoid, root = model.HumanoidRootPart, player = player, id = model:GetAttribute("Fighter"),
		guard = Config.Block.max, energy = 0, stun = 0, busy = 0, cds = {}, idx = 0, lastM1 = 0, act = 0, ifr = now() + 2,
		slow = 0, awake = 0, down = 0, burst = 0, hits = 0, blockAt = 0, blockEnd = 0, lastHurt = 0, dash = 0, allow = now() + 2,
		by = {}, trail = {}, kos = 0, pts = 0, born = now(), power = 1, counter = 0, veil = 0, chain = 0,
	}
	for k, v in opts or {} do f[k] = v end
	local a = Instance.new("Attachment")
	a.Name, a.Parent = "Push", f.root
	f.att = a
	all[model] = f
	model:SetAttribute("Guard", f.guard)
	model:SetAttribute("Energy", 0)
	model.Destroying:Once(function() all[model] = nil end)
	return f
end
function Combat.remove(f) all[f.model] = nil end
function Combat.alive(f) return all[f.model] == f and not f.dead and f.hum.Health > 0 end

-- Pousse un combattant. up = true : la vitesse verticale compte aussi (envol, écrasement).
function Combat.push(f, vel: Vector3, time: number, up: boolean?)
	if f.fixed then return end
	if f.lv then f.lv:Destroy() end
	local lv = Instance.new("LinearVelocity")
	lv.Attachment0, lv.RelativeTo, lv.VectorVelocity = f.att, Enum.ActuatorRelativeTo.World, vel
	lv.ForceLimitMode = Enum.ForceLimitMode.PerAxis
	lv.MaxAxesForce = Vector3.new(1e6, up and 1e6 or 0, 1e6)
	lv.Parent = f.root
	f.lv = lv
	f.allow = math.max(f.allow, now() + time + 0.9)
	task.delay(time, function() lv:Destroy() end)
end
function Combat.stopPush(f) if f.lv then f.lv:Destroy() f.lv = nil end end

function Combat.warp(f, cf: CFrame)
	f.allow = now() + 1
	Combat.stopPush(f)
	f.root.CFrame = cf
	f.root.AssemblyLinearVelocity = Vector3.zero
	if f.player then Net.Cue:FireClient(f.player, "warp", cf) end
end

local function put(f, key, value) f[string.lower(key)] = value f.model:SetAttribute(key, value) end
Combat.put = put

function Combat.can(f)
	local t = now()
	return Combat.alive(f) and Combat.live and t >= f.stun and t >= f.busy - 0.08 and t >= f.down
end

function Combat.unblock(f)
	if f.blocking then
		f.blocking = false
		f.blockEnd = now()
		f.model:SetAttribute("Blocking", nil)
	end
end

function Combat.energy(f, n)
	if now() < f.awake then return end
	local e = math.clamp(f.energy + n, 0, 100)
	if e ~= f.energy then f.energy = e f.model:SetAttribute("Energy", e) end
end

-- Étape différée d'une technique : annulée si le combattant est touché entre-temps.
function Combat.after(f, t, fn)
	local act = f.act
	task.delay(t, function() if f.act == act and Combat.alive(f) then fn() end end)
end

local function posAt(vic, back)
	local t = now() - back
	local tr = vic.trail
	for i = #tr, 1, -1 do if tr[i][1] <= t then return tr[i][2] end end
	return vic.root.Position
end
function Combat.lag(f)
	return f.player and math.clamp(f.player:GetNetworkPing() + 0.05, 0, 0.15) or 0
end

local function hostile(a, b)
	if a == b or not Combat.alive(b) then return false end
	if a.zone ~= b.zone then return false end
	return a.zone == "arena" or a.dummy or b.dummy -- au dojo on ne frappe que les mannequins
end
Combat.hostile = hostile

-- Renvoie les ennemis dans une boîte devant (origin, dir) ou dans une sphère.
function Combat.box(f, origin: Vector3, dir: Vector3, len: number, width: number, height: number?)
	local out, back = {}, Combat.lag(f)
	local cf = CFrame.lookAt(origin, origin + dir)
	for _, v in all do
		if hostile(f, v) then
			for _, p in { v.root.Position, posAt(v, back) } do
				local r = cf:PointToObjectSpace(p)
				if -r.Z > -2 and -r.Z < len + 1 and math.abs(r.X) < width / 2 + 1 and math.abs(r.Y) < (height or 6) and not Combat.wall(origin, p) then
					table.insert(out, v)
					break
				end
			end
		end
	end
	return out
end
function Combat.sphere(f, center: Vector3, radius: number)
	local out = {}
	for _, v in all do
		if hostile(f, v) and (v.root.Position - center).Magnitude < radius + 1 then table.insert(out, v) end
	end
	return out
end
function Combat.nearest(f, range: number, dir: Vector3?, cone: number?)
	local best, bd = nil, range
	for _, v in all do
		if hostile(f, v) and not v.hidden then
			local d = v.root.Position - f.root.Position
			if d.Magnitude < bd and (not dir or d.Unit:Dot(dir) > (cone or 0.2)) then best, bd = v, d.Magnitude end
		end
	end
	return best, bd
end

local function interrupt(v)
	v.act += 1
	v.counter = 0
	Combat.stopPush(v)
	if v.veil > now() then Combat.reveal(v) end
end
function Combat.reveal(f)
	f.veil, f.hidden = 0, false
	f.model:SetAttribute("Veil", nil)
end

function Combat.knock(v, vel: Vector3, time: number) -- projeté puis au sol, protégé en se relevant
	local t = now()
	put(v, "Down", t + 1.15)
	put(v, "Frozen", 0)
	put(v, "Stun", t + 1.15)
	v.ifr = t + 1.6
	v.hits = 0
	Combat.push(v, vel, time, true)
end

--[[ spec : dmg, stun, push (vitesse), time, down, up, guard, pierce (ignore la garde), kind, clip ]]
function Combat.hit(a, v, s)
	local t = now()
	if not Combat.live or not hostile(a, v) or t < v.ifr then return false end
	local from = v.root.Position - a.root.Position
	from = Vector3.new(from.X, 0, from.Z)
	from = from.Magnitude > 0.1 and from.Unit or Vector3.zAxis
	if v.counter > t and not s.pierce then
		v.counter = 0
		Skills.riposte(v, a)
		return false
	end
	if v.blocking and not s.pierce and v.root.CFrame.LookVector:Dot(from) < 0.25 then
		if t - v.blockAt < Config.Block.parry and v.parryOk then
			interrupt(a)
			put(a, "Stun", t + Config.Block.parryStun)
			Combat.energy(v, 12)
			Combat.cue("parry", v.model, a.model)
			Combat.onHit(v, a, "parry")
			return false
		end
		v.guard -= s.guard or s.dmg * 2.4
		v.lastBlock = t
		if v.guard <= 0 then
			v.guard = Config.Block.max
			Combat.unblock(v)
			interrupt(v)
			put(v, "Stun", t + Config.Block.breakStun)
			Combat.cue("guardbreak", v.model)
		else
			Combat.cue("block", v.model, a.model)
			Combat.push(v, from * 9, 0.08)
			Combat.onHit(a, v, "block")
		end
		v.model:SetAttribute("Guard", v.guard)
		return false
	end
	-- Dégâts : réduits quand l'enchaînement s'allonge
	if t > v.stun + 0.25 then v.hits = 0 end
	if not s.tick then v.hits += 1 end
	local dmg = s.dmg * math.max(0.4, 1 - 0.07 * math.max(0, v.hits - 4)) * a.power
	if v.player and a.bot then dmg *= v.mercy or 1 end
	if t < a.awake then dmg *= Config.Awake.damage end
	if a.veilHit and t < a.veilHit then dmg += 6 a.veilHit = nil Combat.reveal(a) end
	interrupt(v)
	Combat.unblock(v)
	v.lastHurt = t
	if v.dummy then v.shown = (v.shown or 0) + dmg end
	v.by[a] = t
	Combat.energy(a, dmg * Config.Energy.deal)
	Combat.energy(v, dmg * Config.Energy.take)
	local left = v.hum.Health - dmg
	local lethal = left <= 0
	if v.immortal and lethal then left, lethal = v.hum.MaxHealth, false end
	Combat.cue("hit", not s.env and a.model or false, v.model, s.kind or "punch", math.round(dmg * 10) / 10, s.heavy or s.down or false, lethal)
	Combat.onHit(a, v, s.kind)
	if lethal then
		v.dead = true
		v.hum.Health = 0
		Combat.push(v, (s.push or from * 40) * 0.8 + Vector3.new(0, 18, 0), 0.16, true)
		local helpers = {}
		for h, at in v.by do if h ~= a and t - at < 12 then table.insert(helpers, h) end end
		Combat.onKill(a, v, helpers)
		return true
	end
	v.hum.Health = left
	if s.down or not s.tick and v.hits >= Config.ComboLimit then
		Combat.knock(v, s.push or from * 45 + Vector3.new(0, 22, 0), s.time or 0.18)
	else
		put(v, "Stun", math.max(v.stun, t + (s.stun or 0.5)))
		if s.push then Combat.push(v, s.push, s.time or 0.1, s.up) end
	end
	return true
end

local function flat(d: Vector3): Vector3
	local v = Vector3.new(d.X, 0, d.Z)
	return v.Magnitude > 0.01 and v.Unit or Vector3.zAxis
end
Combat.flat = flat

local function face(f, dir)
	if not f.player then f.root.CFrame = CFrame.lookAt(f.root.Position, f.root.Position + dir) end
end

function Combat.m1(f, dir: Vector3, up: boolean)
	local t = now()
	if not Combat.can(f) or f.blocking then return end
	dir = flat(dir)
	if t - f.lastM1 > Config.M1.reset then f.idx = 0 end
	f.idx = f.idx % 4 + 1
	f.lastM1 = t
	f.act += 1
	local i = f.idx
	local air = f.airUntil and t < f.airUntil
	local last = i == 4 or air
	put(f, "Busy", t + (last and Config.M1.endlag or Config.M1.interval))
	face(f, dir)
	local set = Config.Roster[f.id] and Config.Roster[f.id].set or "fist"
	local clip = air and "slamdown" or (i == 4 and up) and "upper" or set .. i
	if last then f.idx = 0 end
	Combat.cue("clip", f.model, clip, t, "swing")
	if not f.player and not air then Combat.push(f, dir * 14, 0.12) end
	Combat.onAct(f, "m1")
	-- le client a déjà lancé le geste : on rattrape une partie de son trajet
	Combat.after(f, math.max(0.03, Config.M1.startup - Combat.lag(f) * 0.6), function()
		local kind = set == "blade" and "cut" or "punch"
		for _, v in Combat.box(f, f.root.Position, dir, Config.M1.reach, Config.M1.width, air and 9 or 6) do
			local s = { dmg = Config.M1.damage[i], stun = Config.M1.stun, kind = kind, guard = Config.Block.m1, push = dir * 15, time = 0.1 }
			if air then
				s.dmg, s.down, s.push, s.time, s.kind = 6, true, dir * 20 + Vector3.new(0, -110, 0), 0.2, "slam"
				f.airUntil = nil
				f.model:SetAttribute("Air", nil)
			elseif i == 4 and up then
				s.stun, s.push, s.time, s.up, s.heavy = 1.0, dir * 6 + Vector3.new(0, 52, 0), 0.16, true, true
			elseif i == 4 then
				s.down, s.push = true, dir * 62 + Vector3.new(0, 24, 0)
			end
			if Combat.hit(f, v, s) and i == 4 and up and not air then
				Combat.push(f, dir * 6 + Vector3.new(0, 52, 0), 0.16, true) -- l'attaquant suit en l'air
				f.airUntil = now() + 0.95
				f.model:SetAttribute("Air", f.airUntil)
				put(f, "Busy", now() + 0.18)
			end
		end
	end)
end

function Combat.block(f, on: boolean)
	local t = now()
	if not on then Combat.unblock(f) return end
	if f.blocking or not Combat.can(f) then return end
	f.parryOk = t - f.blockEnd > 0.45 -- pas de parade en martelant la touche
	f.blocking, f.blockAt = true, t
	f.act += 1
	f.model:SetAttribute("Blocking", true)
	Combat.onAct(f, "block")
end

function Combat.dash(f, dir: Vector3)
	local t = now()
	if t < f.stun and t >= f.down and Combat.alive(f) and Combat.live then return Combat.burst(f) end
	if not Combat.can(f) or t < f.dash - 0.1 then return end
	Combat.unblock(f)
	dir = flat(dir)
	f.dash = t + Config.Dash.cooldown
	f.ifr = math.max(f.ifr, t + Config.Dash.iframes)
	f.allow = math.max(f.allow, t + 0.8)
	f.act += 1
	put(f, "DashAt", f.dash)
	local fwd = f.root.CFrame.LookVector:Dot(dir) > -0.3
	if not f.player then Combat.push(f, dir * Config.dashSpeed(f.zone), Config.Dash.time) end
	Combat.cue("clip", f.model, fwd and "dashF" or "dashB", t, "dash")
	Combat.onAct(f, "dash")
end

function Combat.burst(f)
	local t = now()
	if t < f.burst then return end
	put(f, "Burst", t + Config.Burst.cooldown)
	put(f, "Stun", 0)
	put(f, "Busy", t + 0.35)
	f.ifr = t + 0.7
	f.hits = 0
	Combat.stopPush(f)
	Combat.cue("burst", f.model)
	for _, v in Combat.sphere(f, f.root.Position, Config.Burst.radius) do
		v.act += 1
		put(v, "Stun", t + 0.6)
		Combat.push(v, flat(v.root.Position - f.root.Position) * 55 + Vector3.new(0, 14, 0), 0.16, true)
	end
	Combat.onAct(f, "burst")
end

function Combat.awaken(f)
	local t = now()
	if not Combat.can(f) or f.energy < 100 or t < f.awake then return end
	put(f, "Busy", t + 0.8)
	put(f, "Awake", t + Config.Awake.time)
	f.energy = 0
	f.model:SetAttribute("Energy", 0)
	f.ifr = t + 1
	f.act += 1
	f.cds = {}
	for i = 1, 4 do f.model:SetAttribute("CD" .. i, nil) end
	f.hum.Health = math.min(f.hum.MaxHealth, f.hum.Health + 15)
	Combat.cue("awaken", f.model)
	for _, v in Combat.sphere(f, f.root.Position, 11) do Combat.push(v, flat(v.root.Position - f.root.Position) * 45, 0.15) end
	Combat.onAct(f, "awaken")
end

function Combat.skill(f, slot: number, dir: Vector3)
	local t = now()
	local info = Config.Roster[f.id]
	local s = info and info.skills[slot]
	if not s or not Combat.can(f) or t < (f.cds[slot] or 0) - 0.1 then return end
	if s.ult and t >= f.awake then return end
	Combat.unblock(f)
	dir = flat(dir)
	f.act += 1
	f.idx = 0
	local cd = s.cd * (t < f.awake and Config.Awake.cooldown or 1)
	f.cds[slot] = t + cd
	f.model:SetAttribute("CD" .. slot, t + cd)
	put(f, "Busy", t + s.busy)
	if s.ult then f.ifr = math.max(f.ifr, t + 1) end
	face(f, dir)
	Combat.cue("clip", f.model, s.clip, t, "skill")
	Combat.onAct(f, "skill" .. slot)
	Skills[f.id][slot](f, dir)
	if s.ult then task.delay(s.busy, function() if Combat.alive(f) then put(f, "Awake", 0) end end) end -- l'ultime consomme l'Éveil
end

function Combat.freeze(v, time)
	put(v, "Frozen", now() + time)
	put(v, "Stun", math.max(v.stun, now() + time))
	Combat.cue("freeze", v.model, time)
end
function Combat.chill(v, time) put(v, "Slow", math.max(v.slow, now() + time)) end

-- Vitesse de marche, partagée avec le client (même formule).
function Combat.speed(f, t)
	if t < f.stun or t < f.down or not Combat.live then return 0 end
	if t < f.busy then return 5 end
	if f.blocking then return 8 end
	local s = t < f.awake and Config.AwakeSpeed or Config.WalkSpeed
	if t < f.veil then s += 7 end
	return t < f.slow and s * 0.55 or s
end

local tick = 0
RunService.Heartbeat:Connect(function(dt)
	local t = now()
	tick += dt
	local slowTick = tick > 0.2
	for _, f in all do
		if f.dead or not f.root.Parent then continue end
		local tr = f.trail
		table.insert(tr, { t, f.root.Position })
		if #tr > 16 then table.remove(tr, 1) end
		local s = f.fixed and 0 or Combat.speed(f, t) * (f.pace or 1)
		if f.hum.WalkSpeed ~= s then
			f.hum.WalkSpeed = s
			f.hum.JumpPower = s >= 11 and 54 or 0
			if not f.player then f.hum.AutoRotate = s >= 11 end
		end
		if f.veil > 0 and t > f.veil then Combat.reveal(f) end
		if not slowTick then continue end
		if not f.blocking and f.guard < Config.Block.max and t - (f.lastBlock or 0) > Config.Block.regenDelay then
			f.guard = math.min(Config.Block.max, f.guard + Config.Block.regen * tick)
			f.model:SetAttribute("Guard", f.guard)
		end
		if t - f.lastHurt > 6 and f.hum.Health < f.hum.MaxHealth then
			f.hum.Health = math.min(f.hum.MaxHealth, f.hum.Health + (f.dummy and 60 or 3) * tick)
		end
		-- Anti-triche simple : trop vite, trop loin, sans raison → retour à la dernière place sûre
		if f.player then
			local p = f.root.Position
			if f.safe and t > f.allow then
				local d = p - f.safe
				if Vector3.new(d.X, 0, d.Z).Magnitude / tick > 70 then
					f.strikes = (f.strikes or 0) + 1
					if f.strikes >= 2 then f.strikes = 0 Combat.warp(f, CFrame.new(f.safe)) continue end
				else f.strikes = 0 f.safe = p end
			else f.safe = p end
		end
	end
	if slowTick then tick = 0 end
end)

function Combat.start(skills) Skills = skills end
return Combat
