-- Effets visuels : tout est dessiné côté client à partir des annonces du serveur.
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local Players = game:GetService("Players")
local Config = require(game:GetService("ReplicatedStorage").Shared.Config)
local Animate = require(script.Parent.Animate)
local Sfx = require(script.Parent.Sfx)
local U = require(script.Parent.Ui)
local Fx = {}
local me = Players.LocalPlayer
local rgb = Color3.fromRGB
local WHITE = Color3.new(1, 1, 1)
local TEX = "rbxasset://textures/particles/"
local box = Instance.new("Folder") box.Name, box.Parent = "Fx", workspace
local N, NR, CS = NumberSequence.new, NumberRange.new, ColorSequence.new
local function curve(...) local k = {} for i, v in { ... } do k[i] = NumberSequenceKeypoint.new(v[1], v[2]) end return N(k) end
local FADE = curve({ 0, 0 }, { 0.6, 0.25 }, { 1, 1 })

local function tween(o, t, p, st, d) local x = TweenService:Create(o, TweenInfo.new(t, st or Enum.EasingStyle.Quart, d or Enum.EasingDirection.Out), p) x:Play() return x end
local function kill(o, t) task.delay(t, function() o:Destroy() end) return o end
local function part(size, cf, color, mat, shape)
	local p = Instance.new("Part")
	p.Anchored, p.CanCollide, p.CanQuery, p.CanTouch, p.CastShadow = true, false, false, false, false
	p.Size, p.CFrame, p.Color, p.Material = size, cf, color, mat or Enum.Material.Neon
	if shape then p.Shape = shape end
	p.Parent = box
	return p
end
Fx.part = part

local function emitter(parent, tex, color, props)
	local e = Instance.new("ParticleEmitter")
	e.Texture, e.Color, e.LightEmission, e.LightInfluence, e.Transparency = TEX .. tex, typeof(color) == "Color3" and CS(color) or color, 1, 0, FADE
	e.Enabled = false
	for k, v in props do e[k] = v end
	e.Parent = parent
	return e
end
local function at(pos)
	local a = Instance.new("Attachment")
	a.WorldPosition, a.Parent = pos, workspace.Terrain
	return a
end
local function burst(pos, tex, color, n, props)
	local a = at(pos)
	emitter(a, tex, color, props):Emit(n)
	kill(a, props.Lifetime.Max + 0.3)
end
Fx.burst = burst

local shakeAmp, fovKick = 0, 0
function Fx.shake(n, pos)
	local r = me.Character and me.Character:FindFirstChild("HumanoidRootPart")
	if pos and r then n *= math.clamp(1.3 - (r.Position - pos).Magnitude / 60, 0, 1) end
	shakeAmp = math.max(shakeAmp, n)
end
function Fx.kick(n) fovKick = math.max(fovKick, n) end
RunService:BindToRenderStep("Secousse", Enum.RenderPriority.Camera.Value + 5, function(dt)
	local cam = workspace.CurrentCamera
	if shakeAmp > 0.01 then
		local t = os.clock() * 34
		cam.CFrame *= CFrame.new(math.noise(t, 1) * shakeAmp, math.noise(t, 7) * shakeAmp, 0) * CFrame.Angles(0, 0, math.noise(t, 13) * shakeAmp * 0.025)
		shakeAmp *= math.exp(-9 * dt)
	end
	fovKick *= math.exp(-7 * dt)
	if cam.CameraType == Enum.CameraType.Custom then cam.FieldOfView = 68 + fovKick end
end)

local function ground(pos)
	local rp = RaycastParams.new()
	rp.FilterType, rp.FilterDescendantsInstances = Enum.RaycastFilterType.Include, { workspace:FindFirstChild("Map"), workspace.Terrain }
	local r = workspace:Raycast(pos + Vector3.new(0, 3, 0), Vector3.new(0, -30, 0), rp)
	return r and r.Position
end
local function shock(pos, color, size, t)
	burst(pos + Vector3.new(0, 0.25, 0), "explosion01_shockwave_main.dds", color, 1, { Lifetime = NR(t or 0.4), Speed = NR(0.01), EmissionDirection = Enum.NormalId.Top, Orientation = Enum.ParticleOrientation.VelocityPerpendicular, Size = curve({ 0, size * 0.2 }, { 0.5, size * 0.85 }, { 1, size }), Brightness = 2 })
end
local function glow(pos, color, size, t)
	burst(pos, "forcefield_glow_main.dds", color, 1, { Lifetime = NR(t or 0.2), Speed = NR(0), Size = curve({ 0, size * 0.5 }, { 0.3, size }, { 1, size * 0.4 }), Brightness = 2, ZOffset = 1 })
end
local function sparks(pos, color, n, speed)
	burst(pos, "sparkles_main.dds", CS(WHITE, color), n, { Lifetime = NR(0.15, 0.4), Speed = NR(speed * 0.5, speed), SpreadAngle = Vector2.new(180, 180), Drag = 5, Size = curve({ 0, 0.55 }, { 1, 0 }), Orientation = Enum.ParticleOrientation.VelocityParallel, Squash = N(-2.2), Brightness = 3 })
end
local function smoke(pos, color, n, size, speed, life)
	burst(pos, "smoke_main.dds", color, n, { Lifetime = NR((life or 0.7) * 0.6, life or 0.7), Speed = NR(speed * 0.4, speed), SpreadAngle = Vector2.new(180, 180), Drag = 4, Size = curve({ 0, size * 0.4 }, { 1, size }), Transparency = curve({ 0, 0.45 }, { 1, 1 }), RotSpeed = NR(-80, 80), Rotation = NR(0, 360), LightEmission = 0.1, LightInfluence = 0.7 })
end
local function flame(pos, n, size, speed)
	burst(pos, "fire_main.dds", CS({ ColorSequenceKeypoint.new(0, rgb(255, 236, 170)), ColorSequenceKeypoint.new(0.4, rgb(255, 130, 40)), ColorSequenceKeypoint.new(1, rgb(170, 30, 20)) }), n, { Lifetime = NR(0.25, 0.6), Speed = NR(speed * 0.3, speed), SpreadAngle = Vector2.new(180, 180), Drag = 4, Size = curve({ 0, size }, { 1, size * 0.2 }), Rotation = NR(0, 360), RotSpeed = NR(-120, 120), Brightness = 2 })
end
local function ball(pos, color, r0, r1, t, tr)
	local p = part(Vector3.one * r0 * 2, CFrame.new(pos), color, Enum.Material.Neon, Enum.PartType.Ball)
	p.Transparency = tr or 0.1
	tween(p, t, { Size = Vector3.one * r1 * 2, Transparency = 1 })
	return kill(p, t)
