-- Entrées, prédiction locale des gestes, caméra, réception des annonces du serveur.
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local StarterGui = game:GetService("StarterGui")
local RS = game:GetService("ReplicatedStorage")
local Net = RS:WaitForChild("Net")
local Ask, Cue = Net:WaitForChild("Ask"), Net:WaitForChild("Cue")
local Config = require(RS:WaitForChild("Shared"):WaitForChild("Config"))
local Lang = require(RS.Shared.Lang)
local Animate = require(script.Parent.Animate)
local Fx = require(script.Parent.Fx)
local Skin = require(script.Parent.Skin)
local Sfx = require(script.Parent.Sfx)
local U = require(script.Parent.Ui)
local Hud = require(script.Parent.Hud)
local Menu = require(script.Parent.Menu)
local World = require(script.Parent.World)
local T = Lang.T
local me = Players.LocalPlayer
local cam = workspace.CurrentCamera

for _, g in { Enum.CoreGuiType.Backpack, Enum.CoreGuiType.Health, Enum.CoreGuiType.EmotesMenu, Enum.CoreGuiType.PlayerList } do pcall(function() StarterGui:SetCoreGuiEnabled(g, false) end) end
task.spawn(function() for _ = 1, 10 do if pcall(function() StarterGui:SetCore("ResetButtonCallback", false) end) then break end task.wait(1) end end)
pcall(function() me.PlayerGui.ScreenOrientation = Enum.ScreenOrientation.LandscapeSensor end)

local function now() return workspace:GetServerTimeNow() end
local L = { busy = 0, idx = 0, last = 0, dash = 0, start = 0, block = false, held = false, jumpAt = 0, lock = nil, buf = nil }
local function char()
	local m = me.Character
	local h = m and m:FindFirstChildOfClass("Humanoid")
	if h and h.Health > 0 and m:FindFirstChild("HumanoidRootPart") then return m, h, m.HumanoidRootPart end
end
local function attr(m, k) return m:GetAttribute(k) or 0 end
-- cancel : technique ou esquive qui coupe la fin d'un coup ayant touché (même règle que le serveur)
local function ready(m, cancel)
	local t = now()
	if t < attr(m, "Stun") or t < attr(m, "Down") or workspace:GetAttribute("Phase") ~= "fight" then return false end
	local free = attr(m, "Free")
	return t >= (free > L.start and math.min(L.busy, free) or L.busy) or cancel and L.swing and attr(m, "Link") > L.start
end
-- Touche pressée un peu trop tôt : gardée un quart de seconde et jouée dès que possible.
local function keep(fn, arg) if not L.replay then L.buf = { fn = fn, arg = arg, till = now() + 0.28 } end end

-- Visée : la cible verrouillée, sinon l'ennemi proche vers lequel on regarde, sinon la caméra.
local function flat(v) v = Vector3.new(v.X, 0, v.Z) return v.Magnitude > 0.01 and v.Unit or Vector3.zAxis end
local function foes(m)
	local out = {}
	local dojo = m:GetAttribute("Zone") == "dojo"
	for _, x in workspace.Fighters:GetChildren() do
		local h = x:FindFirstChildOfClass("Humanoid")
		if x ~= m and h and h.Health > 0 and x:GetAttribute("Zone") == m:GetAttribute("Zone") and (not dojo or x:GetAttribute("Dummy")) and x:GetAttribute("Veil") == nil and x:FindFirstChild("HumanoidRootPart") then table.insert(out, x) end
	end
	return out
end
local function find(m, r, range, cone)
	local h = m.Humanoid
	local look = h.MoveDirection.Magnitude > 0.2 and flat(h.MoveDirection) or flat(cam.CFrame.LookVector)
	local best, score
	for _, x in foes(m) do
		local d = x.HumanoidRootPart.Position - r.Position
		local dot = flat(d):Dot(look)
		if d.Magnitude < range and (dot > cone or d.Magnitude < 5) then
			local s = d.Magnitude * (1.6 - dot)
			if not score or s < score then best, score = x, s end
		end
	end
	return best
