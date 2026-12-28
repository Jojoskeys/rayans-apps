-- Chef d'orchestre : joueurs, manches, robots, dojo, récompenses.
local Players = game:GetService("Players")
local RS = game:GetService("ReplicatedStorage")
local PhysicsService = game:GetService("PhysicsService")

local Net = Instance.new("Folder")
Net.Name = "Net"
for _, n in { "Cue", "Ask" } do
	local r = Instance.new("RemoteEvent")
	r.Name, r.Parent = n, Net
end
Net.Parent = RS
for _, g in { "Limb", "Body" } do PhysicsService:RegisterCollisionGroup(g) end
PhysicsService:CollisionGroupSetCollidable("Limb", "Default", false)
PhysicsService:CollisionGroupSetCollidable("Limb", "Limb", false)
PhysicsService:CollisionGroupSetCollidable("Limb", "Body", false)
PhysicsService:CollisionGroupSetCollidable("Body", "Body", false)

local Config = require(RS.Shared.Config)
local Rig = require(RS.Shared.Rig)
local Data = require(script.Parent.Data)
local Combat = require(script.Parent.Combat)
local Map = require(script.Parent.Map)
local Bots = require(script.Parent.Bots)
local Seasons = require(script.Parent.Seasons)
Combat.start(require(script.Parent.Skills))

local function folder(name) local f = workspace:FindFirstChild(name) or Instance.new("Folder") f.Name = name f.Parent = workspace return f end
local fighters, stage = folder("Fighters"), folder("Vitrine")
if not workspace:FindFirstChild("Map") then Map.build() end
Combat.setMap({ workspace.Map, workspace.Terrain })
local rng = Random.new()
local now = Combat.now
local sessions = {} -- joueur → { f, id, zone }

---------------------------------------------------------------- apparitions
local function spawnPoint()
	local best, bd = nil, -1
	for i = 1, 12 do
		local a = i / 12 * math.pi * 2
		local p = Vector3.new(math.cos(a) * 46, 3.4, math.sin(a) * 46)
		local d = 1e9
		for _, f in Combat.all do if f.zone == "arena" and not f.dead then d = math.min(d, (f.root.Position - p).Magnitude) end end
		d += rng:NextNumber(0, 14)
		if d > bd then best, bd = p, d end
	end
	return CFrame.lookAt(best, Vector3.new(0, 3.4, 0))
end

local function levelOf(p) local d = Data.get(p) local k = d and d.kos or 0 return if k < 6 then 0 elseif k < 40 then 1 else 2 end

local function clear(p)
	local s = sessions[p]
	if s and s.f then if Seasons.king() == s.f then Seasons.drop() end Combat.remove(s.f) s.f.model:Destroy() s.f = nil end
	p.Character = nil
end

local function spawnPlayer(p, id, zone)
	local s = sessions[p]
	local d = Data.get(p)
	if not s or not d then return end
	clear(p)
	s.id, s.zone = id, zone
	local m = Rig.make(id)
	m.Name = p.Name
	m:PivotTo(zone == "dojo" and CFrame.new(Map.Dojo + Vector3.new(0, 3.4, 18)) or spawnPoint())
	m:SetAttribute("Label", p.DisplayName)
	m:SetAttribute("Zone", zone)
	m:SetAttribute("Pts", s.pts)
	local lvl = levelOf(p)
	s.f = Combat.add(m, p, { zone = zone, level = lvl, mercy = ({ [0] = 0.45, 0.75, 1 })[lvl], kos = s.kos, pts = s.pts })
	m.Parent = fighters
	p.Character = m
	m.HumanoidRootPart:SetNetworkOwner(p)
	p:SetAttribute("Zone", zone)
end

local function gain(p, n, why)
	local d = Data.get(p)
	if not d then return end
	d.shards += n
	p:SetAttribute("Shards", d.shards)
	Net.Cue:FireClient(p, "gain", n, why)
end

---------------------------------------------------------------- robots
local NAMES = { "Ren", "Aki", "Sora", "Haru", "Riku", "Nao", "Yui", "Toma", "Emi", "Jin" }
local botId = 0
local function botCount() return #Bots.list end
local function removeBot(f)
	local i = table.find(Bots.list, f)
	if i then table.remove(Bots.list, i) end
	if Seasons.king() == f then Seasons.drop() end
	Combat.remove(f)
	f.model:Destroy()
