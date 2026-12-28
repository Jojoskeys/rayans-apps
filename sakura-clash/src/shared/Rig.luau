-- Fabrique un combattant : corps R15 officiel, coiffure officielle, tenue taillée pièce par pièce.
local Players = game:GetService("Players")
local Config = require(script.Parent.Config)
local Rig = {}

local rgb = Color3.fromRGB
local Look = {
	Homura = { skin = rgb(236, 184, 146), hair = "12819214", top = rgb(196, 40, 32), trim = rgb(255, 196, 88), pants = rgb(36, 26, 32), under = rgb(28, 22, 28), boots = rgb(70, 26, 22), eye = rgb(255, 120, 30) },
	Shiden = { skin = rgb(244, 208, 180), hair = "12228927", top = rgb(34, 44, 104), trim = rgb(236, 226, 190), pants = rgb(226, 230, 240), under = rgb(236, 240, 250), boots = rgb(26, 30, 62), eye = rgb(60, 140, 255) },
	Setsu = { skin = rgb(250, 222, 206), hair = "2588168421", top = rgb(232, 244, 252), trim = rgb(96, 190, 226), pants = rgb(64, 112, 168), under = rgb(120, 196, 226), boots = rgb(230, 242, 250), eye = rgb(60, 200, 230) },
	Kage = { skin = rgb(224, 190, 176), hair = "398672920", top = rgb(26, 20, 38), trim = rgb(158, 84, 240), pants = rgb(20, 16, 28), under = rgb(52, 34, 78), boots = rgb(40, 28, 58), eye = rgb(190, 90, 255) },
	Dummy = { skin = rgb(222, 190, 132), top = rgb(176, 136, 82), trim = rgb(196, 50, 40), pants = rgb(150, 112, 66), under = rgb(196, 156, 98), boots = rgb(110, 80, 48), eye = rgb(40, 28, 20) },
}

local function weld(limb: BasePart, size: Vector3, cf: CFrame, color: Color3, material: Enum.Material?, class: string?): BasePart
	local p = Instance.new(class or "Part") :: BasePart
	p.Name = "Wear"
	p.Size = size
	p.Color = color
	p.Material = material or Enum.Material.SmoothPlastic
	p.TopSurface, p.BottomSurface = Enum.SurfaceType.Smooth, Enum.SurfaceType.Smooth
	p.CanCollide, p.CanQuery, p.CanTouch, p.Massless = false, false, false, true
	p.CFrame = limb.CFrame * cf
	local w = Instance.new("WeldConstraint")
	w.Part0, w.Part1, w.Parent = limb, p, p
	p.Parent = limb.Parent
	return p
end

local function face(head: BasePart, look, id: string)
	local p = weld(head, Vector3.new(1.12, 1.12, 0.05), CFrame.new(0, 0, -head.Size.Z / 2 - 0.035), look.skin)
	p.Transparency = 1
	p.Name = "Face"
	local g = Instance.new("SurfaceGui")
	g.Face, g.CanvasSize, g.LightInfluence, g.SizingMode = Enum.NormalId.Front, Vector2.new(200, 200), 1, Enum.SurfaceGuiSizingMode.FixedSize
	g.Parent = p
	local function box(x, y, w, h, c, rot, round, parent)
		local f = Instance.new("Frame")
		f.AnchorPoint = Vector2.new(0.5, 0.5)
		f.Position, f.Size = UDim2.fromOffset(x, y), UDim2.fromOffset(w, h)
		f.BackgroundColor3, f.BorderSizePixel, f.Rotation = c, 0, rot or 0
		if round then
			local u = Instance.new("UICorner")
			u.CornerRadius = UDim.new(round, 0)
			u.Parent = f
		end
		f.Parent = parent or g
		return f
	end
	local ink = rgb(24, 16, 22)
	for _, s in { -1, 1 } do
		local x = 100 + s * 38
		box(x, 108, 34, 40, Color3.new(1, 1, 1), 0, 0.3)
		box(x - s * 2, 109, 22, 36, look.eye, 0, 0.45)
		box(x - s * 2, 112, 11, 20, ink, 0, 0.5)
		box(x - s * 7, 99, 9, 10, Color3.new(1, 1, 1), 0, 0.5)
		box(x + s * 2, 88, 42, 8, ink, s * 7, 0.4) -- paupière
		box(x + s * 1, 70, 40, 7, ink, s * (id == "Setsu" and 4 or -14), 0.4) -- sourcil
	end
	if id == "Kage" then
		box(100, 158, 200, 72, look.top, 0, 0) -- masque
		box(100, 124, 200, 5, look.trim, 0, 0)
	else
		box(100, 156, id == "Homura" and 34 or 20, 5, ink, id == "Homura" and -5 or 0, 0.5)
	end
	if id == "Homura" then box(146, 130, 5, 34, rgb(176, 74, 58), 24, 0.5) end
