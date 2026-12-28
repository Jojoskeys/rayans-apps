-- Anime tous les combattants par le code : base (garde, course, saut) + action par-dessus.
local RunService = game:GetService("RunService")
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Clips = require(script.Parent.Clips)
local Config = require(Shared.Config)

local A = {}
local rigs = {}
local JOINTS = { Root = { "LowerTorso", "Root" }, Waist = { "UpperTorso", "Waist" }, Neck = { "Head", "Neck" },
	RS = { "RightUpperArm", "RightShoulder" }, RE = { "RightLowerArm", "RightElbow" }, RW = { "RightHand", "RightWrist" },
	LS = { "LeftUpperArm", "LeftShoulder" }, LE = { "LeftLowerArm", "LeftElbow" }, LW = { "LeftHand", "LeftWrist" },
	RH = { "RightUpperLeg", "RightHip" }, RK = { "RightLowerLeg", "RightKnee" }, RA = { "RightFoot", "RightAnkle" },
	LH = { "LeftUpperLeg", "LeftHip" }, LK = { "LeftLowerLeg", "LeftKnee" }, LA = { "LeftFoot", "LeftAnkle" } }
local ID = CFrame.new()

local function cf(v)
	if not v then return ID end
	local r = CFrame.Angles(math.rad(v[1]), math.rad(v[2] or 0), math.rad(v[3] or 0))
	if v[5] then return CFrame.new(v[4], v[5], v[6]) * r end
	return r
end
local function bake(p) local o = {} for k, v in p do o[k] = cf(v) end return o end

local baked = {}
for name, c in Clips do
	if c.keys then
		local k = {}
		for i, key in c.keys do k[i] = { key[1], bake(key[2]) } end
		baked[name] = { len = c.len, keys = k, snap = c.snap }
	end
end
local idle = { fist = bake(Clips.idle.fist), blade = bake(Clips.idle.blade) }
local block, air, frozen = bake(Clips.block), bake(Clips.air), bake(Clips.frozen)

function A.add(m: Model)
	if rigs[m] then return end
	local r = { j = {}, phase = math.random() * 6, cur = {}, base = "idle", pause = 0 }
	for k, d in JOINTS do
		local part = m:WaitForChild(d[1], 10)
		local j = part and part:WaitForChild(d[2], 10)
		if not j then return end
		r.j[k], r.cur[k] = j, ID
	end
	r.root = m:WaitForChild("HumanoidRootPart")
	r.set = (Config.Roster[m:GetAttribute("Fighter")] or { set = "fist" }).set
	r.last = r.root.Position
	rigs[m] = r
	m.Destroying:Once(function() rigs[m] = nil end)
end

function A.play(m: Model, name: string, at: number?, speed: number?)
	local r, c = rigs[m], baked[name]
	if not r or not c then return end
	-- on part de la pose affichée, pour ne jamais « sauter »
	r.from = table.clone(r.cur)
	r.clip, r.t, r.speed = c, math.clamp(at or 0, 0, 0.12), speed or 1
	r.name = name
end
function A.follow(m: Model, fn) local r = rigs[m] if r then r.follow = fn end end -- le corps dessiné suit les mêmes poses
function A.stop(m: Model) local r = rigs[m] if r then r.clip = nil end end
function A.pause(m: Model, t: number) local r = rigs[m] if r then r.pause = t end end
function A.playing(m: Model) local r = rigs[m] return r and r.clip and r.name end

local function sample(c, t, from)
	local keys = c.keys
	local n = #keys
	if t >= keys[n][1] then return keys[n][2], keys[n][2], 0 end
	for i = 1, n do
		if t < keys[i][1] then
			local t0 = i == 1 and 0 or keys[i - 1][1]
			local a = (t - t0) / (keys[i][1] - t0)
			return i == 1 and from or keys[i - 1][2], keys[i][2], 1 - (1 - a) ^ 3
		end
	end
	return keys[n][2], keys[n][2], 0
end

