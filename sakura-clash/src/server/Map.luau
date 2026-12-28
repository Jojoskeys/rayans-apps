-- La carte : île-sanctuaire au couchant, dojo d'entraînement, ponton du menu.
local AssetService = game:GetService("AssetService")
local Lighting = game:GetService("Lighting")
local Map = {}
Map.Dojo = Vector3.new(0, 0, 420)
Map.Stage = CFrame.lookAt(Vector3.new(230, 1.6, 0), Vector3.new(260, 1.6, 0)) -- les combattants du menu tournent le dos au soleil

local MESH = {} -- modèles 3D créés pour ce jeu
MESH.tree = { 76657043737753, 122172855407093, Vector3.new(27.44, 28, 28.09) }
MESH.shrine = { 95026140327240, 98141385280755, Vector3.new(26.16, 23.63, 26) }
MESH.lantern = { 121489868216987, 119791341120318, Vector3.new(3.4, 6.31, 3.11) }
MESH.pagoda = { 128572038520023, 104599759962360, Vector3.new(39.96, 69.65, 40) }
MESH.rock = { 74811196181825, 123910494861698, Vector3.new(9.12, 4.76, 9) }

local rgb = Color3.fromRGB
local M = Enum.Material
local rng = Random.new(142)
local root, grove
local function part(size, cf, color, mat, parent, shape)
	local p = Instance.new("Part")
	p.Anchored, p.Size, p.CFrame, p.Color, p.Material = true, size, cf, color, mat or M.SmoothPlastic
	p.TopSurface, p.BottomSurface = Enum.SurfaceType.Smooth, Enum.SurfaceType.Smooth
	if shape then p.Shape = shape end
	p.Parent = parent or root
	return p
end
local function ghost(p) p.CanCollide, p.CanQuery, p.CanTouch = false, false, false return p end

local templates = {}
local function mesh(kind, base: CFrame, scale: number, tint: Color3?)
	local d = MESH[kind]
	if templates[kind] == nil then
		templates[kind] = false
		for try = 1, 3 do
			local ok, p = pcall(function()
				return AssetService:CreateMeshPartAsync(Content.fromUri("rbxassetid://" .. d[1]), { CollisionFidelity = Enum.CollisionFidelity.Box, RenderFidelity = Enum.RenderFidelity.Automatic })
			end)
			if ok then p.TextureID = "rbxassetid://" .. d[2] templates[kind] = p break end
			warn("Modèle", kind, p)
			task.wait(1)
		end
	end
	local t = templates[kind]
	if not t then return end
	local p = t:Clone()
	p.Size = d[3] * scale
	p.Anchored = true
	p.CFrame = base * CFrame.new(0, p.Size.Y / 2, 0)
	if tint then p.Color = tint end
	p.Name = kind
	ghost(p)
	p.Parent = root
	return p
end

local function tree(pos, scale, solid)
	local p = mesh("tree", CFrame.new(pos) * CFrame.Angles(0, rng:NextNumber(0, 6.28), 0), scale)
	if solid ~= false then
		local c = part(Vector3.new(30, 4.6 * scale, 4.6 * scale), CFrame.new(pos + Vector3.new(0, 14, 0)) * CFrame.Angles(0, 0, math.pi / 2), rgb(80, 50, 40), nil, nil, Enum.PartType.Cylinder)
		c.Transparency = 1
	end
	if p then
		-- même arbre, mais en maillage teintable : le client change la couleur des fleurs selon la saison
		local q = ghost(part(p.Size, p.CFrame, rgb(255, 255, 255), M.Sand, grove))
		local m = Instance.new("SpecialMesh")
		m.MeshType, m.MeshId, m.TextureId, m.Scale = Enum.MeshType.FileMesh, "rbxassetid://" .. MESH.tree[1], "rbxassetid://" .. MESH.tree[2], p.Size / p.MeshSize
		m.Parent = q
		q.Name = "tree"
		p:Destroy()
		p = q
		local e = Instance.new("ParticleEmitter")
		e.Texture = "rbxasset://textures/particles/sparkles_main.dds"
		e.Color = ColorSequence.new(rgb(255, 176, 204))
		e.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.34), NumberSequenceKeypoint.new(1, 0.24) })
		e.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.1), NumberSequenceKeypoint.new(0.8, 0.2), NumberSequenceKeypoint.new(1, 1) })
		e.Lifetime, e.Rate, e.Speed, e.SpreadAngle = NumberRange.new(7, 10), 5, NumberRange.new(0.5, 2), Vector2.new(180, 180)
		e.Acceleration, e.RotSpeed, e.LightInfluence, e.LightEmission = Vector3.new(1.4, -0.7, 0.6), NumberRange.new(-60, 60), 0.6, 0.1
		e.Shape, e.ShapeStyle = Enum.ParticleEmitterShape.Box, Enum.ParticleEmitterShapeStyle.Volume
		e.Parent = p
	end