end
local function aim(m, r, range)
	if L.lock and L.lock.Parent and (L.lock.HumanoidRootPart.Position - r.Position).Magnitude < 60 then return flat(L.lock.HumanoidRootPart.Position - r.Position) end
	local x = find(m, r, range, 0.35)
	if x then return flat(x.HumanoidRootPart.Position - r.Position) end
	return flat(cam.CFrame.LookVector)
end
local function turn(r, dir) r.CFrame = CFrame.lookAt(r.Position, r.Position + dir) end

local function shove(r, vel, time)
	local a = r:FindFirstChild("Push")
	if not a then return end
	local lv = Instance.new("LinearVelocity")
	lv.Attachment0, lv.RelativeTo, lv.VectorVelocity = a, Enum.ActuatorRelativeTo.World, vel
	lv.ForceLimitMode, lv.MaxAxesForce, lv.Parent = Enum.ForceLimitMode.PerAxis, Vector3.new(1e6, 0, 1e6), r
	task.delay(time, lv.Destroy, lv)
end

local Act = {}
function Act.m1()
	local m, _, r = char()
	if not m or L.block then return end
	if not ready(m) then keep(Act.m1) return end
	local t = now()
	if t - L.last > Config.M1.reset then L.idx = 0 end
	L.idx = L.idx % 5 + 1
	L.last, L.start, L.swing = t, t, true
	local foe = L.lock and L.lock.Parent and L.lock or find(m, r, 12, 0.35)
	local jump = t - L.jumpAt < 0.55
	local how = attr(m, "Air") > t and "air" or Config.follow(L.idx, jump, foe and t < attr(foe, "Stun") + 0.25 and foe:GetAttribute("Used") or "")
	local w = how and Config.Follow[how]
	local final = L.idx == 5 or how
	L.busy = t + (w and w.lag or final and Config.M1.endlag or Config.M1.interval)
	local dir = aim(m, r, 15)
	turn(r, dir)
	local clip = w and w.clip or Config.Roster[m:GetAttribute("Fighter")].set .. L.idx
	if final then L.idx = 0 end
	if how then L.jumpAt = 0 end
	Animate.play(m, clip)
	Fx.swing(m, clip)
	local air = how == "air"
	if not air and not (foe and (foe.HumanoidRootPart.Position - r.Position).Magnitude < 4.5) then shove(r, dir * 15, 0.12) end -- au contact, on n'avance plus à travers la cible
	Ask:FireServer("m1", dir, jump)
end
function Act.dash()
	local m, h, r = char()
	if not m then return end
	local t = now()
	local dir = h.MoveDirection.Magnitude > 0.1 and flat(h.MoveDirection) or flat(r.CFrame.LookVector)
	if t < attr(m, "Stun") and t >= attr(m, "Down") then Ask:FireServer("dash", dir) return end
	if t < L.dash then return end
	if not ready(m, true) then keep(Act.dash) return end
	L.dash = t + Config.Dash.cooldown
	L.busy, L.start, L.swing = t + 0.18, t, false
	local back = flat(r.CFrame.LookVector):Dot(dir) < -0.3
	Animate.play(m, back and "dashB" or "dashF")
	if not back then turn(r, dir) end
	shove(r, dir * Config.dashSpeed(m:GetAttribute("Zone")), Config.Dash.time)
	Sfx.play("dash", r.Position, 0.5)
	Fx.burst(r.Position - Vector3.new(0, 2.4, 0), "smoke_main.dds", Color3.fromRGB(230, 214, 224), 8, { Lifetime = NumberRange.new(0.3, 0.5), Speed = NumberRange.new(4, 12), SpreadAngle = Vector2.new(180, 30), Size = NumberSequence.new(1, 3.6), Transparency = NumberSequence.new(0.5, 1), LightEmission = 0.2 })
	Fx.kick(6)
	Ask:FireServer("dash", dir)