end

local function kanji(part: BasePart, face_: Enum.NormalId, text: string, color: Color3)
	local g = Instance.new("SurfaceGui")
	g.Face, g.CanvasSize, g.SizingMode = face_, Vector2.new(200, 200), Enum.SurfaceGuiSizingMode.FixedSize
	local t = Instance.new("TextLabel")
	t.Size, t.BackgroundTransparency, t.Text, t.TextColor3, t.TextScaled = UDim2.fromScale(1, 1), 1, text, color, true
	t.Font = Enum.Font.GothamBlack
	t.Parent = g
	g.Parent = part
end

local function katana(hand: BasePart, len: number, color: Color3, glow: Color3)
	local grip = CFrame.new(0, -0.05, 0) * CFrame.Angles(math.rad(-90), 0, 0)
	weld(hand, Vector3.new(0.2, 1.1, 0.26), grip * CFrame.new(0, 0.1, 0), rgb(24, 22, 34))
	weld(hand, Vector3.new(0.5, 0.1, 0.62), grip * CFrame.new(0, 0.68, 0), rgb(226, 186, 92), Enum.Material.Metal)
	local blade = weld(hand, Vector3.new(0.1, len, 0.3), grip * CFrame.new(0, 0.7 + len / 2, 0), color, Enum.Material.Metal)
	blade.Reflectance = 0.15
	weld(hand, Vector3.new(0.12, len, 0.07), grip * CFrame.new(0, 0.7 + len / 2, 0.16), glow, Enum.Material.Neon)
	blade.Name = "Blade"
	local a, b = Instance.new("Attachment"), Instance.new("Attachment")
	a.Position, b.Position = Vector3.new(0, -len * 0.35, 0), Vector3.new(0, len / 2, 0)
	a.Name, b.Name = "TrailA", "TrailB"
	a.Parent, b.Parent = blade, blade
end