end
local function lantern(pos, look)
	mesh("lantern", CFrame.lookAt(pos, Vector3.new(look.X, pos.Y, look.Z)), 1.05)
	local g = ghost(part(Vector3.new(0.9, 0.9, 0.9), CFrame.new(pos + Vector3.new(0, 4.35, 0)), rgb(255, 188, 104), M.Neon))
	local l = Instance.new("PointLight")
	l.Color, l.Range, l.Brightness, l.Shadows = rgb(255, 170, 90), 20, 1.5, false
	l.Parent, g.Name = g, "lantern"
	part(Vector3.new(2.6, 6, 2.6), CFrame.new(pos + Vector3.new(0, 3, 0)), rgb(0, 0, 0)).Transparency = 1
end
local function torii(cf, s)
	local red, black = rgb(206, 50, 38), rgb(34, 26, 34)
	for _, x in { -1, 1 } do
		part(Vector3.new(17 * s, 1.7 * s, 1.7 * s), cf * CFrame.new(x * 7 * s, 8.2 * s, 0) * CFrame.Angles(0, 0, math.rad(90 + x * 2.5)), red, M.Wood, nil, Enum.PartType.Cylinder).Name = "poteau"
		part(Vector3.new(1.4 * s, 2.5 * s, 2.5 * s), cf * CFrame.new(x * 7.35 * s, 0.7 * s, 0) * CFrame.Angles(0, 0, math.pi / 2), black, M.Slate, nil, Enum.PartType.Cylinder).Name = "poteau"
	end
	ghost(part(Vector3.new(17.5 * s, 1.1 * s, 1 * s), cf * CFrame.new(0, 12.4 * s, 0), red, M.Wood))
	ghost(part(Vector3.new(1.5 * s, 2.6 * s, 0.6 * s), cf * CFrame.new(0, 14.2 * s, 0), rgb(236, 190, 96), M.SmoothPlastic))
	ghost(part(Vector3.new(12 * s, 1.2 * s, 1.5 * s), cf * CFrame.new(0, 16 * s, 0), red, M.Wood))
	ghost(part(Vector3.new(12.4 * s, 0.7 * s, 2.3 * s), cf * CFrame.new(0, 16.9 * s, 0), black, M.Slate))
	for _, x in { -1, 1 } do -- extrémités relevées
		ghost(part(Vector3.new(6.4 * s, 1.2 * s, 1.5 * s), cf * CFrame.new(x * 9 * s, 16.45 * s, 0) * CFrame.Angles(0, 0, math.rad(x * 9)), red, M.Wood))
		ghost(part(Vector3.new(6.8 * s, 0.7 * s, 2.3 * s), cf * CFrame.new(x * 9.2 * s, 17.4 * s, 0) * CFrame.Angles(0, 0, math.rad(x * 9)), black, M.Slate))
	end
end