end
local function rocks(pos, r, n, color)
	local g = ground(pos)
	if not g then return end
	for i = 1, n do
		local a = i / n * 6.283 + math.random() * 0.3
		local s = 0.7 + math.random() * r * 0.13
		local cf = CFrame.new(g + Vector3.new(math.cos(a) * r, -s, math.sin(a) * r)) * CFrame.Angles(math.random() * 0.6, -a, 0.5 + math.random() * 0.4)
		local p = part(Vector3.new(s * 1.3, s * 1.7, s), cf, color or rgb(118, 110, 130), Enum.Material.Slate)
		p.CastShadow = true
		tween(p, 0.14, { CFrame = cf + Vector3.new(0, s * 1.1, 0) }, Enum.EasingStyle.Back)
		task.delay(1.3 + math.random() * 0.5, function() tween(p, 0.6, { CFrame = cf - Vector3.new(0, s, 0) }, Enum.EasingStyle.Quad, Enum.EasingDirection.In) end)
		kill(p, 2.6)
	end
	smoke(g + Vector3.new(0, 1, 0), rgb(190, 176, 190), math.min(14, n), r * 0.6, r * 3, 0.8)
end
local function bolt(a, b, color, w, t)
	local d = b - a
	local n = math.clamp(math.floor(d.Magnitude / 4), 2, 14)
	local prev = a
	for i = 1, n do
		local p = i == n and b or a + d * (i / n) + Vector3.new(math.random() - 0.5, math.random() - 0.5, math.random() - 0.5) * math.min(4, d.Magnitude * 0.14)
		local len = (p - prev).Magnitude
		if len > 0.05 then
			local s = part(Vector3.new(w, w, len + w * 0.6), CFrame.lookAt((p + prev) / 2, p), i % 3 == 0 and WHITE or color)
			tween(s, t or 0.22, { Size = Vector3.new(0.02, 0.02, len), Transparency = 0.4 }, Enum.EasingStyle.Quad, Enum.EasingDirection.In)
			kill(s, t or 0.22)
		end
		prev = p
	end
end
-- Croissant de lame : deux rubans qui se rejoignent au plus large.
local function arc(cf, radius, width, color, t, sweep)
	local host = part(Vector3.one * 0.1, cf, color)
	host.Transparency = 1
	local s = math.rad(sweep or 75)
	local function pt(a) local x = Instance.new("Attachment") x.CFrame = CFrame.new(math.sin(a) * radius, 0, -math.cos(a) * radius) * CFrame.Angles(0, -a, 0) x.Parent = host return x end
	local A, M, B = pt(-s), pt(0), pt(s)
	for i, pr in { { A, M }, { M, B } } do
		local b = Instance.new("Beam")
		b.Attachment0, b.Attachment1, b.FaceCamera, b.Segments = pr[1], pr[2], true, 14
		local c = radius * s * 0.36
		b.CurveSize0, b.CurveSize1 = c, -c
		b.Width0, b.Width1 = i == 1 and 0 or width, i == 1 and width or 0
		b.LightEmission, b.LightInfluence, b.Brightness = 1, 0, 2
		b.Color, b.Transparency = CS(color:Lerp(WHITE, 0.55)), N(0.05)
		b.Parent = host
		tween(b, t, { Width0 = 0, Width1 = 0, Brightness = 0.4 }, Enum.EasingStyle.Quad, Enum.EasingDirection.In)
	end
	tween(host, t, { CFrame = cf * CFrame.Angles(0, math.rad(-22), 0) * CFrame.new(0, 0, -radius * 0.12) })
	kill(host, t)
	return host
end
local inked = {} -- un seul contour par combattant : l'éclat des coups passe par le même
local function flash(m, color, t)
	local own = inked[m]
	if own then
		own.FillColor, own.FillTransparency = color, 0.15
		tween(own, t, { FillTransparency = 1 })
		return
	end
	local h = Instance.new("Highlight")
	h.Adornee, h.FillColor, h.OutlineTransparency, h.FillTransparency, h.DepthMode = m, color, 1, 0.15, Enum.HighlightDepthMode.Occluded
	h.Parent = box
	tween(h, t, { FillTransparency = 1 })
	kill(h, t)
end
local function number(pos, text, color, big)
	local p = part(Vector3.one * 0.1, CFrame.new(pos + Vector3.new(math.random() * 3 - 1.5, 1.5, math.random() * 3 - 1.5)), color)
	p.Transparency = 1
	local s = big and 3.4 or 2.3
	local g = U.new("BillboardGui", { Size = UDim2.fromScale(s * 1.8, s), StudsOffset = Vector3.new(0, 0, 2.5), LightInfluence = 0, MaxDistance = 140, Parent = p })
	local l = U.new("TextLabel", { Size = UDim2.fromScale(1, 1), Text = text, TextScaled = true, FontFace = U.title, TextColor3 = color, Parent = g }, { U.new("UIStroke", { Thickness = 2.5, Color = U.ink }) })
	tween(p, 0.7, { CFrame = p.CFrame + Vector3.new(0, 3.2, 0) })
	task.delay(0.35, function() tween(l, 0.3, { TextTransparency = 1 }) tween(l.UIStroke, 0.3, { Transparency = 1 }) end)
	kill(p, 0.7)
end
Fx.number = number

local function rootOf(m) return m and m:FindFirstChild("HumanoidRootPart") end
local function hue(m) local r = m and Config.Roster[m:GetAttribute("Fighter")] return r and r.color or rgb(255, 220, 160), r and r.light or WHITE end
local function mine(m) return m and m ~= nil and m == me.Character end
local KIND = { fire = rgb(255, 130, 50), bolt = rgb(120, 190, 255), ice = rgb(150, 235, 255), shadow = rgb(190, 100, 255), punch = rgb(255, 214, 140), cut = rgb(230, 240, 255), slam = rgb(255, 214, 140) }

-- Traînées de coups -----------------------------------------------------
local TILT = { fist1 = 12, fist2 = -12, fist3 = 80, fist4 = 18, fist5 = 0, blade1 = -34, blade2 = 14, blade3 = 90, blade4 = 42, blade5 = 0, smash = 90, upper = 90, slamdown = 90 }
function Fx.swing(m, clip)
	local r = rootOf(m)
	if not r or not TILT[clip] then return end
	local c = hue(m)
	local blade = string.sub(clip, 1, 5) == "blade"
	Sfx.play(blade and "blade" or "swing", r.Position, 0.32, blade and 1.15 or 1.05)
	task.delay(0.07, function()
		if not r.Parent then return end
		local wideHit = clip == "fist5" or clip == "blade5"
		local cf = r.CFrame * CFrame.new(0, 0.5, -0.6) * CFrame.Angles(0, 0, math.rad(TILT[clip]))
		if clip == "fist1" or clip == "fist2" or clip == "blade3" then
			local s = part(Vector3.new(0.5, 0.5, 3), r.CFrame * CFrame.new(clip == "fist2" and -0.3 or 0.3, 0.7, -3.2), c:Lerp(WHITE, 0.4))
			s.Transparency = 0.35
			tween(s, 0.14, { Size = Vector3.new(0.03, 0.03, 6.5), CFrame = s.CFrame * CFrame.new(0, 0, -1.6), Transparency = 1 })
			kill(s, 0.14)
		else
			arc(cf, wideHit and 5 or 4.2, wideHit and 2 or 1.5, c, 0.2, wideHit and 105 or 80)
		end
	end)