end
function Act.skill(i)
	local m, _, r = char()
	if not m then return end
	if not ready(m, true) then keep(Act.skill, i) return end
	local t = now()
	local s = Config.skills(m:GetAttribute("Fighter"), t < attr(m, "Awake"))[i]
	if t < attr(m, "CD" .. i) or (s.ult and t >= attr(m, "Awake")) then Sfx.play("click", nil, 0.3, 0.7) return end
	local dir = aim(m, r, 45)
	turn(r, dir)
	L.busy, L.idx, L.start, L.swing = t + s.busy, 0, t, false
	Animate.play(m, s.clip)
	Ask:FireServer("skill", i, dir)
end
function Act.awaken()
	local m = char()
	if m and ready(m) and attr(m, "Energy") >= 100 and now() >= attr(m, "Awake") then
		local t = now()
		L.busy, L.start, L.swing, L.idx, L.buf = t + (Config.Roster[m:GetAttribute("Fighter")].awake and Config.Scene or 0.8), t, false, 0, nil
		Ask:FireServer("awaken")
	end
end
function Act.lock()
	local m, _, r = char()
	if L.lock then L.lock = nil return end
	if m then L.lock = find(m, r, 70, -0.2) end
end
function Act.menu() if me:GetAttribute("Zone") ~= "menu" then Ask:FireServer("menu") end end

-- Commandes (clavier, manette, tactile) ----------------------------------------
local ctx = Instance.new("InputContext")
ctx.Name = "Combat"
local K = Enum.KeyCode
local function action(name, keys, button, down, up)
	local a = Instance.new("InputAction")
	a.Name = name
	for _, k in keys do local b = Instance.new("InputBinding") b.KeyCode = k b.Parent = a end
	if button then local b = Instance.new("InputBinding") b.UIButton = button b.Parent = a end
	a.Pressed:Connect(down)
	if up then a.Released:Connect(up) end
	a.Parent = ctx
end
local B = Hud.buttons
action("Frappe", { K.MouseLeftButton, K.ButtonX }, B.m1, function() L.held = true Act.m1() end, function() L.held = false end)
action("Garde", { K.F, K.ButtonL2 }, B.block, function() L.block = true end, function() L.block = false end)
action("Esquive", { K.Q, K.ButtonB }, B.dash, Act.dash)
for i, k in { { K.One, K.ButtonY }, { K.Two, K.ButtonR1 }, { K.Three, K.ButtonL1 }, { K.Four, K.ButtonR2 } } do action("Technique" .. i, k, B[i], function() Act.skill(i) end) end
action("Eveil", { K.G, K.DPadUp }, B.awaken, Act.awaken)
action("Saut", { K.Space, K.ButtonA }, nil, function() L.jumpAt = now() end)
action("Verrou", { K.R, K.ButtonR3 }, nil, Act.lock)
action("Menu", { K.N, K.DPadDown }, nil, Act.menu)
ctx.Parent = RS -- pas dans PlayerGui : il est vidé à chaque réapparition
Hud.menuButton.Activated:Connect(Act.menu)
Hud.skip.Activated:Connect(function() local m = char() if m then Ask:FireServer("play", m:GetAttribute("Fighter"), "arena") end end)

game:GetService("UserInputService").JumpRequest:Connect(function() L.jumpAt = now() end)

