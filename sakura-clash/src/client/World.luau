-- Le monde change de saison : dalles, cerisiers, ciel et météo basculent en une vague qui part du centre.
-- Tout est local : le serveur dit seulement quelle saison règne.
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local Lighting = game:GetService("Lighting")
local Players = game:GetService("Players")
local Config = require(game:GetService("ReplicatedStorage").Shared.Config)
local Sfx = require(script.Parent.Sfx)
local Fx = require(script.Parent.Fx)
local W = {}
local me = Players.LocalPlayer
local rgb, M, N, NR = Color3.fromRGB, Enum.Material, NumberSequence.new, NumberRange.new
local TEX = "rbxasset://textures/particles/"
local V = Vector3.new
local fadeInOut = N({ NumberSequenceKeypoint.new(0, 1), NumberSequenceKeypoint.new(0.1, 0.1), NumberSequenceKeypoint.new(0.85, 0.2), NumberSequenceKeypoint.new(1, 1) })

-- light : Lighting · air : Atmosphere · grade : étalonnage · tile : dalles · leaf : feuillages · wind : particules
local LOOK = {
	Homura = {
		light = { Brightness = 3, ExposureCompensation = 0.3, Ambient = rgb(132, 96, 92), OutdoorAmbient = rgb(176, 132, 116), ColorShift_Top = rgb(255, 178, 120) },
		air = { Density = 0.3, Color = rgb(255, 172, 120), Decay = rgb(176, 72, 56), Haze = 1.5, Glare = 0.5 },
		grade = { TintColor = rgb(255, 242, 230), Saturation = 0.1, Contrast = 0.1 },
		cloud = { Cover = 0.62, Density = 0.5, Color = rgb(255, 150, 110) },
		tile = rgb(176, 136, 116), alt = rgb(128, 84, 74), altMat = M.Slate, altShare = 0.22, mat = M.Slate, shine = 0,
		leaf = V(1.35, 0.66, 0.34), flower = rgb(255, 130, 50), petal = rgb(255, 150, 70), grass = rgb(128, 100, 56), water = rgb(110, 60, 70),
		wind = { tex = "sparkles_main.dds", color = rgb(255, 150, 60), size = 0.34, rate = 60, life = NR(3, 5), speed = NR(1, 4), accel = V(1.5, 3.4, 1), glow = 1, low = true },
	},
	Shiden = {
		light = { Brightness = 2.1, ExposureCompensation = 0.45, Ambient = rgb(104, 114, 150), OutdoorAmbient = rgb(136, 148, 188), ColorShift_Top = rgb(150, 180, 255) },
		air = { Density = 0.4, Color = rgb(128, 146, 204), Decay = rgb(48, 56, 104), Haze = 2.4, Glare = 0 },
		grade = { TintColor = rgb(222, 232, 255), Saturation = 0.04, Contrast = 0.16 },
		cloud = { Cover = 0.95, Density = 0.9, Color = rgb(92, 102, 146) },
		tile = rgb(136, 146, 180), alt = rgb(104, 114, 152), altMat = M.Slate, altShare = 0.3, mat = M.Slate, shine = 0.2,
		leaf = V(0.62, 0.78, 1.5), flower = rgb(120, 180, 255), petal = rgb(150, 190, 255), grass = rgb(70, 104, 96), water = rgb(38, 54, 96),
		wind = { tex = "sparkles_main.dds", color = rgb(206, 224, 255), size = 1.1, rate = 320, life = NR(0.45, 0.6), speed = NR(62, 74), accel = V(0, 0, 0), glow = 0.6, squash = -3, alpha = 0.3 },
	},
	Setsu = {
		light = { Brightness = 2.3, ExposureCompensation = 0.02, Ambient = rgb(116, 128, 152), OutdoorAmbient = rgb(150, 164, 190), ColorShift_Top = rgb(214, 232, 255) },
		air = { Density = 0.4, Color = rgb(208, 226, 246), Decay = rgb(124, 146, 190), Haze = 2.6, Glare = 0.2 },
		grade = { TintColor = rgb(236, 246, 255), Saturation = 0, Contrast = 0.12 },
		cloud = { Cover = 0.8, Density = 0.6, Color = rgb(222, 232, 246) },
		tile = rgb(206, 220, 236), alt = rgb(150, 206, 236), altMat = M.Ice, altShare = 0.18, mat = M.Snow, shine = 0,
		leaf = V(1.08, 1.38, 1.34), flower = rgb(140, 220, 245), petal = rgb(240, 250, 255), grass = rgb(214, 224, 236), water = rgb(120, 164, 196),
		wind = { tex = "sparkles_main.dds", color = rgb(255, 255, 255), size = 0.3, rate = 130, life = NR(5, 7), speed = NR(3, 6), accel = V(1.4, -0.5, 0.8), glow = 0.2 },
	},
	Kage = {
		light = { Brightness = 1.7, ExposureCompensation = 0.55, Ambient = rgb(118, 100, 152), OutdoorAmbient = rgb(138, 116, 176), ColorShift_Top = rgb(196, 140, 255) },
		air = { Density = 0.42, Color = rgb(96, 60, 146), Decay = rgb(40, 20, 76), Haze = 2.4, Glare = 0 },
		grade = { TintColor = rgb(234, 220, 255), Saturation = 0.1, Contrast = 0.15 },
		cloud = { Cover = 0.7, Density = 0.8, Color = rgb(74, 50, 108) },
		tile = rgb(132, 118, 164), alt = rgb(98, 80, 136), altMat = M.Slate, altShare = 0.22, mat = M.Slate, shine = 0.05,
		leaf = V(0.62, 0.4, 1.35), flower = rgb(170, 90, 255), petal = rgb(190, 120, 255), grass = rgb(66, 62, 92), water = rgb(40, 28, 72),
		wind = { tex = "sparkles_main.dds", color = rgb(190, 120, 255), size = 0.36, rate = 44, life = NR(5, 7), speed = NR(0.5, 2), accel = V(-0.6, 0.9, 0.6), glow = 1, low = true },
	},
}
local SPRING = { leaf = Vector3.one, wind = { tex = "sparkles_main.dds", color = rgb(255, 184, 210), size = 0.26, rate = 26, life = NR(8, 11), speed = NR(1, 3), accel = V(1.6, -0.5, 0.9), glow = 0 } }