end

local H = {}
Fx.on = H
-- outils partagés avec la scène de transformation
Fx.tools = { part = part, tween = tween, kill = kill, burst = burst, shock = shock, glow = glow, sparks = sparks, smoke = smoke, flame = flame, ball = ball, rocks = rocks, ground = ground, hue = hue, mine = mine }
function Fx.ink(m) return inked[m] end
function H.hit(a, v, kind, dmg, heavy, lethal)
	local r, ar = rootOf(v), rootOf(a)
	if not r then return end
	local color = KIND[kind] or KIND.punch
	local pos = r.Position + Vector3.new(0, 0.6, 0) + (ar and (ar.Position - r.Position).Unit * 0.9 or Vector3.zero)
	if pos ~= pos then pos = r.Position end
	flash(v, WHITE, heavy and 0.22 or 0.13)
	glow(pos, color, heavy and 8 or 5, 0.16)
	sparks(pos, color, heavy and 22 or 10, heavy and 50 or 34)
	if kind == "cut" or kind == "bolt" or kind == "shadow" then
		local s = part(Vector3.new(0.16, 0.16, 7), CFrame.new(pos) * CFrame.Angles(math.random() * 6, math.random() * 6, 0), color:Lerp(WHITE, 0.6))
		tween(s, 0.16, { Size = Vector3.new(0, 0, 11), Transparency = 0.6 })
		kill(s, 0.16)
	end
	if kind == "fire" then flame(pos, 7, 2, 16) end
	if kind == "slam" then rocks(r.Position, 5, 12) shock(ground(r.Position) or pos, rgb(255, 240, 220), 16) end
	local down = (v:GetAttribute("Down") or 0) > workspace:GetServerTimeNow()
	Animate.play(v, lethal and "dead" or (heavy and not down and "hit2") or down and "fly" or (math.random() < 0.5 and "hit1" or "hit2"))
	if kind == "slam" and not down and not lethal then Animate.play(v, "down", 0, 0.9) end -- écrasé au sol, mais encore attrapable
	if down and not lethal then task.delay(0.42, function() if v.Parent and Animate.playing(v) == "fly" then Animate.play(v, "down") end end) end
	local pause = lethal and 0.14 or heavy and 0.09 or 0.045 -- arrêt sur impact
	Animate.pause(v, pause)
	if a then Animate.pause(a, pause) end
	Sfx.play(kind == "cut" and "cut" or kind == "ice" and "shatter" or kind == "bolt" and "bolt" or "punch", pos, kind == "ice" and 0.35 or 0.55)
	if heavy or lethal then Sfx.play("heavy", pos, 0.7) end
	if mine(a) or mine(v) then
		Fx.shake(lethal and 1.5 or heavy and 0.95 or 0.32)
		if heavy and mine(a) then Fx.kick(4) end
		number(r.Position, tostring(math.max(1, math.round(dmg))), mine(v) and rgb(255, 110, 100) or heavy and U.gold or U.paper, heavy)
	end
end
function H.block(v, a)
	local r = rootOf(v)
	if not r then return end
	local p = r.Position + r.CFrame.LookVector * 1.6 + Vector3.new(0, 0.6, 0)
	sparks(p, rgb(200, 220, 255), 8, 26)
	glow(p, rgb(190, 215, 255), 4, 0.12)
	Sfx.play("block", p, 0.4)
	if mine(v) or mine(a) then Fx.shake(0.18) end
end
function H.parry(v, a)
	local r = rootOf(v)
	if not r then return end
	local p = r.Position + r.CFrame.LookVector * 1.8 + Vector3.new(0, 0.6, 0)
	Animate.play(v, "parry") Animate.play(a, "stagger")
	Animate.pause(v, 0.12) Animate.pause(a, 0.12)
	glow(p, U.gold, 12, 0.3) sparks(p, U.gold, 34, 60) shock(r.Position - Vector3.new(0, 2.8, 0), U.gold, 14)
	flash(v, U.gold, 0.3)
	Sfx.play("parry", p, 0.8, 1.5)
	if mine(v) or mine(a) then Fx.shake(0.8) number(r.Position, mine(v) and "PARRY!" or "...", U.gold, true) end
end
function H.guardbreak(v)
	local r = rootOf(v)
	if not r then return end
	Animate.play(v, "stagger")
	sparks(r.Position, rgb(255, 120, 100), 30, 50) shock(r.Position - Vector3.new(0, 2.8, 0), rgb(255, 120, 100), 14)
	Sfx.play("guardbreak", r.Position, 0.8)
	if mine(v) then Fx.shake(1) end
end
function H.burst(m)
	local r = rootOf(m)
	if not r then return end
	Animate.play(m, "awaken", 0.1, 2)
	ball(r.Position, rgb(255, 255, 255), 2, 12, 0.35, 0.3) shock(r.Position - Vector3.new(0, 2.8, 0), WHITE, 28)
	Sfx.play("heavy", r.Position, 0.9) Fx.shake(0.9, r.Position)
end
function H.awaken(m, scene)
	local r = rootOf(m)
	if not r then return end
	if (scene or 0) > 1 then require(script.Parent.Eveil).play(m, scene) return end
	local c, l = hue(m)
	Animate.play(m, "awaken")
	Sfx.play("gong", r.Position, 0.9, 0.8)
	task.delay(0.3, function()
		if not r.Parent then return end
		local p = r.Position
		local col = part(Vector3.new(60, 5, 5), CFrame.new(p + Vector3.new(0, 26, 0)) * CFrame.Angles(0, 0, math.pi / 2), l, Enum.Material.Neon, Enum.PartType.Cylinder)
		col.Transparency = 0.2
		tween(col, 0.6, { Size = Vector3.new(80, 0.1, 0.1), Transparency = 0.8 }, Enum.EasingStyle.Quint, Enum.EasingDirection.In)
		kill(col, 0.6)
		ball(p, c, 1, 11, 0.45, 0.35) shock(p - Vector3.new(0, 2.8, 0), c, 34, 0.55) rocks(p, 7, 16)
		sparks(p, c, 40, 70)
		Fx.shake(1.3, p)
		if mine(m) then Fx.kick(12) end
		Sfx.play("boom", p, 0.7)
	end)