local function sky()
	Lighting.ClockTime, Lighting.GeographicLatitude = 17.62, 12
	Lighting.Brightness, Lighting.ExposureCompensation = 2.6, 0.12
	Lighting.Ambient, Lighting.OutdoorAmbient = rgb(96, 78, 112), rgb(138, 112, 146)
	Lighting.ColorShift_Top = rgb(255, 196, 150)
	Lighting.EnvironmentDiffuseScale, Lighting.EnvironmentSpecularScale = 0.7, 0.6
	Lighting.ShadowSoftness = 0.25
	for _, x in Lighting:GetChildren() do x:Destroy() end
	local function add(c, props) local i = Instance.new(c) for k, v in props do i[k] = v end i.Parent = Lighting return i end
	add("Sky", { SkyboxBk = "rbxassetid://600830446", SkyboxDn = "rbxassetid://600831635", SkyboxFt = "rbxassetid://600832720", SkyboxLf = "rbxassetid://600886090", SkyboxRt = "rbxassetid://600833862", SkyboxUp = "rbxassetid://600835177", SunAngularSize = 14 })
	add("Atmosphere", { Density = 0.33, Offset = 0.05, Color = rgb(255, 170, 188), Decay = rgb(140, 78, 158), Glare = 0.6, Haze = 2 })
	add("BloomEffect", { Intensity = 0.55, Size = 30, Threshold = 1.5 })
	add("SunRaysEffect", { Intensity = 0.07, Spread = 0.8 })
	add("ColorCorrectionEffect", { Name = "Grade", Saturation = 0.14, Contrast = 0.1, TintColor = rgb(255, 246, 242) })
	local c = workspace.Terrain:FindFirstChildOfClass("Clouds") or Instance.new("Clouds")
	c.Cover, c.Density, c.Color = 0.58, 0.45, rgb(255, 196, 196)
	c.Parent = workspace.Terrain
end

local function plaza()
	local stone = { rgb(150, 142, 158), rgb(138, 131, 149), rgb(162, 152, 164), rgb(128, 122, 142) }
	local up = CFrame.Angles(0, 0, math.pi / 2)
	part(Vector3.new(4, 126, 126), CFrame.new(0, -2.06, 0) * up, rgb(118, 111, 129), M.Slate, nil, Enum.PartType.Cylinder).Name = "Socle"
	-- dallage en couronnes : chaque anneau passe sous celui du dedans, sinon des fentes noires s'ouvrent entre deux polygones
	for r = 1, 6 do
		local radius, depth = 11 + r * 8, 10
		local n = math.floor(radius * 2 * math.pi / 9)
		for i = 1, n do
			local a = (i + (r % 2) * 0.5) / n * math.pi * 2
			local w = 2 * (radius + 4) * math.tan(math.pi / n) - 0.16
			local haut = (6 - r) * 0.014 + (if i == n and n % 2 == 1 then 0.0035 else i % 2 * 0.007) -- jamais deux dalles à la même hauteur : pas de scintillement
			ghost(part(Vector3.new(w, 0.3, depth), CFrame.Angles(0, a, 0) * CFrame.new(0, -0.2 + haut, -radius), stone[rng:NextInteger(1, 4)], M.Slate)).Name = "Dalle"
		end
	end
	ghost(part(Vector3.new(0.34, 29.4, 29.4), CFrame.new(0, -0.12, 0) * up, rgb(200, 60, 48), M.Slate, nil, Enum.PartType.Cylinder))
	ghost(part(Vector3.new(0.34, 27.6, 27.6), CFrame.new(0, -0.1, 0) * up, rgb(66, 58, 82), M.Slate, nil, Enum.PartType.Cylinder))
	for i = 0, 4 do -- fleur de cerisier au centre
		local a = CFrame.Angles(0, i * math.pi * 2 / 5, 0)
		ghost(part(Vector3.new(0.34, 8.6, 8.6), a * CFrame.new(0, -0.07 + i * 0.004, -6) * up, rgb(244, 160, 188), M.SmoothPlastic, nil, Enum.PartType.Cylinder)).Name = "Fleur"
		ghost(part(Vector3.new(0.34, 3, 3), a * CFrame.new(0, -0.04, -4) * up, rgb(255, 214, 226), M.SmoothPlastic, nil, Enum.PartType.Cylinder))
	end
	ghost(part(Vector3.new(0.34, 3.4, 3.4), CFrame.new(0, -0.03, 0) * up, rgb(255, 214, 120), M.SmoothPlastic, nil, Enum.PartType.Cylinder))