-- Boucle locale -------------------------------------------------------------------
local mark = U.new("BillboardGui", { Name = "Cible", ResetOnSpawn = false, Size = UDim2.fromScale(1.4, 1.4), StudsOffset = Vector3.new(0, 0, 2.5), LightInfluence = 0, Enabled = false, Parent = me.PlayerGui }, { U.new("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromScale(0.6, 0.6), Rotation = 45, BackgroundTransparency = 1 }, { U.stroke(U.red, 3) }) })
local sent = false
RunService.PreRender:Connect(function()
	local m, h, r = char()
	ctx.Enabled = m ~= nil and me:GetAttribute("Zone") ~= "menu"
	if not m then L.lock = nil mark.Enabled = false return end
	local t = now()
	-- garde maintenue : envoyée dès que possible
	local want = L.block and ready(m)
	if L.block and not sent and want then sent = true Ask:FireServer("block", true)
	elseif not L.block and sent then sent = false Ask:FireServer("block", false)
	elseif sent and t < attr(m, "Stun") then sent = false end
	if L.buf then
		local b = L.buf
		if t > b.till then L.buf = nil
		else
			L.replay = true
			if ready(m, b.fn ~= Act.m1) then L.buf = nil b.fn(b.arg) end
			L.replay = false
		end
	elseif L.held and not L.block and ready(m) then Act.m1() end
	-- vitesse : même règle que le serveur
	local stopped = t < attr(m, "Scene") or t < attr(m, "Stun") or t < attr(m, "Down") or workspace:GetAttribute("Phase") ~= "fight"
	local s
	if stopped then s = 0
	elseif t < math.max(L.busy, attr(m, "Busy")) then s = 5
	elseif L.block or m:GetAttribute("Blocking") then s = 8
	else
		s = t < attr(m, "Awake") and Config.AwakeSpeed or Config.WalkSpeed
		if t < attr(m, "Veil") then s += 7 end
		if t < attr(m, "Slow") then s *= 0.55 end
	end
	local jump = s >= 11 and not (L.idx > 0 and t - L.last < 0.6) and 54 or 0 -- en plein enchaînement, saut = suite du combo
	h.AutoRotate = s >= 11 and not L.lock
	if L.lock and L.lock.Parent then -- on ne marche pas à travers la cible verrouillée
		local d = L.lock.HumanoidRootPart.Position - r.Position
		if Vector3.new(d.X, 0, d.Z).Magnitude < 3.6 and math.abs(d.Y) < 5 and h.MoveDirection:Dot(flat(d)) > 0.5 then s = 0 end
	end
	h.WalkSpeed, h.JumpPower = s, jump
	if L.block and not stopped then turn(r, aim(m, r, 18)) end
	-- verrouillage
	local x = L.lock
	if x and (not x.Parent or x.Humanoid.Health <= 0 or x:GetAttribute("Veil") or (x.HumanoidRootPart.Position - r.Position).Magnitude > 80) then
		x = (not x.Parent or x.Humanoid.Health <= 0) and find(m, r, 45, -1) or nil -- cible tombée : on passe à la plus proche
		L.lock = x
	end
	mark.Enabled, mark.Adornee = x ~= nil, x and x.HumanoidRootPart
	if x and s >= 5 and t >= L.busy then turn(r, flat(x.HumanoidRootPart.Position - r.Position)) end
end)
RunService:BindToRenderStep("Verrou", Enum.RenderPriority.Camera.Value + 1, function(dt)
	local m, _, r = char()
	if not m or not L.lock or cam.CameraType ~= Enum.CameraType.Custom then return end
	local d = L.lock.HumanoidRootPart.Position - r.Position
	local want = CFrame.lookAt(Vector3.zero, flat(d) - Vector3.new(0, 0.24, 0))
	local rot = cam.CFrame.Rotation:Lerp(want, 1 - math.exp(-9 * math.clamp((Vector3.new(d.X, 0, d.Z).Magnitude - 1.5) / 4, 0, 1) * dt))
	local dist = (cam.CFrame.Position - cam.Focus.Position).Magnitude
	cam.CFrame = CFrame.new(cam.Focus.Position) * rot * CFrame.new(0, 0, dist)
end)

-- Un combattant placé entre la caméra et le joueur devient presque transparent.
local faded, trees, lamps, posts = {}, {}, {}, {}
-- un objet dressé (glace, poteau) coupe-t-il la ligne entre la caméra et le joueur ?
local function blocks(p, eye, to, wide)
	if not to or cam.CameraType ~= Enum.CameraType.Custom then return false end
	local d, l = Vector2.new(p.Position.X - eye.X, p.Position.Z - eye.Z), Vector2.new(to.X, to.Z)
	local k = math.clamp(d:Dot(l) / math.max(l:Dot(l), 0.01), 0, 1)
	return k < 0.95 and (d - l * k).Magnitude < wide
end
task.spawn(function() for _, p in workspace:WaitForChild("Map"):WaitForChild("Arbres"):GetChildren() do if p.Name == "tree" then table.insert(trees, p) end end
	while not workspace:GetAttribute("Ready") do task.wait(0.2) end
	for _, p in workspace.Map:GetDescendants() do if p:IsA("BasePart") and (p.Name == "lantern" or p.Name == "shrine" or p.Name == "pagoda") then table.insert(p.Name == "lantern" and lamps or trees, p) elseif p.Name == "poteau" then table.insert(posts, p) end end
end)
local function fade(m, x)
	for _, p in m:GetDescendants() do if p:IsA("BasePart") then p.LocalTransparencyModifier = x end end
end
RunService:BindToRenderStep("Vue", Enum.RenderPriority.Camera.Value + 2, function()
	local _, _, r = char()
	local eye = cam.CFrame.Position
	local to = r and r.Position - eye
	for _, m in workspace.Fighters:GetChildren() do
		local q = m ~= me.Character and m:FindFirstChild("HumanoidRootPart")
		if not q or m:GetAttribute("Veil") then continue end
		local near = (q.Position - eye).Magnitude
		local tag = m:FindFirstChild("Head") and m.Head:FindFirstChild("Tag")
		if tag then local k = math.clamp(near / 24, 0.12, 1) tag.Size = UDim2.fromScale(6.4 * k, 1.5 * k) end -- jamais plus grand à l'écran qu'à 24 studs
		local hide = false
		if to and cam.CameraType == Enum.CameraType.Custom then
			local k = (q.Position - eye):Dot(to.Unit)
			hide = k > -2 and k < to.Magnitude - 1.5 and (q.Position - eye - to.Unit * k).Magnitude < 2.6 or near < 7
		end
		if hide ~= (faded[m] == true) then
			faded[m] = hide or nil
			fade(m, hide and 0.75 or 0)
		end
	end
	for m in faded do if not m.Parent then faded[m] = nil end end
	for _, p in trees do -- un feuillage qui touche la caméra s'efface aussi
		local d = p.Position - eye
		local near = to and cam.CameraType == Enum.CameraType.Custom and Vector2.new(d.X, d.Z).Magnitude < p.Size.X * 0.62
		p.LocalTransparencyModifier = near and 1 or 0
	end
	for _, p in lamps do -- et une lanterne entre la caméra et le joueur
		local d, hide = p.Position - eye, false
		if to and cam.CameraType == Enum.CameraType.Custom and d.Magnitude < 30 then
			local k = d:Dot(to.Unit)
			hide = k > -3 and k < to.Magnitude - 1 and (d - to.Unit * k).Magnitude < 4.6
		end
		p.LocalTransparencyModifier = hide and 0.85 or 0
	end
	for i = #Fx.ice, 1, -1 do -- et la glace
		local p = Fx.ice[i]
		if not p.Parent then table.remove(Fx.ice, i) continue end
		p.LocalTransparencyModifier = blocks(p, eye, to, 3.4) and 0.86 or 0
	end
	for _, p in posts do p.LocalTransparencyModifier = blocks(p, eye, to, 2.8) and 0.85 or 0 end
end)

-- Annonces du serveur -------------------------------------------------------------
Fx.frame = Hud.impact
local On = {}
function On.clip(m, name, at, kind)
	if not m or not m.Parent then return end
	if m == me.Character and Animate.playing(m) == name then return end -- déjà joué par prédiction
	Animate.play(m, name, now() - at)
	if kind == "swing" then if not me:GetAttribute("Cine") then Fx.swing(m, name) end
	elseif kind == "dash" and m:FindFirstChild("HumanoidRootPart") then Sfx.play("dash", m.HumanoidRootPart.Position, 0.4) end
end
function On.warp(cf)
	local _, _, r = char()
	if r then r.CFrame = cf r.AssemblyLinearVelocity = Vector3.zero end
end
function On.hit(a, v, kind, dmg, heavy, lethal, tag)
	if not v or not v.Parent then return end
	if not me:GetAttribute("Cine") then Fx.on.hit(a, v, kind, dmg, heavy, lethal) end
	if a and a == me.Character then Hud.combo(dmg, tag, v) end
	if v == me.Character then L.busy, L.idx, L.buf = 0, 0, nil end
end
On["ko"] = function(an, vn, am, vm, chain, worth)
	local mine = am == me.Character
	Hud.feed(an, vn, mine)
	if mine then
		Hud.shout("K.O.", vn .. "   ·   +" .. worth .. (worth > 1 and " points" or " point") .. (chain > 1 and "   ·   ×" .. chain or ""), U.gold)
		Fx.kick(10)
	elseif vm == me.Character then
		L.lock = nil
		Hud.shout("K.O.", T("par ", "by ") .. an, U.red, 1.9)
	end
	if vm then
		task.delay(1.6, function()
			for _, p in vm:GetDescendants() do if p:IsA("BasePart") and p.Transparency < 1 then U.tween(p, 0.8, { Transparency = 1 }) elseif p:IsA("SurfaceGui") then p.Enabled = false end end
		end)
	end
end
function On.crown(m, id)
	if me:GetAttribute("Zone") ~= "arena" or not m then return end
	local s, you = Config.Seasons[id], m == me.Character
	Sfx.play("gong", nil, 0.6, 0.8)
	Fx.shake(0.7)
	Hud.shout(Lang.P(s), (you and T("Tu portes la couronne : tes zones t'épargnent", "You wear the crown: your zones spare you") or Lang.P({ fr = s.rfr, en = s.ren })), Config.Roster[id].light, 2.2)
end
function On.gain(n, why) Hud.gain(n, why) end
function On.results(list)
	Hud.results(list)
	local top = list[1] and list[1].model
	if top then Animate.play(top, "win") end
	L.held = false
end
function On.round() Hud.round() if me:GetAttribute("Zone") == "arena" then Hud.shout(T("COMBATTEZ", "FIGHT"), T("1 K.O. = 1 point   ·   Le roi en vaut 2", "1 K.O. = 1 point   ·   The king is worth 2"), U.sakura) end end
function On.tutdone() Hud.shout(T("PRÊT AU COMBAT", "BATTLE READY"), T("Direction le sanctuaire", "Off to the shrine"), U.sakura, 1.8) end
function On.bought(id) Sfx.play("gong", nil, 0.7, 1.2) Menu.refresh() end
function On.deny() Hud.shout("", T("Impossible en plein combat", "Not while fighting"), U.paper, 1) end
Cue.OnClientEvent:Connect(function(kind, ...)
	local f = On[kind] or Fx.on[kind]
	if not On[kind] and me:GetAttribute("Cine") and (...) ~= me.Character then return end -- rien ne traverse la scène de transformation
	if f then f(...) end
end)

-- Personnages -----------------------------------------------------------------------
local function watch(folder, tags)
	local function add(m)
		if not m:IsA("Model") then return end
		task.spawn(function()
			Animate.add(m)
			Skin.attach(m)
			if tags then Fx.attach(m) Hud.tag(m) end
		end)
	end
	folder.ChildAdded:Connect(add)
	for _, m in folder:GetChildren() do add(m) end
end
local function control(m)
	if not m then return end
	local h = m:WaitForChild("Humanoid", 10)
	if not h then return end
	L.busy, L.idx, L.lock, sent = 0, 0, nil, false
	cam.CameraType, cam.CameraSubject = Enum.CameraType.Custom, h
	local r = m:WaitForChild("HumanoidRootPart")
	task.spawn(function() -- derrière le combattant, une fois la caméra normale reprise
		for _ = 1, 3 do RunService.PreRender:Wait() end
		cam.CFrame = CFrame.lookAt(r.Position - r.CFrame.LookVector * 14 + Vector3.new(0, 6, 0), r.Position)
	end)
	local t = m:FindFirstChild("Tag", true)
	if t then t:Destroy() end
	Animate.play(m, "awaken", 0.1, 1.3)
end
if not game:IsLoaded() then game.Loaded:Wait() end
while not workspace:GetAttribute("Ready") or not me:GetAttribute("Loaded") do task.wait(0.1) end
watch(workspace:WaitForChild("Fighters"), true)
watch(workspace:WaitForChild("Vitrine"), false)
me.CharacterAdded:Connect(control)
World.start()
Menu.start()