end
function H.warn(m)
	local r = rootOf(m)
	if r then glow(r.Position + Vector3.new(0, 1, 0), rgb(255, 60, 50), 7, 0.45) number(r.Position + Vector3.new(0, 1.6, 0), "!", U.red, true) end
end

-- Techniques --------------------------------------------------------------
local function follow(r, time, dt, fn)
	task.spawn(function()
		local t = 0
		while t < time and r.Parent do fn(t) t += task.wait(dt) end
	end)
end
function H.comet(m, dir, time)
	local r = rootOf(m)
	if not r then return end
	Sfx.play("fire", r.Position, 0.8) Fx.shake(0.5, r.Position)
	shock(r.Position - Vector3.new(0, 2.7, 0), rgb(255, 170, 90), 14)
	follow(r, time + 0.08, 0.02, function()
		flame(r.Position + dir * 2 + Vector3.new(0, 0.4, 0), 5, 3.4, 8)
		local s = part(Vector3.new(2.4, 2.4, 4), CFrame.lookAt(r.Position + Vector3.new(0, 0.5, 0), r.Position + dir * 9), rgb(255, 140, 50))
		s.Transparency = 0.45
		tween(s, 0.25, { Size = Vector3.new(0.1, 0.1, 6), Transparency = 1 }) kill(s, 0.25)
	end)
	if mine(m) then
		Fx.kick(9)
		task.delay(time, function() -- fin nette : sans cela l'élan emporte le joueur derrière sa cible
			for _, x in r:GetChildren() do if x:IsA("LinearVelocity") then x:Destroy() end end
			r.AssemblyLinearVelocity = Vector3.new(0, math.min(r.AssemblyLinearVelocity.Y, 0), 0)
		end)
	end
end
-- Homura éveillé
function H.croc(m, dir, i)
	local r = rootOf(m)
	if not r then return end
	local cf = CFrame.lookAt(r.Position + Vector3.new(0, 0.6, 0), r.Position + Vector3.new(0, 0.6, 0) + dir)
	if i < 4 then
		arc(cf * CFrame.Angles(0, 0, math.rad(i % 2 == 0 and 28 or -28)), 6, 1.8, rgb(255, 120, 40), 0.18, 85)
	else -- le croc : trois lames de feu qui montent
		for k = -1, 1 do arc(cf * CFrame.new(k * 1.3, 1.5, -1) * CFrame.Angles(0, 0, math.rad(90 + k * 10)), 7, 2.4, k == 0 and rgb(255, 214, 120) or rgb(255, 96, 34), 0.34, 105) end
		shock(r.Position + dir * 4 - Vector3.new(0, 2.7, 0), rgb(255, 170, 90), 18)
		Sfx.play("boom", r.Position, 0.6, 1.3)
	end
	flame(cf.Position + dir * 4, 10, 3, 22)
	Sfx.play("fire", r.Position, 0.45, 1.3)
end
function H.braise(from, dir, speed, life)
	Sfx.play("fire", from, 0.4, 1.5)
	glow(from, rgb(255, 170, 80), 6, 0.12)
	local h = part(Vector3.one * 1.9, CFrame.new(from), rgb(255, 224, 160), Enum.Material.Neon, Enum.PartType.Ball)
	local a, b = Instance.new("Attachment"), Instance.new("Attachment")
	a.Position, b.Position, a.Parent, b.Parent = Vector3.new(0, 1, 0), Vector3.new(0, -1, 0), h, h
	local t = Instance.new("Trail")
	t.Attachment0, t.Attachment1, t.Lifetime, t.LightEmission, t.FaceCamera = a, b, 0.22, 1, true
	t.Color, t.Transparency, t.WidthScale, t.Parent = CS(rgb(255, 170, 70), rgb(220, 40, 20)), N(0.1, 1), N(1, 0.1), h
	local last = 0
	local t0 = os.clock()
	local c
	c = RunService.RenderStepped:Connect(function()
		local s = os.clock() - t0
		if s > life or not h.Parent then c:Disconnect() shock(h.Position, rgb(255, 150, 70), 6, 0.2) h:Destroy() return end
		h.CFrame = CFrame.lookAt(from + dir * speed * s, from + dir * (speed * s + 1))
		if s - last > 0.03 then last = s flame(h.Position, 2, 2.6, 6) end
	end)
end
function H.couronne(c, radius, time)
	local g = ground(c) or c
	Sfx.play("fire", c, 1, 0.8) Sfx.play("gong", c, 0.4, 1.4)
	task.spawn(function() -- un anneau de vraies flammes qui tourne et se resserre
		local t0 = os.clock()
		while true do
			local k = (os.clock() - t0) / time
			if k >= 1 then break end
			local r = radius + (3.5 - radius) * k * k
			for i = 1, 9 do
				local a = i / 9 * 6.283 + k * 4.2 + math.random() * 0.3
				flame(g + Vector3.new(math.cos(a) * r, 1.4 + k * 1.5, math.sin(a) * r), 2, 3.4 + k * 1.6, 7)
			end
			task.wait(0.045)
		end
	end)
	for i = 1, 14 do -- filets de lumière couchés dans le sens de la rotation
		local a = i / 14 * 6.283
		local function at(ang, r, y) return g + Vector3.new(math.cos(ang) * r, y, math.sin(ang) * r) end
		local p = part(Vector3.new(0.14, 0.14, 5), CFrame.lookAt(at(a, radius, 0.6), at(a + 0.4, radius, 0.9)), i % 2 == 0 and rgb(255, 220, 140) or rgb(255, 120, 44))
		tween(p, time, { CFrame = CFrame.lookAt(at(a + 2.4, 3, 4.5), at(a + 2.9, 3, 6)), Size = Vector3.new(0.05, 0.05, 2.4) }, Enum.EasingStyle.Quad, Enum.EasingDirection.In)
		kill(p, time)
	end
	shock(g, rgb(255, 150, 70), radius * 2.3, 0.5)
end
function H.volley(m, dir)
	local r = rootOf(m)
	if not r then return end
	local n = 0
	follow(r, 1, 0.11, function()
		n += 1
		local side = n % 2 == 0 and -0.8 or 0.8
		local p = r.Position + dir * 4 + Vector3.new(-dir.Z * side, 0.4 + math.random() * 1.2, dir.X * side)
		flame(p, 5, 2.2, 12) glow(p, rgb(255, 150, 60), 3.6, 0.1)
		Sfx.play("swing", p, 0.35, 1.25)
	end)