end
local function spawnBot(name, pts)
	botId += 1
	local id = Config.Order[botId % 4 + 1]
	local m = Rig.make(id)
	m.Name = "Robot" .. botId
	m:PivotTo(spawnPoint())
	local label = name or NAMES[botId % #NAMES + 1]
	m:SetAttribute("Label", label)
	m:SetAttribute("Bot", true)
	m:SetAttribute("Zone", "arena")
	m:SetAttribute("Pts", pts or 0)
	local f = Combat.add(m, nil, { zone = "arena", bot = true, level = 1, pace = 0.92, pts = pts or 0, label = label })
	m.Parent = fighters
	m.HumanoidRootPart:SetNetworkOwner(nil)
	table.insert(Bots.list, f)
end
local function wanted()
	local n = 0
	for _, s in sessions do if s.zone == "arena" then n += 1 end end
	return math.max(0, Config.Fighters - n)
end

---------------------------------------------------------------- dojo
local function makeDummy(kind, pos)
	local m = Rig.make("Dummy")
	m.Name = "Mannequin_" .. kind
	local home = CFrame.lookAt(Map.Dojo + pos, Map.Dojo + pos + Vector3.zAxis)
	m:PivotTo(home)
	m:SetAttribute("Label", kind)
	m:SetAttribute("Dummy", kind)
	m:SetAttribute("Zone", "dojo")
	local f = Combat.add(m, nil, { zone = "dojo", dummy = true, immortal = true, fixed = kind ~= "libre", pace = 0, home = home, power = 0.3 })
	m.Parent = fighters
	if f.fixed then f.root.Anchored = true else f.root:SetNetworkOwner(nil) end
	task.spawn(function()
		while m.Parent do
			task.wait(kind == "attaque" and 2.2 or 0.5)
			local t = now()
			if kind == "libre" then
				if t - f.lastHurt > 2.5 and (f.root.Position - home.Position).Magnitude > 2 then Combat.warp(f, home) end
			elseif kind == "garde" then
				if not f.blocking then f.model:SetAttribute("Guard", f.guard) Combat.block(f, true) end
			else
				local v = Combat.nearest(f, 9)
				if v and Combat.can(f) then
					Combat.cue("warn", m)
					task.wait(0.5)
					f.idx = 0
					f.root.CFrame = CFrame.lookAt(f.root.Position, f.root.Position + Combat.flat(v.root.Position - f.root.Position))
					Combat.m1(f, v.root.Position - f.root.Position, false)
				end
			end
		end
	end)
end

---------------------------------------------------------------- tutoriel (7 gestes)
local function step(p, n)
	local s = sessions[p]
	s.tut, s.count = n, 0
	p:SetAttribute("Tut", n)
	if (n == 6 or n == 7) and s.f then Combat.energy(s.f, 100) end
	if n == 8 then
		local d = Data.get(p)
		p:SetAttribute("Tut", 0)
		s.tut = 0
		if d and not d.tut then d.tut = true gain(p, Config.Reward.tutorial, "tutorial") end
		Net.Cue:FireClient(p, "tutdone")
		task.delay(2.2, function() if sessions[p] == s and s.zone == "dojo" then spawnPlayer(p, s.id, "arena") end end)
	end
end
local function progress(p, at, need)
	local s = sessions[p]
	if not s or s.tut ~= at then return end
	s.count += 1
	p:SetAttribute("TutCount", s.count)
	if s.count >= need then task.delay(0.6, function() if sessions[p] == s and s.tut == at then p:SetAttribute("TutCount", 0) step(p, at + 1) end end) end
end
Combat.onAct = function(f, name)
	local p = f.player
	if not p then return end
	if name == "dash" then progress(p, 3, 2)
	elseif name == "skill1" then progress(p, 5, 1)
	elseif name == "awaken" then progress(p, 6, 1)
	elseif name == "skill4" then progress(p, 7, 1) end
end
Combat.onHit = function(a, v, kind, tag)
	if a.player and (kind == "punch" or kind == "cut") then progress(a.player, 1, 5) end
	if a.player and tag == "m" and string.find(v.used, "s") then progress(a.player, 2, 3) end -- trois coups placés après l'écrasement
	if v.player and kind == "block" then progress(v.player, 4, 1) end
	if a.player and kind == "parry" then progress(a.player, 4, 1) end
	if v.bot then v.grudge = a end
end

---------------------------------------------------------------- K.O. et manches
local function nameOf(f) return f.model:GetAttribute("Label") or f.player and f.player.DisplayName or f.label or "?" end
Combat.onKill = function(a, v, helpers)
	local king = Seasons.king()
	local worth = v == king and Config.Point.king or Config.Point.ko
	a.kos += 1
	a.pts += worth
	a.chain += 1
	a.model:SetAttribute("Pts", a.pts)
	a.model:SetAttribute("Chain", a.chain)
	a.hum.Health = math.min(a.hum.MaxHealth, a.hum.Health + 25)
	Combat.cue("ko", nameOf(a), nameOf(v), a.model, v.model, a.chain, worth)
	if a.zone == "arena" and (king == nil or v == king) then Seasons.crown(a) end
	if a.player then
		local s, d = sessions[a.player], Data.get(a.player)
		if s and d then
			s.kos, s.pts = a.kos, a.pts
			d.kos += 1
			a.player:SetAttribute("TotalKO", d.kos)
			gain(a.player, Config.Reward.ko + math.min(a.chain - 1, 4) * 5, "ko")
			a.level = levelOf(a.player)
		end
	end
	for _, h in helpers do if h.player and Combat.alive(h) then gain(h.player, Config.Reward.assist, "assist") end end
	task.delay(2.6, function()
		if v.player then
			local s = sessions[v.player]
			if s and s.f == v and s.zone ~= "menu" then spawnPlayer(v.player, s.id, s.zone) end
		elseif v.bot then
			local keep = v.label
			removeBot(v)
			if botCount() < wanted() then spawnBot(keep, v.pts) end
		end
	end)
end

local function results()
	local list = {}
	for _, f in Combat.all do
		if f.zone == "arena" then table.insert(list, { name = nameOf(f), pts = f.pts, id = f.id, bot = f.bot, user = f.player and f.player.UserId, model = f.model }) end
	end
	table.sort(list, function(x, y) return x.pts > y.pts end)
	return list
end

local function phase(name, time) workspace:SetAttribute("Phase", name) workspace:SetAttribute("Ends", now() + time) end
task.spawn(function()
	while true do
		Combat.live = true
		phase("fight", Config.RoundTime)
		Combat.cue("round")
		while workspace:GetAttribute("Ends") > now() do task.wait(0.25) end
		Combat.live = false
		local list = results()
		phase("results", Config.ResultTime)
		Seasons.drop()
		Combat.cue("results", list)
		for i, r in list do
			local p = r.user and Players:GetPlayerByUserId(r.user)
			if p then
				gain(p, Config.Reward.round, "round")
				if i == 1 and r.pts > 0 then
					local d = Data.get(p)
					d.wins += 1
					gain(p, Config.Reward.win, "win")
				end
			end
		end
		task.wait(Config.ResultTime)
		for _, f in table.clone(Bots.list) do removeBot(f) end
		for p, s in sessions do
			s.kos, s.pts = 0, 0
			if s.zone == "arena" then spawnPlayer(p, s.id, "arena") end
		end
	end
end)
task.spawn(function()
	while true do
		task.wait(0.6)
		if not Combat.live then continue end
		local w = wanted()
		if botCount() < w then spawnBot()
		elseif botCount() > w then
			for _, f in Bots.list do if not f.dead and Combat.now() - f.lastHurt > 3 then removeBot(f) break end end
		end
		for _, s in sessions do -- étapes de l'Éveil : la jauge ne peut pas manquer au débutant
			if (s.tut == 6 or s.tut == 7) and s.f and now() > s.f.awake then Combat.energy(s.f, 100) end
		end
		for _, f in Combat.all do
			if f.root.Position.Y < -14 and not f.dead then Combat.warp(f, f.zone == "dojo" and CFrame.new(Map.Dojo + Vector3.new(0, 4, 18)) or spawnPoint()) end
		end
	end
end)

---------------------------------------------------------------- demandes des joueurs
local function vec(v) return typeof(v) == "Vector3" and v == v and v.Magnitude < 10 and v.Magnitude > 0.01 end
local budget = {}
local Ask = {}
function Ask.m1(s, _, dir, up) if vec(dir) then Combat.m1(s.f, dir, up == true) end end
function Ask.block(s, _, on) Combat.block(s.f, on == true) end
function Ask.dash(s, _, dir) if vec(dir) then Combat.dash(s.f, dir) end end
function Ask.skill(s, _, n, dir) if (n == 1 or n == 2 or n == 3 or n == 4) and vec(dir) then Combat.skill(s.f, n, dir) end end
function Ask.awaken(s) Combat.awaken(s.f) end
local Free = {}
function Free.play(s, p, id, zone)
	local d = Data.get(p)
	if type(id) ~= "string" or not Config.Roster[id] then return end
	if zone ~= "dojo" and not d.owned[id] then return end -- au dojo, on peut essayer tout le monde
	if s.f and Combat.now() < s.f.stun then return end
	if d.owned[id] then d.last = id end
	if zone ~= "dojo" then s.tut = 0 p:SetAttribute("Tut", 0) end
	spawnPlayer(p, id, zone == "dojo" and "dojo" or "arena")
	if zone == "dojo" then
		if d.tut then s.tut = 0 p:SetAttribute("Tut", 0) else step(p, 1) end
	end
end
function Free.lang(_, p, l)
	if l ~= "fr" and l ~= "en" then return end
	Data.get(p).lang = l
	p:SetAttribute("Lang", l)
end
function Free.menu(s, p)
	if s.f and not s.f.dead and s.zone == "arena" and Combat.now() - s.f.lastHurt < 4 then Net.Cue:FireClient(p, "deny", "fight") return end
	clear(p)
	s.zone, s.tut = "menu", 0
	p:SetAttribute("Tut", 0)
	p:SetAttribute("Zone", "menu")
end
function Free.buy(_, p, id)
	local d, info = Data.get(p), type(id) == "string" and Config.Roster[id]
	if not info or d.owned[id] or d.shards < info.price then return end
	d.shards -= info.price
	d.owned[id] = true
	p:SetAttribute("Shards", d.shards)
	p:SetAttribute("Own" .. id, true)
	Net.Cue:FireClient(p, "bought", id)
	task.spawn(Data.save, p)
end
Net.Ask.OnServerEvent:Connect(function(p, action, ...)
	local s = sessions[p]
	if not s or not Data.get(p) or type(action) ~= "string" then return end
	local b = budget[p] or { t = os.clock(), n = 30 }
	budget[p] = b
	b.n = math.min(30, b.n + (os.clock() - b.t) * 25)
	b.t = os.clock()
	if b.n < 1 then return end
	b.n -= 1
	if Free[action] then
		if (s.last or 0) > os.clock() - 0.4 then return end
		s.last = os.clock()
		Free[action](s, p, ...)
	elseif Ask[action] and s.f and Combat.alive(s.f) then
		Ask[action](s, p, ...)
	end
end)

local function join(p)
	local d = Data.load(p)
	if not d then return end
	sessions[p] = { zone = "menu", kos = 0, pts = 0, tut = 0, count = 0 }
	p:SetAttribute("Shards", d.shards)
	p:SetAttribute("TotalKO", d.kos)
	p:SetAttribute("New", not d.tut)
	p:SetAttribute("Last", d.last)
	if d.lang then p:SetAttribute("Lang", d.lang) end
	for id in d.owned do p:SetAttribute("Own" .. id, true) end
	p:SetAttribute("Zone", "menu")
	p:SetAttribute("Loaded", true)
end
Players.PlayerAdded:Connect(join)
for _, p in Players:GetPlayers() do task.spawn(join, p) end
Players.PlayerRemoving:Connect(function(p)
	clear(p)
	sessions[p], budget[p] = nil, nil
	Data.drop(p)
end)

---------------------------------------------------------------- mise en place
for i, id in Config.Order do -- les quatre combattants du menu
	local m = Rig.make(id)
	m.Name = id
	m.HumanoidRootPart.Anchored = true
	m:PivotTo(Map.Stage * CFrame.new((2.5 - i) * 6.4, 3.05, (i == 1 or i == 4) and 1.6 or 0) * CFrame.Angles(0, math.rad((i - 2.5) * -7), 0))
	m.Parent = stage
end
makeDummy("libre", Vector3.new(0, 3.05, 0))
makeDummy("garde", Vector3.new(-15, 3.05, 2))
makeDummy("attaque", Vector3.new(15, 3.05, 2))
workspace:SetAttribute("Ready", true)