local tiles, petals, leaves, wave = {}, {}, {}, nil
local air, grade, cloud, wind, eclipse
local function tween(o, t, p) TweenService:Create(o, TweenInfo.new(t, Enum.EasingStyle.Sine), p):Play() end
local function take(o, keys) local r = {} for k in keys do r[k] = o[k] end return r end

local function paint(d, s)
	local p = d.p
	if d.base then p.Color = s.tile and s.tile:Lerp(Color3.new(), 0.3) or d.color return end
	if d.flower then p.Color = s.flower or d.color return end
	if not s.tile then p.Color, p.Material, p.Reflectance = d.color, d.mat, 0 return end
	local alt = d.roll < s.altShare
	local c = alt and s.alt or s.tile
	p.Color = alt and c or Color3.new(math.min(1, c.R * d.shade), math.min(1, c.G * d.shade), math.min(1, c.B * d.shade))
	p.Material, p.Reflectance = alt and s.altMat or s.mat, s.shine
end

local function blow(w)
	wind.Texture, wind.Color, wind.Size, wind.Rate = TEX .. w.tex, ColorSequence.new(w.color), N(w.size), w.rate
	wind.Lifetime, wind.Speed, wind.Acceleration, wind.LightEmission, wind.LightInfluence = w.life, w.speed, w.accel, w.glow, 1 - w.glow
	wind.Squash = N(w.squash or 0)
	wind.Orientation = w.squash and Enum.ParticleOrientation.VelocityParallel or Enum.ParticleOrientation.FacingCamera
	wind.SpreadAngle = w.squash and Vector2.new(3, 3) or Vector2.new(40, 40)
	wind.RotSpeed = w.squash and NR(0) or NR(-90, 90)
	wind.Transparency = w.alpha and N(w.alpha) or fadeInOut
	W.low = w.low
	wind:Clear()
end

local current = false
-- anime = la vague part du centre ; sinon tout change d'un coup (changement de lieu, derrière un fondu)
local function apply(id, anime)
	if id == current then return end
	current = id
	local s = id and LOOK[id] or SPRING
	local t = anime and 1.1 or 0.01
	tween(Lighting, t, s.light) tween(air, t, s.air) tween(grade, t, s.grade) tween(cloud, t, s.cloud)
	for _, m in leaves do tween(m, t, { VertexColor = s.leaf }) end
	for _, e in petals do e.Color = ColorSequence.new(s.petal) end
	local T = workspace.Terrain
	T:SetMaterialColor(M.Grass, s.grass)
	tween(T, t, { WaterColor = s.water })
	blow(s.wind)
	eclipse.Enabled = id == "Kage"
	if id == "Kage" then -- le soleil noir grandit quand le ciel est déjà sombre ; sur un ciel clair il paraîtrait gris
		eclipse.Size = UDim2.fromScale(anime and 0 or 84, anime and 0 or 84)
		if anime then TweenService:Create(eclipse, TweenInfo.new(0.8, Enum.EasingStyle.Back, Enum.EasingDirection.Out, 0, false, 1.5), { Size = UDim2.fromScale(84, 84) }):Play() end
	end
	if anime then wave = { s = s, r = 0, i = 1 }
	else wave = nil for _, d in tiles do paint(d, s) end end