end
-- vrai si un effet posé en p couperait la vue du joueur sur son propre combattant
local function veils(p, wide)
	local cam, r = workspace.CurrentCamera, rootOf(me.Character)
	if not r or cam.CameraType ~= Enum.CameraType.Custom then return false end
	local a, b = cam.CFrame.Position, r.Position
	local ab, ap = Vector2.new(b.X - a.X, b.Z - a.Z), Vector2.new(p.X - a.X, p.Z - a.Z)
	local k = math.clamp(ap:Dot(ab) / math.max(ab:Dot(ab), 0.01), 0, 1)
	return (ap - ab * k).Magnitude < wide
end
function H.pillar(g, radius)
	Sfx.play("boom", g, 1) Sfx.play("rock", g, 0.9) Fx.shake(1.3, g)
	shock(g, rgb(255, 160, 70), radius * 2.4) rocks(g, radius * 0.72, 18)
	for i = 0, 6 do
		local a = i / 6 * 6.283
		local p = i == 6 and g or g + Vector3.new(math.cos(a), 0, math.sin(a)) * radius * 0.6
		task.delay(i == 6 and 0 or 0.05 + i * 0.02, function()
			local c = part(Vector3.new(1, 3.6, 3.6), CFrame.new(p) * CFrame.Angles(0, 0, math.pi / 2), i % 2 == 0 and rgb(255, 190, 90) or rgb(255, 110, 40), Enum.Material.Neon, Enum.PartType.Cylinder)
			local h = i == 6 and 22 or 13
			local gene = veils(p, 5)
			if gene then c.Transparency = 0.82 end
			tween(c, 0.12, { Size = Vector3.new(h, 3, 3), CFrame = CFrame.new(p + Vector3.new(0, h / 2, 0)) * CFrame.Angles(0, 0, math.pi / 2) })
			task.delay(0.12, function() tween(c, 0.35, { Size = Vector3.new(h * 1.2, 0.1, 0.1), Transparency = gene and 1 or 0.5 }, Enum.EasingStyle.Quad, Enum.EasingDirection.In) end)
			kill(c, 0.47)
			flame(p + Vector3.new(0, 3, 0), gene and 3 or 12, gene and 2.4 or 4.5, 26)
		end)
	end
end
function H.sun(m, g, time)
	local r = rootOf(m)
	if not r then return end
	local top = r.Position + Vector3.new(0, 15, 0)
	local s = part(Vector3.one, CFrame.new(top), rgb(255, 190, 90), Enum.Material.Neon, Enum.PartType.Ball)
	local l = Instance.new("PointLight") l.Color, l.Range, l.Brightness, l.Parent = rgb(255, 150, 60), 50, 5, s
	Sfx.play("fire", top, 1, 0.7)
	tween(s, time * 0.75, { Size = Vector3.one * 15 }, Enum.EasingStyle.Back)
	follow(s, time * 0.75, 0.04, function()
		flame(top, 6, 9, 20)
		local d = Vector3.new(math.random() - 0.5, math.random() - 0.5, math.random() - 0.5).Unit
		local x = part(Vector3.new(0.3, 0.3, 5), CFrame.lookAt(top + d * 20, top), rgb(255, 210, 120))
		tween(x, 0.25, { CFrame = CFrame.lookAt(top + d * 5, top), Size = Vector3.new(0.05, 0.05, 2) }, Enum.EasingStyle.Quad, Enum.EasingDirection.In) kill(x, 0.25)
	end)
	task.delay(time * 0.75, function() tween(s, time * 0.25, { CFrame = CFrame.new(g) }, Enum.EasingStyle.Quad, Enum.EasingDirection.In) end)
	kill(s, time)
end
local function impact(color) if Fx.frame then Fx.frame(color) end end
function H.sunburst(g, radius)
	Sfx.play("boom", g, 1.4, 0.8) Sfx.play("rock", g, 1) Fx.shake(2.6, g) impact(rgb(255, 190, 110))
	ball(g, rgb(255, 230, 170), 4, radius, 0.4, 0) ball(g, rgb(255, 120, 40), 6, radius * 1.15, 0.65, 0.3)
	shock(g, rgb(255, 200, 120), radius * 3.4, 0.7) rocks(g, radius * 0.75, 26, rgb(92, 62, 66))
	flame(g + Vector3.new(0, 3, 0), 60, 10, 80) smoke(g + Vector3.new(0, 4, 0), rgb(80, 50, 50), 20, 14, 40, 1.6)
end
function H.flash(m, a, b)
	Sfx.play("thunder", b, 0.35, 1.6) Sfx.play("draw", b, 0.6)
	for i = 1, 3 do bolt(a, b, rgb(110, 180, 255), 0.45 - i * 0.1, 0.18 + i * 0.05) end
	local s = part(Vector3.new(0.5, 3.6, (b - a).Magnitude), CFrame.lookAt((a + b) / 2, b), rgb(200, 228, 255))
	if (b - a).Magnitude < 0.5 then s:Destroy() else s.Transparency = 0.3 tween(s, 0.28, { Size = Vector3.new(0.02, 0.1, s.Size.Z), Transparency = 0.8 }) kill(s, 0.28) end
	glow(b, rgb(120, 190, 255), 9, 0.2) Fx.shake(0.7, b)
	if mine(m) then Fx.kick(10) end
end
local function fly(host, from, dir, speed, life, each)
	local t0 = os.clock()
	local c
	c = RunService.RenderStepped:Connect(function()
		local t = os.clock() - t0
		if t > life or not host.Parent then c:Disconnect() host:Destroy() return end
		host.CFrame = CFrame.lookAt(from + dir * speed * t, from + dir * (speed * t + 1)) * (host:GetAttribute("Off") or CFrame.new())
		if each then each(host, t) end
	end)
end
function H.crescent(from, dir, speed, life)
	Sfx.play("bolt", from, 0.7)
	local h = part(Vector3.one * 0.1, CFrame.new(from), WHITE)
	h.Transparency = 1
	local function pt(x, z, a) local q = Instance.new("Attachment") q.CFrame = CFrame.new(x, 0, z) * CFrame.Angles(0, a, 0) q.Parent = h return q end
	local A, M, B = pt(-5, 3, 0.9), pt(0, 0, 0), pt(5, 3, -0.9)
	for i, pr in { { A, M }, { M, B } } do
		for k = 1, 2 do
			local b = Instance.new("Beam")
			b.Attachment0, b.Attachment1, b.FaceCamera, b.Segments, b.CurveSize0, b.CurveSize1 = pr[1], pr[2], true, 12, 2.4, -2.4
			local w = k == 1 and 3 or 1.3
			b.Width0, b.Width1 = i == 1 and 0 or w, i == 1 and w or 0
			b.LightEmission, b.Brightness, b.Color, b.Transparency = 1, 3, CS(k == 1 and rgb(90, 160, 255) or WHITE), N(k == 1 and 0.3 or 0)
			b.Parent = h
		end
	end
	local last = 0
	fly(h, from, dir, speed, life, function(x, t)
		if t - last > 0.05 then last = t bolt(x.Position - dir * 2, x.Position - dir * 8 + Vector3.new(math.random() * 6 - 3, math.random() * 4 - 2, math.random() * 6 - 3), rgb(110, 180, 255), 0.2, 0.15) end
	end)