local function run(r, speed, side, fwd, out)
	local s, c = math.sin(r.phase), math.cos(r.phase)
	local k = math.clamp(speed / 20, 0.35, 1.2)
	local back = fwd < -0.3
	local turn = back and -side or side
	local yaw = math.clamp(turn, -1, 1) * -48
	local dir = back and -1 or 1
	local blade = r.set == "blade"
	out.Root = CFrame.new(0, -0.3 + math.abs(c) * 0.28 * k, 0) * CFrame.Angles(math.rad(back and 6 or -15 * k), math.rad(yaw + s * 6), 0)
	out.Waist = CFrame.Angles(math.rad(back and -4 or -10 * k), math.rad(-yaw * 0.6 - s * 12), 0)
	out.Neck = CFrame.Angles(math.rad(back and 0 or 18 * k), math.rad(-yaw * 0.4 + s * 6), 0)
	out.RH = CFrame.Angles(math.rad(s * 56 * k * dir + 8), 0, 0)
	out.LH = CFrame.Angles(math.rad(-s * 56 * k * dir + 8), 0, 0)
	out.RK = CFrame.Angles(math.rad(-(18 + math.max(0, -c * dir) * 86) * k), 0, 0)
	out.LK = CFrame.Angles(math.rad(-(18 + math.max(0, c * dir) * 86) * k), 0, 0)
	out.RA = CFrame.Angles(math.rad(-10), 0, 0)
	out.LA = out.RA
	if blade then -- bras en arrière, lame traînante
		out.RS = CFrame.Angles(math.rad(-52 + s * 5), 0, math.rad(22))
		out.LS = CFrame.Angles(math.rad(-52 - s * 5), 0, math.rad(-22))
		out.RE, out.LE = CFrame.Angles(math.rad(8), 0, 0), CFrame.Angles(math.rad(8), 0, 0)
		out.RW, out.LW = CFrame.Angles(math.rad(-20), 0, 0), CFrame.Angles(math.rad(-20), 0, 0)
	else
		out.RS = CFrame.Angles(math.rad(-s * 54 * k + 6), 0, math.rad(10))
		out.LS = CFrame.Angles(math.rad(s * 54 * k + 6), 0, math.rad(-10))
		out.RE, out.LE = CFrame.Angles(math.rad(88), 0, 0), CFrame.Angles(math.rad(88), 0, 0)
		out.RW, out.LW = ID, ID
	end
	return out
end

local scratch = {}
RunService.PreSimulation:Connect(function(dt)
	dt = math.min(dt, 0.1)
	local now = workspace:GetServerTimeNow()
	for m, r in rigs do
		if not r.root.Parent then rigs[m] = nil continue end
		if r.pause > 0 then r.pause -= dt -- arrêt sur impact
		else
			local v = r.root.AssemblyLinearVelocity
			local lv = r.root.CFrame:VectorToObjectSpace(v)
			local flat = Vector2.new(lv.X, lv.Z).Magnitude
			r.phase += dt * (6 + flat * 0.42)
			local pose, quick = nil, 14
			if (m:GetAttribute("Frozen") or 0) > now then pose = frozen r.clip = nil quick = 40
			elseif m:GetAttribute("Blocking") then pose = block quick = 30
			elseif math.abs(v.Y) > 9 then pose = air
			elseif flat > 2.5 then pose = run(r, flat, lv.X / flat, -lv.Z / flat, table.clear(scratch) or scratch) quick = 22
			else
				pose = idle[r.set]
			end
			local breath = pose == idle[r.set] and math.sin(now * 2.6 + r.phase * 0) or 0
			local ca, cb, ct, w
			if r.clip then
				r.t += dt * r.speed
				if r.t >= r.clip.len then r.clip = nil
				else
					ca, cb, ct = sample(r.clip, r.t, r.from)
					w = math.min(1, (r.clip.len - r.t) / 0.14)
				end
			end
			local a = 1 - math.exp(-quick * dt)
			for k, j in r.j do
				local target = pose[k] or ID
				if breath ~= 0 then
					if k == "Waist" then target *= CFrame.Angles(breath * 0.035, 0, 0)
					elseif k == "Root" then target = CFrame.new(0, breath * 0.05, 0) * target
					elseif k == "RS" or k == "LS" then target *= CFrame.Angles(-breath * 0.05, 0, 0) end
				end
				if ca then
					local q = (ca[k] or cb[k] and r.from[k] or target):Lerp(cb[k] or target, ct)
					r.cur[k] = if w < 1 then q:Lerp(target, 1 - w) else q
				else
					r.cur[k] = r.cur[k]:Lerp(target, a)
				end
				j.Transform = r.cur[k]
			end
			if r.follow then r.follow(r.cur, dt) end
		end
	end
end)

return A