end

local function wanted()
	local z = me:GetAttribute("Zone")
	if z == "menu" then return me:GetAttribute("Apercu") end
	if z == "arena" then return workspace:GetAttribute("Season") end
	return nil
end

-- couronne : un bandeau d'or à huit pointes et une colonne de lumière visible de loin
local crown = {}
local function wear(m)
	local h = m and m:FindFirstChild("Head")
	local on = h ~= nil and me:GetAttribute("Zone") == "arena"
	local t = os.clock()
	for i, p in crown do
		if i == #crown then
			p.Transparency = on and m ~= me.Character and 0.72 or 1
			if on then p.CFrame = CFrame.new(h.Position + V(0, 34, 0)) * CFrame.Angles(0, 0, math.pi / 2) end
		else
			p.Transparency = on and 0 or 1
			if on then
				local a = t * 0.9 + (i % 8) / 8 * math.pi * 2
				local y = 1.5 + math.sin(t * 2.4) * 0.06 + (i <= 8 and 0 or i % 2 == 0 and 0.42 or 0.32)
				p.CFrame = CFrame.new(h.Position + V(math.cos(a) * 0.78, y, math.sin(a) * 0.78)) * CFrame.Angles(0, -a, 0) * CFrame.Angles(0, 0, i <= 8 and 0 or math.rad(-10))
			end
		end
	end
end