end
function H.stance(m, time)
	local r = rootOf(m)
	if not r then return end
	Sfx.play("draw", r.Position, 0.8)
	follow(r, time, 0.09, function()
		local a = math.random() * 6.28
		bolt(r.Position + Vector3.new(math.cos(a) * 3, -2, math.sin(a) * 3), r.Position + Vector3.new(math.cos(a + 1) * 2.4, 2.5, math.sin(a + 1) * 2.4), rgb(130, 190, 255), 0.14, 0.12)
	end)
end
function H.domain(c, radius, time)
	local g = ground(c) or c
	Sfx.play("draw", c, 1) Sfx.play("thunder", c, 0.5)
	local d = part(Vector3.new(0.2, radius * 2, radius * 2), CFrame.new(g + Vector3.new(0, 0.15, 0)) * CFrame.Angles(0, 0, math.pi / 2), rgb(40, 60, 150), Enum.Material.Neon, Enum.PartType.Cylinder)
	d.Transparency = 0.55
	kill(d, time)
	shock(g, rgb(130, 190, 255), radius * 2.5)
	local t0 = os.clock()
	task.spawn(function()
		while os.clock() - t0 < time - 0.2 do
			local p = c + Vector3.new(math.random() * 2 - 1, math.random() * 0.4, math.random() * 2 - 1) * radius * 0.8
			local s = part(Vector3.new(0.14, 0.14, 4), CFrame.new(p) * CFrame.Angles(math.random() * 2 - 1, math.random() * 6.28, 0), rgb(210, 232, 255))
			tween(s, 0.14, { Size = Vector3.new(0.02, 0.02, 24), Transparency = 0.5 }) kill(s, 0.14)
			task.wait(0.025)
		end
	end)
end
function H.cutmark(p) glow(p, rgb(160, 210, 255), 5, 0.12) Sfx.play("blade", p, 0.4, 1.4) end
function H.thunder(c, radius)
	local g = ground(c) or c
	Sfx.play("thunder", c, 1.4) Sfx.play("boom", c, 0.9, 1.2) Fx.shake(2.6, c) impact(rgb(170, 210, 255))
	for i = 1, 7 do
		local a = i / 6 * 6.28
		local p = i == 7 and g or g + Vector3.new(math.cos(a), 0, math.sin(a)) * radius * 0.6
		for _ = 1, 2 do bolt(p + Vector3.new(math.random() * 14 - 7, 60, math.random() * 14 - 7), p, rgb(120, 185, 255), i == 7 and 1.5 or 0.7, 0.35) end
		sparks(p, rgb(130, 195, 255), 14, 60)
	end
	ball(g, rgb(200, 226, 255), 3, radius, 0.35, 0.15) shock(g, rgb(160, 210, 255), radius * 3) rocks(g, radius * 0.6, 20)
end
local ICE = rgb(170, 232, 250)
Fx.ice = {} -- cristaux présents : le client efface ceux qui bouchent la vue
local function crystal(cf, h, w, stay, delay_)
	local p = part(Vector3.new(w, h, w), cf * CFrame.new(0, -h / 2, 0), ICE:Lerp(WHITE, math.random() * 0.4), Enum.Material.Glass)
	p.Transparency, p.Reflectance = 0.15, 0.15
	local core = part(Vector3.new(w * 0.45, h * 0.94, w * 0.45), p.CFrame, rgb(120, 215, 250))
	core.Transparency = 0.35
	table.insert(Fx.ice, p) table.insert(Fx.ice, core)
	task.delay(delay_ or 0, function()
		for _, x in { p, core } do tween(x, 0.16, { CFrame = cf * CFrame.new(0, h * 0.42, 0) }, Enum.EasingStyle.Back) end
		task.delay(stay, function() for _, x in { p, core } do tween(x, 0.35, { CFrame = cf * CFrame.new(0, -h * 0.6, 0) }, Enum.EasingStyle.Quad, Enum.EasingDirection.In) kill(x, 0.35) end end)
	end)
end
function H.lance(from, dir, speed, life)
	Sfx.play("freeze", from, 0.4, 1.5)
	local h = part(Vector3.new(0.7, 0.7, 4.6), CFrame.new(from), ICE, Enum.Material.Glass)
	h.Transparency = 0.1
	local a, b = Instance.new("Attachment"), Instance.new("Attachment")
	a.Position, b.Position, a.Parent, b.Parent = Vector3.new(0, 0.7, 2), Vector3.new(0, -0.7, 2), h, h
	local t = Instance.new("Trail")
	t.Attachment0, t.Attachment1, t.Lifetime, t.Color, t.LightEmission, t.Transparency, t.FaceCamera, t.Parent = a, b, 0.25, CS(ICE), 1, N(0.3, 1), true, h
	fly(h, from, dir, speed, life)
end
function H.icewall(cf, time)
	Sfx.play("freeze", cf.Position, 0.9) Sfx.play("shatter", cf.Position, 0.6, 0.8) Fx.shake(0.9, cf.Position)
	for i = -4, 4 do
		local h = 10 - math.abs(i) * 0.7 + math.random() * 2
		crystal(cf * CFrame.new(i * 1.8, 0, math.random() * 0.8 - 0.4) * CFrame.Angles(math.rad(-8), math.random(), math.rad(-i * 4)), h, 2 + math.random() * 0.7, time - 0.4, math.abs(i) * 0.025)
	end
	smoke(cf.Position + Vector3.new(0, 1.5, 0), rgb(220, 244, 255), 14, 6, 22, 0.9)