end

local function island()
	local T = workspace.Terrain
	T:Clear()
	T.WaterColor, T.WaterReflectance, T.WaterTransparency = rgb(58, 84, 126), 0.7, 0.35
	T.WaterWaveSize, T.WaterWaveSpeed = 0.12, 7
	T:SetMaterialColor(M.Grass, rgb(98, 134, 82))
	T:SetMaterialColor(M.Rock, rgb(104, 94, 116))
	T:SetMaterialColor(M.Ground, rgb(122, 98, 84))
	T:FillBlock(CFrame.new(40, -9, 100), Vector3.new(1400, 10, 1400), M.Water) -- surface à -4
	task.wait()
	T:FillCylinder(CFrame.new(0, -8, 0), 12, 104, M.Ground)
	T:FillCylinder(CFrame.new(0, -4.6, 0), 8, 98, M.Grass)
	for i = 1, 26 do
		local a = i / 26 * math.pi * 2 + rng:NextNumber(-0.1, 0.1)
		T:FillBall(Vector3.new(math.cos(a) * 101, -4, math.sin(a) * 101), rng:NextNumber(4, 8), M.Rock)
	end
	T:FillCylinder(CFrame.new(0, 2.05, 0), 4, 63, M.Air)
	T:FillCylinder(CFrame.new(0, -3, 0), 4, 62, M.Air)
	-- montagnes lointaines
	for i = 1, 30 do
		local a = i / 30 * math.pi * 2
		local r, d = rng:NextNumber(45, 95), rng:NextNumber(480, 560)
		if math.abs(math.cos(a) + 1) > 0.12 then -- ouverture vers le soleil
			local p = Vector3.new(40 + math.cos(a) * d, -r * 0.35, 100 + math.sin(a) * d)
			T:FillBall(p, r, M.Rock)
			T:FillBall(p + Vector3.new(0, r * 0.12, 0), r * 0.93, M.Grass)
		end
		if i % 6 == 0 then task.wait() end
	end
end