function W.start()
	local map = workspace:WaitForChild("Map")
	air, grade = Lighting:WaitForChild("Atmosphere"), Lighting:WaitForChild("Grade")
	cloud = workspace.Terrain:WaitForChild("Clouds")
	local h = LOOK.Homura -- le printemps, c'est la carte telle que le serveur l'a construite
	SPRING.light, SPRING.air, SPRING.grade, SPRING.cloud = take(Lighting, h.light), take(air, h.air), take(grade, h.grade), take(cloud, h.cloud)
	SPRING.petal = rgb(255, 176, 204)
	SPRING.grass, SPRING.water = workspace.Terrain:GetMaterialColor(M.Grass), workspace.Terrain.WaterColor
	local rng = Random.new(7)
	for _, p in map:GetChildren() do
		if p.Name == "Socle" then table.insert(tiles, { p = p, d = 0, color = p.Color, base = true })
		elseif p.Name == "Dalle" or p.Name == "Fleur" then
			table.insert(tiles, { p = p, d = V(p.Position.X, 0, p.Position.Z).Magnitude, color = p.Color, mat = p.Material, flower = p.Name == "Fleur", shade = p.Color.G / 0.55, roll = rng:NextNumber() })
		end
	end
	table.sort(tiles, function(a, b) return a.d < b.d end)
	local grove = map:WaitForChild("Arbres")
	for _, e in grove:GetDescendants() do if e:IsA("ParticleEmitter") then table.insert(petals, e) elseif e:IsA("SpecialMesh") then table.insert(leaves, e) end end

	-- météo portée par la caméra
	local cam = workspace.CurrentCamera
	local host = Instance.new("Part")
	host.Name, host.Size, host.Transparency, host.Anchored, host.CanCollide, host.CanQuery, host.CanTouch = "Vent", V(90, 1, 90), 1, true, false, false, false
	wind = Instance.new("ParticleEmitter")
	wind.EmissionDirection = Enum.NormalId.Bottom
	wind.Parent = host
	host.Parent = workspace

	-- soleil noir de l'éclipse
	local far = Instance.new("Part")
	far.Name, far.Size, far.Transparency, far.Anchored, far.CanCollide, far.CanQuery, far.CanTouch = "Eclipse", Vector3.one, 1, true, false, false, false
	far.Parent = workspace
	eclipse = Instance.new("BillboardGui")
	eclipse.Size, eclipse.LightInfluence, eclipse.Enabled, eclipse.Adornee, eclipse.ResetOnSpawn = UDim2.fromScale(84, 84), 0, false, far, false
	for _, d in { { 1, rgb(150, 70, 255), 0.82 }, { 0.8, rgb(206, 140, 255), 0.55 }, { 0.68, rgb(255, 236, 255), 0 }, { 0.65, rgb(16, 8, 28), 0 } } do
		local f = Instance.new("Frame")
		f.AnchorPoint, f.Position, f.Size, f.BackgroundColor3, f.BackgroundTransparency, f.BorderSizePixel = Vector2.new(0.5, 0.5), UDim2.fromScale(0.5, 0.5), UDim2.fromScale(d[1], d[1]), d[2], d[3], 0
		local c = Instance.new("UICorner") c.CornerRadius, c.Parent = UDim.new(0.5, 0), f
		f.ZIndex = #eclipse:GetChildren() + 1
		f.Parent = eclipse
	end
	eclipse.Parent = me.PlayerGui

	local gold = rgb(255, 186, 48)
	for i = 1, 16 do
		crown[i] = Fx.part(i <= 8 and V(0.12, 0.24, 0.66) or V(0.1, i % 2 == 0 and 0.62 or 0.4, 0.2), CFrame.new(0, -50, 0), gold, M.SmoothPlastic)
		crown[i].Reflectance = 0.12
	end
	crown[17] = Fx.part(V(64, 1.1, 1.1), CFrame.new(0, -50, 0), rgb(255, 214, 120), M.Neon, Enum.PartType.Cylinder)
	for _, p in crown do p.Transparency = 1 end

	local king
	local function seek() king = nil for _, m in workspace.Fighters:GetChildren() do if m:GetAttribute("Crown") then king = m end end end
	RunService.PreRender:Connect(function(dt)
		local eye = cam.CFrame.Position
		host.CFrame = CFrame.new(eye + V(0, W.low and -9 or 18, 0))
		far.CFrame = CFrame.new(eye.X - 265, eye.Y + 62, eye.Z)
		if not king or not king.Parent or not king:GetAttribute("Crown") then seek() end
		wear(king)
		if wave then
			wave.r += dt * 62
			while tiles[wave.i] and tiles[wave.i].d <= wave.r do paint(tiles[wave.i], wave.s) wave.i += 1 end
			if not tiles[wave.i] then wave = nil end
		end
	end)
	local last = me:GetAttribute("Zone")
	local function update()
		local z = me:GetAttribute("Zone")
		apply(wanted(), z == last)
		last = z
	end
	me:GetAttributeChangedSignal("Zone"):Connect(update)
	me:GetAttributeChangedSignal("Apercu"):Connect(update)
	workspace:GetAttributeChangedSignal("Season"):Connect(update)
	blow(SPRING.wind)
	apply(wanted(), false)
end

-- Annonces au sol ------------------------------------------------------------
local COLOR = {}
for id, r in Config.Roster do COLOR[id] = r.color end
function Fx.on.omen(id, spots, radius, at)
	if me:GetAttribute("Zone") ~= "arena" then return end
	local left = math.max(0.1, at - workspace:GetServerTimeNow())
	local up = CFrame.Angles(0, 0, math.pi / 2)
	for _, g in spots do
		local rim = Fx.part(V(0.12, radius * 2, radius * 2), CFrame.new(g + V(0, 0.1, 0)) * up, COLOR[id], M.Neon, Enum.PartType.Cylinder)
		local dark = Fx.part(V(0.14, radius * 2 - 0.7, radius * 2 - 0.7), CFrame.new(g + V(0, 0.11, 0)) * up, rgb(24, 16, 30), M.SmoothPlastic, Enum.PartType.Cylinder)
		local fill = Fx.part(V(0.16, 0.5, 0.5), CFrame.new(g + V(0, 0.12, 0)) * up, COLOR[id], M.Neon, Enum.PartType.Cylinder)
		rim.Transparency, dark.Transparency, fill.Transparency = 0, 0.4, 0.62
		TweenService:Create(fill, TweenInfo.new(left, Enum.EasingStyle.Linear), { Size = V(0.16, radius * 2 - 0.7, radius * 2 - 0.7) }):Play()
		task.delay(left + 0.05, function() rim:Destroy() dark:Destroy() fill:Destroy() end)
		Sfx.play("click", g, 0.5, 0.5)
	end
end
function Fx.on.strike(id, spots, radius)
	if me:GetAttribute("Zone") ~= "arena" then return end
	for _, g in spots do Fx.nature[id](g, radius) end
end
return W