end
function H.breath(m, dir)
	local r = rootOf(m)
	if not r then return end
	Sfx.play("freeze", r.Position, 1, 0.9)
	follow(r, 0.36, 0.03, function()
		local a = at(r.Position + dir * 1.6 + Vector3.new(0, 1.2, 0))
		a.WorldCFrame = CFrame.lookAt(a.WorldPosition, a.WorldPosition + dir)
		local o = { EmissionDirection = Enum.NormalId.Front, Speed = NR(38, 62), SpreadAngle = Vector2.new(17, 12), Lifetime = NR(0.25, 0.38), Rotation = NR(0, 360) }
		local e = emitter(a, "smoke_main.dds", rgb(206, 242, 255), o) e.Size, e.LightEmission = curve({ 0, 0.8 }, { 1, 6 }), 0.6 e.Transparency = curve({ 0, 0.4 }, { 1, 1 })
		local s = emitter(a, "sparkles_main.dds", WHITE, o) s.Size = N(0.5)
		e:Emit(4) s:Emit(5)
		kill(a, 0.6)
	end)
end
function H.freeze(m, time)
	local r = rootOf(m)
	if not r then return end
	Sfx.play("freeze", r.Position, 0.7)
	local list = {}
	for i = 1, 6 do
		local a = i / 6 * 6.28
		local p = part(Vector3.new(1.4, 3 + math.random() * 2.4, 1.2), r.CFrame * CFrame.new(math.cos(a) * 1.3, -1.4, math.sin(a) * 1.1) * CFrame.Angles(math.sin(a) * 0.22, a, -math.cos(a) * 0.22), ICE, Enum.Material.Glass)
		p.Transparency = 0.35
		list[i] = p
	end
	flash(m, ICE, time)
	local t0 = os.clock()
	task.spawn(function()
		while os.clock() - t0 < time and r.Parent and (m:GetAttribute("Frozen") or 0) > workspace:GetServerTimeNow() do task.wait() end
		for _, p in list do sparks(p.Position, ICE, 4, 26) p:Destroy() end
		if r.Parent then Sfx.play("shatter", r.Position, 0.5) end
	end)
end
function H.winter(c, radius, time)
	local g = ground(c) or c
	Sfx.play("freeze", c, 1.2, 0.7)
	local d = part(Vector3.new(0.16, 2, 2), CFrame.new(g + Vector3.new(0, 0.12, 0)) * CFrame.Angles(0, 0, math.pi / 2), rgb(206, 240, 252), Enum.Material.Ice, Enum.PartType.Cylinder)
	d.Transparency = 0.1
	tween(d, 0.5, { Size = Vector3.new(0.16, radius * 2, radius * 2) })
	task.delay(time, function() tween(d, 0.8, { Transparency = 1 }) end) kill(d, time + 0.8)
	for ring = 1, 3 do for i = 1, ring * 6 do
		local a = i / (ring * 6) * 6.28 + ring
		local p = g + Vector3.new(math.cos(a), 0, math.sin(a)) * radius * (0.28 * ring + 0.05)
		crystal(CFrame.lookAt(p, p + Vector3.new(math.cos(a), 0, math.sin(a))) * CFrame.Angles(math.rad(-20), 0, 0), 3 + ring * 1.3 + math.random() * 2, 1.2 + math.random(), time - 0.45 - ring * 0.1, 0.3 + ring * 0.08)
	end end
	burst(c + Vector3.new(0, 6, 0), "sparkles_main.dds", WHITE, 120, { Lifetime = NR(1, 1.8), Speed = NR(10, 40), SpreadAngle = Vector2.new(180, 180), Drag = 2, Size = N(0.35), Acceleration = Vector3.new(0, -6, 0) })
end
function H.shatter(c, radius)
	local g = ground(c) or c
	Sfx.play("shatter", c, 1.4, 0.8) Sfx.play("boom", c, 0.8, 1.3) Fx.shake(2.4, c) impact(rgb(200, 240, 255))
	ball(g, rgb(226, 248, 255), 3, radius, 0.4, 0.2) shock(g, ICE, radius * 3)
	for i = 1, 40 do
		local a = math.random() * 6.28
		local p = part(Vector3.new(0.6, 1.8, 0.5) * (0.6 + math.random()), CFrame.new(g + Vector3.new(math.cos(a), 0.1, math.sin(a)) * radius * math.random()) * CFrame.Angles(a, a, a), ICE, Enum.Material.Glass)
		tween(p, 0.8, { CFrame = p.CFrame * CFrame.Angles(4, 4, 0) + Vector3.new(math.cos(a) * 12, 10 + math.random() * 14, math.sin(a) * 12), Transparency = 1 }) kill(p, 0.8)
	end
	sparks(g + Vector3.new(0, 3, 0), ICE, 60, 90)
end
function H.smoke(p) smoke(p, rgb(44, 26, 66), 20, 7, 18, 0.9) glow(p, rgb(170, 84, 255), 8, 0.25) Sfx.play("dash", p, 0.6, 0.6) end
function H.claw(m, dir, i)
	local r = rootOf(m)
	if not r then return end
	for k = -1, 1 do
		arc(CFrame.lookAt(r.Position + Vector3.new(0, 0.5 + k * 0.9, 0), r.Position + dir + Vector3.new(0, 0.5 + k * 0.9, 0)) * CFrame.Angles(0, 0, math.rad(i % 2 == 0 and 32 or -32)), 5.4, 0.8, rgb(180, 90, 255), 0.2, 70)
	end
	Sfx.play("blade", r.Position, 0.5, 0.85)
end
function H.eclipse(c, radius, wait_, time)
	Sfx.play("thunder", c, 0.7, 0.5)
	local core = part(Vector3.one, CFrame.new(c), rgb(4, 0, 10), Enum.Material.SmoothPlastic, Enum.PartType.Ball)
	local halo = part(Vector3.one, CFrame.new(c), rgb(180, 90, 255), Enum.Material.ForceField, Enum.PartType.Ball)
	tween(core, wait_, { Size = Vector3.one * 10 }, Enum.EasingStyle.Back) tween(halo, wait_, { Size = Vector3.one * 14 }, Enum.EasingStyle.Back)
	kill(core, wait_ + time - 0.25) kill(halo, wait_ + time - 0.25)
	follow(core, wait_ + time - 0.3, 0.025, function()
		local a, y = math.random() * 6.28, math.random() * 1.2 - 0.5
		local d = Vector3.new(math.cos(a), y, math.sin(a)).Unit
		local s = part(Vector3.new(0.35, 0.35, 6), CFrame.lookAt(c + d * radius, c + Vector3.new(-d.Z, 0, d.X) * 8), math.random() < 0.3 and WHITE or rgb(170, 84, 255))
		tween(s, 0.32, { CFrame = CFrame.lookAt(c + d * 4, c), Size = Vector3.new(0.05, 0.05, 3) }, Enum.EasingStyle.Quad, Enum.EasingDirection.In) kill(s, 0.32)
	end)