function Map.build()
	root = Instance.new("Folder")
	root.Name = "Map"
	root.Parent = workspace
	grove = Instance.new("Model")
	grove.Name = "Arbres"
	grove.Parent = root
	sky()
	island()
	plaza()
	-- limites invisibles
	for i = 1, 28 do
		local a = i / 28 * math.pi * 2
		local w = part(Vector3.new(22, 70, 2), CFrame.Angles(0, a, 0) * CFrame.new(0, 32, -93), rgb(255, 255, 255))
		w.Transparency = 1
	end
	-- portiques, lanternes, cerisiers
	for i = 0, 3 do torii(CFrame.Angles(0, i * math.pi / 2, 0) * CFrame.new(0, -0.6, -70), 1.15) end
	for i = 0, 7 do
		local a = i * math.pi / 4 + math.pi / 8
		lantern(Vector3.new(math.cos(a) * 59, -0.1, math.sin(a) * 59), Vector3.zero)
	end
	for i = 0, 11 do
		local a = i * math.pi / 6 + math.pi / 12
		local r = 76 + (i % 2) * 7
		tree(Vector3.new(math.cos(a) * r, -0.7, math.sin(a) * r), 0.85 + (i % 3) * 0.17)
	end
	for i = 1, 14 do
		local a = i / 14 * math.pi * 2 + 0.2
		mesh("rock", CFrame.new(math.cos(a) * 90, -1.6, math.sin(a) * 90) * CFrame.Angles(0, i * 2, 0), rng:NextNumber(0.8, 1.5))
	end
	-- pagode et pavillons sur leurs îlots, hors de la zone de combat
	local T = workspace.Terrain
	local function islet(p, r) T:FillCylinder(CFrame.new(p.X, -7, p.Z), 10, r + 3, M.Rock) T:FillCylinder(CFrame.new(p.X, -4, p.Z), 7, r, M.Grass) end
	local pag = Vector3.new(-150, -0.6, -78)
	islet(pag, 42)
	mesh("pagoda", CFrame.new(pag) * CFrame.Angles(0, math.rad(-62), 0), 1.35)
	for i = 0, 5 do local a = i / 6 * 6.28 tree(pag + Vector3.new(math.cos(a) * 34, 0, math.sin(a) * 34), 0.8, false) end
	local shr = Vector3.new(-120, -0.6, 104)
	islet(shr, 30)
	mesh("shrine", CFrame.new(shr) * CFrame.Angles(0, math.rad(-140), 0), 1.35)
	for i = 0, 3 do local a = i / 4 * 6.28 + 0.5 tree(shr + Vector3.new(math.cos(a) * 25, 0, math.sin(a) * 25), 0.75, false) end
	torii(CFrame.new(140, -5.5, 0) * CFrame.Angles(0, math.pi / 2, 0), 1.7) -- grand portique dans l'eau
	task.wait()

	-- ponton du menu
	local s = Map.Stage
	for i = -9, 9 do part(Vector3.new(1.9, 0.6, 15), s * CFrame.new(i * 2, -0.3, 0), rgb(116 + rng:NextInteger(-10, 10), 78, 58), M.WoodPlanks) end
	for _, x in { -18, -6, 6, 18 } do for _, z in { -7, 7 } do part(Vector3.new(9, 1, 1), s * CFrame.new(x, -4, z) * CFrame.Angles(0, 0, math.pi / 2), rgb(74, 48, 42), M.Wood, nil, Enum.PartType.Cylinder) end end
	for _, x in { -1, 1 } do
		lantern((s * CFrame.new(x * 16, 0, 5)).Position, s.Position)
		local isl = (s * CFrame.new(x * 34, 0, 12)).Position
		islet(isl, 13)
		tree(Vector3.new(isl.X, -0.8, isl.Z), 1.05, false)
	end

	for _, x in { -9, 0, 9 } do -- éclairage doux des combattants du menu
		local g = ghost(part(Vector3.one, s * CFrame.new(x, 9, -13), rgb(255, 255, 255)))
		g.Transparency = 1
		local l = Instance.new("PointLight")
		l.Color, l.Range, l.Brightness, l.Parent = rgb(255, 226, 206), 24, 0.12, g
	end

	-- dojo
	local d = Map.Dojo
	islet(d, 58)
	T:FillBlock(CFrame.new(d + Vector3.new(0, 4, 4)), Vector3.new(58, 14, 58), M.Air)
	part(Vector3.new(54, 1, 54), CFrame.new(d + Vector3.new(0, -0.5, 4)), rgb(104, 70, 54), M.WoodPlanks)
	for x = -3, 2 do for z = -2, 3 do
		ghost(part(Vector3.new(8.3, 0.16, 8.3), CFrame.new(d + Vector3.new(x * 8.6 + 4.3, 0, z * 8.6)), (x + z) % 2 == 0 and rgb(214, 214, 158) or rgb(198, 200, 140), M.SmoothPlastic))
	end end
	mesh("shrine", CFrame.new(d + Vector3.new(0, -0.4, -42)) * CFrame.Angles(0, math.pi, 0), 1.3)
	torii(CFrame.new(d + Vector3.new(0, -0.6, 38)), 1)
	for _, x in { -1, 1 } do
		tree(d + Vector3.new(x * 38, -0.7, -14), 1.05)
		tree(d + Vector3.new(x * 40, -0.7, 22), 0.9)
		lantern(d + Vector3.new(x * 24, 0, 28), d)
		lantern(d + Vector3.new(x * 24, 0, -18), d)
	end
	for i = 1, 4 do
		local w = part(Vector3.new(66, 60, 2), CFrame.new(d + Vector3.new(0, 28, 4)) * CFrame.Angles(0, i * math.pi / 2, 0) * CFrame.new(0, 0, -32), rgb(255, 255, 255))
		w.Transparency = 1
	end
end

return Map