local function dress(m: Model, id: string)
	local L = Look[id]
	local info = Config.Roster[id]
	local up, low = m.UpperTorso, m.LowerTorso
	local function limbs(name, fn) fn(m["Left" .. name], -1) fn(m["Right" .. name], 1) end
	local coat = weld(up, Vector3.new(2.06, 1.52, 1.14), CFrame.new(0, 0.05, 0), L.top)
	weld(up, Vector3.new(0.72, 1.3, 0.1), CFrame.new(0, 0.14, -0.55), L.under) -- plastron
	for _, s in { -1, 1 } do -- revers croisés
		weld(up, Vector3.new(0.2, 1.55, 0.1), CFrame.new(s * 0.34, 0.08, -0.6) * CFrame.Angles(0, 0, math.rad(s * -20)), L.trim)
	end
	weld(low, Vector3.new(2.12, 0.42, 1.2), CFrame.new(0, 0.2, 0), L.trim) -- ceinture
	weld(low, Vector3.new(0.5, 0.5, 0.16), CFrame.new(0, 0.2, -0.64), L.top)
	if id ~= "Dummy" then
		-- pans du manteau
		weld(low, Vector3.new(1.9, 1.7, 0.1), CFrame.new(0, -0.7, 0.62) * CFrame.Angles(math.rad(10), 0, 0), L.top)
		weld(low, Vector3.new(1.94, 0.12, 0.12), CFrame.new(0, -1.52, 0.77) * CFrame.Angles(math.rad(10), 0, 0), L.trim)
		for _, s in { -1, 1 } do
			weld(low, Vector3.new(0.1, 1.5, 0.9), CFrame.new(s * 1.12, -0.62, 0.1) * CFrame.Angles(0, 0, math.rad(s * 7)), L.top)
		end
		kanji(coat, Enum.NormalId.Back, info.kanji, L.trim)
	end
	limbs("UpperLeg", function(p) weld(p, Vector3.new(1.08, 1.3, 1.08), CFrame.new(0, 0.05, 0), L.pants) end)
	limbs("LowerLeg", function(p)
		weld(p, Vector3.new(1.12, 0.8, 1.1), CFrame.new(0, 0.32, 0), L.pants)
		weld(p, Vector3.new(1.06, 0.62, 1.06), CFrame.new(0, -0.35, 0), L.boots, Enum.Material.Leather)
		weld(p, Vector3.new(1.12, 0.12, 1.12), CFrame.new(0, -0.06, 0), L.trim)
	end)
	limbs("Foot", function(p) weld(p, Vector3.new(1.06, 0.34, 1.16), CFrame.new(0, 0, -0.04), L.boots, Enum.Material.Leather) end)
	limbs("UpperArm", function(p)
		if id == "Homura" then -- bras nus, épaule protégée
			weld(p, Vector3.new(1.12, 0.5, 1.12), CFrame.new(0, 0.36, 0), L.top)
			weld(p, Vector3.new(1.16, 0.1, 1.16), CFrame.new(0, 0.1, 0), L.trim)
		else
			weld(p, Vector3.new(1.08, 1.2, 1.08), CFrame.new(0, 0.02, 0), L.top)
		end
	end)
	limbs("LowerArm", function(p)
		if id == "Homura" then
			weld(p, Vector3.new(1.1, 0.7, 1.1), CFrame.new(0, -0.18, 0), rgb(236, 222, 200)) -- bandages
			weld(p, Vector3.new(1.13, 0.1, 1.13), CFrame.new(0, 0.1, 0) * CFrame.Angles(0, 0, 0.12), L.top)
		elseif id == "Kage" or id == "Dummy" then
			weld(p, Vector3.new(1.1, 0.95, 1.1), CFrame.new(0, -0.05, 0), L.under)
			weld(p, Vector3.new(1.14, 0.12, 1.14), CFrame.new(0, 0.3, 0), L.trim)
		else -- manches larges
			weld(p, Vector3.new(1.3, 0.95, 1.42), CFrame.new(0, 0.0, 0.1), L.top)
			weld(p, Vector3.new(1.34, 0.12, 1.46), CFrame.new(0, -0.46, 0.1), L.trim)
		end
	end)
	limbs("Hand", function(p)
		p.Size *= Vector3.new(0.8, 1.1, 0.8) -- mains plus fines que les manches
		if id == "Homura" then weld(p, Vector3.new(0.88, 0.46, 0.92), CFrame.new(), L.dark or rgb(54, 24, 24), Enum.Material.Leather) end
		if id == "Kage" then weld(p, Vector3.new(0.86, 0.4, 0.9), CFrame.new(), rgb(20, 16, 28)) end
	end)
	-- signes distinctifs
	if id == "Homura" then
		weld(m.Head, Vector3.new(1.26, 0.2, 1.26), CFrame.new(0, 0.3, 0), rgb(190, 34, 30)) -- bandeau
		for i, s in { -1, 1 } do
			weld(m.Head, Vector3.new(0.18, 1.3 + i * 0.2, 0.05), CFrame.new(s * 0.16, -0.32, 0.86) * CFrame.Angles(math.rad(-24), 0, math.rad(s * 9)), rgb(190, 34, 30))
		end
	elseif id == "Shiden" then
		katana(m.RightHand, 3.4, rgb(226, 234, 246), info.color)
		weld(low, Vector3.new(0.24, 3, 0.36), CFrame.new(-1.24, 0.1, 0.5) * CFrame.Angles(math.rad(58), 0, 0), rgb(20, 24, 54), Enum.Material.SmoothPlastic)
	elseif id == "Setsu" then
		for _, s in { -1, 1 } do -- écharpe flottante
			weld(up, Vector3.new(0.4, 2.7, 0.06), CFrame.new(s * 0.62, -0.7, 0.86) * CFrame.Angles(math.rad(16), 0, math.rad(s * 10)), L.trim).Transparency = 0.2
		end
		weld(up, Vector3.new(1.5, 0.36, 1.34), CFrame.new(0, 0.84, 0), L.trim)
	elseif id == "Kage" then
		katana(m.RightHand, 1.7, rgb(70, 60, 92), info.color)
		katana(m.LeftHand, 1.7, rgb(70, 60, 92), info.color)
		weld(up, Vector3.new(1.6, 0.5, 1.36), CFrame.new(0, 0.82, 0), L.under)
		weld(up, Vector3.new(0.5, 2.3, 0.08), CFrame.new(0.5, -0.4, 0.92) * CFrame.Angles(math.rad(20), 0, math.rad(8)), L.under)
	else
		weld(m.Head, Vector3.new(2.6, 0.12, 2.6), CFrame.new(0, 0.5, 0), rgb(206, 168, 96))
		weld(m.Head, Vector3.new(1.5, 0.5, 1.5), CFrame.new(0, 0.78, 0), rgb(196, 156, 84))
		kanji(coat, Enum.NormalId.Front, "的", L.trim)
	end
	face(m.Head, L, id)