end
function H.implode(c, radius)
	Sfx.play("boom", c, 1.4, 0.6) Fx.shake(2.6, c) impact(rgb(190, 110, 255))
	ball(c, rgb(24, 6, 44), 5, radius, 0.5, 0) ball(c, rgb(190, 100, 255), 3, radius * 1.2, 0.6, 0.35)
	local g = ground(c)
	if g then shock(g, rgb(190, 110, 255), radius * 3.2, 0.6) rocks(g, radius * 0.6, 20, rgb(70, 54, 92)) end
	sparks(c, rgb(190, 110, 255), 60, 100)
end

-- La nature frappe : une version par saison ------------------------------------
Fx.nature = {
	Homura = function(g, radius) H.pillar(g, radius) end,
	Shiden = function(g, radius)
		for i = 1, 3 do bolt(g + Vector3.new(math.random(-8, 8), 70, math.random(-8, 8)), g, rgb(140, 190, 255), 1.5 - i * 0.35, 0.3) end
		glow(g + Vector3.new(0, 2, 0), rgb(190, 215, 255), radius * 2.4, 0.25) shock(g, rgb(140, 190, 255), radius * 2.6)
		sparks(g + Vector3.new(0, 1, 0), rgb(150, 200, 255), 26, 60) rocks(g, radius * 0.5, 9)
		Sfx.play("thunder", g, 0.8, 1.2) Fx.shake(1, g)
	end,
	Setsu = function(g, radius)
		for i = 1, 11 do
			local a, d = i * 2.4, radius * 0.86 * math.sqrt(i / 11)
			local out = Vector3.new(math.cos(a), 0, math.sin(a))
			crystal(CFrame.new(g + out * d) * CFrame.Angles(out.Z * 0.35, 0, -out.X * 0.35), 7 - d * 0.55, 1.5 - d * 0.08, 0.7, i * 0.012)
		end
		shock(g, rgb(190, 240, 255), radius * 2.6) sparks(g + Vector3.new(0, 1, 0), rgb(190, 240, 255), 22, 44)
		Sfx.play("freeze", g, 0.8) Fx.shake(0.8, g)
	end,
	Kage = function(g, radius)
		local c = g + Vector3.new(0, 2.5, 0)
		ball(c, rgb(24, 6, 44), radius, 0.4, 0.45, 0.05) ball(c, rgb(180, 90, 255), radius * 1.15, 0.4, 0.4, 0.55)
		shock(g, rgb(180, 100, 255), radius * 2.6) sparks(c, rgb(180, 100, 255), 26, 50)
		Sfx.play("boom", g, 0.7, 0.8) Fx.shake(0.9, g)
	end,
}

-- États continus : aura d'Éveil, invisibilité, bouclier de garde ------------------
function Fx.attach(m)
	local root = m:WaitForChild("HumanoidRootPart", 10)
	if not root then return end
	local c, l = hue(m)
	local shield
	local ink = Instance.new("Highlight") -- contour à l'encre, comme sur une estampe
	ink.Adornee, ink.OutlineColor, ink.OutlineTransparency, ink.FillTransparency, ink.DepthMode, ink.Parent = m, U.ink, 0.1, 1, Enum.HighlightDepthMode.Occluded, box
	inked[m] = ink
	m.Destroying:Once(function() inked[m] = nil ink:Destroy() if shield then shield:Destroy() end end)
	if m:GetAttribute("Dummy") then -- rouge : le combo tient ; vert : il est tombé
		local c
		c = RunService.Heartbeat:Connect(function()
			if not m.Parent then c:Disconnect() return end
			local t = workspace:GetServerTimeNow()
			local held = (m:GetAttribute("Stun") or 0) > t and (m:GetAttribute("Down") or 0) < t
			ink.OutlineColor, ink.OutlineTransparency = held and rgb(255, 60, 60) or rgb(110, 235, 140), 0
		end)
	end
	local aura = Instance.new("Attachment") aura.Position, aura.Parent = Vector3.new(0, -2, 0), root
	local e1 = emitter(aura, "fire_main.dds", CS(l, c), { Rate = 34, Lifetime = NR(0.4, 0.8), Speed = NR(5, 10), SpreadAngle = Vector2.new(28, 28), Size = curve({ 0, 2.6 }, { 1, 0.4 }), Rotation = NR(0, 360), RotSpeed = NR(-90, 90), Transparency = curve({ 0, 0.55 }, { 1, 1 }) })
	local e2 = emitter(aura, "sparkles_main.dds", l, { Rate = 22, Lifetime = NR(0.5, 1), Speed = NR(6, 14), SpreadAngle = Vector2.new(50, 50), Size = curve({ 0, 0.5 }, { 1, 0 }) })
	local light = Instance.new("PointLight") light.Color, light.Range, light.Brightness, light.Enabled, light.Parent = c, 14, 1.1, false, root
	local awake
	function awake()
		local wait_ = (m:GetAttribute("Scene") or 0) - workspace:GetServerTimeNow()
		if wait_ > 0 then task.delay(wait_ - 1.2, awake) if wait_ > 1.25 then return end end -- l'aura s'allume à l'explosion, pas pendant le gros plan
		local on = (m:GetAttribute("Awake") or 0) > workspace:GetServerTimeNow()
		e1.Enabled, e2.Enabled, light.Enabled = on, on, on
		if on then task.delay(m:GetAttribute("Awake") - workspace:GetServerTimeNow() + 0.05, awake) end
	end
	m:GetAttributeChangedSignal("Awake"):Connect(awake)
	awake()
	m:GetAttributeChangedSignal("Blocking"):Connect(function()
		if shield then shield:Destroy() shield = nil end
		if m:GetAttribute("Blocking") then
			shield = Instance.new("Part")
			shield.Size, shield.Material, shield.Color, shield.Transparency = Vector3.new(4.4, 5.4, 0.4), Enum.Material.ForceField, c, 0.2
			shield.CanCollide, shield.CanQuery, shield.Massless, shield.CastShadow = false, false, true, false
			local w = Instance.new("Weld") w.Part0, w.Part1, w.C0, w.Parent = root, shield, CFrame.new(0, -0.1, -2), shield
			shield.Parent = box -- hors du modèle, sinon le contour à l'encre l'entoure
		end
	end)
	m:GetAttributeChangedSignal("Veil"):Connect(function()
		local on = m:GetAttribute("Veil") ~= nil
		ink.Enabled = not on
		local to = on and (m == me.Character and 0.65 or 0.94) or 0
		for _, p in m:GetDescendants() do
			if p:IsA("BasePart") and p.Transparency < 1 and p.Name ~= "HumanoidRootPart" then
				tween(p, 0.2, { LocalTransparencyModifier = to })
			elseif p:IsA("SurfaceGui") and not m:FindFirstChild("Dessin") then p.Enabled = not on end
		end
	end)
end
return Fx