end

local cache = {}

local function base(id: string): Model
	local L = Look[id]
	local d = Instance.new("HumanoidDescription")
	if L.hair then d.HairAccessory = L.hair end
	for _, k in { "HeadColor", "TorsoColor", "LeftArmColor", "RightArmColor", "LeftLegColor", "RightLegColor" } do (d :: any)[k] = L.skin end
	local ok, m = false, nil
	for try = 1, 3 do -- la coiffure vient du réseau : sans elle, on joue quand même
		ok, m = pcall(function() return Players:CreateHumanoidModelFromDescriptionAsync(d, Enum.HumanoidRigType.R15) end)
		if ok then break end
		if try == 2 then d.HairAccessory = "" end
	end
	assert(ok, m)
	for _, x in m:GetDescendants() do
		if x:IsA("LocalScript") or x:IsA("Script") or x:IsA("Animator") or x:IsA("Decal") and x.Parent.Name == "Head" then x:Destroy() end
	end
	m.Head.TextureID = "" -- le visage par défaut dépassait sous le nôtre
	dress(m, id)
	for _, x in m:GetDescendants() do
		if x:IsA("BasePart") then x.CollisionGroup = "Limb" x.CanQuery = false x.CanTouch = false end
	end
	local root = m.HumanoidRootPart
	root.CollisionGroup = "Body"
	local body = weld(root, Vector3.new(2, 3.4, 2), CFrame.new(0, -0.4, 0), L.skin) -- seul volume qui touche le décor
	body.Name, body.Transparency, body.CanCollide, body.CollisionGroup = "Body", 1, true, "Body"
	body.CustomPhysicalProperties = PhysicalProperties.new(0.7, 0, 0, 100, 1)
	local h = m.Humanoid
	h.BreakJointsOnDeath, h.RequiresNeck = false, false
	h.DisplayDistanceType, h.HealthDisplayType = Enum.HumanoidDisplayDistanceType.None, Enum.HumanoidHealthDisplayType.AlwaysOff
	h.MaxHealth, h.Health = Config.MaxHealth, Config.MaxHealth
	h.UseJumpPower, h.JumpPower, h.WalkSpeed = true, 54, Config.WalkSpeed
	m:SetAttribute("Fighter", id)
	return m
end

function Rig.make(id: string): Model
	if not cache[id] then cache[id] = base(id) end
	return cache[id]:Clone()
end

return Rig
