-- La transformation. Celui qui s'éveille voit une petite scène (gros plan, silhouettes à l'encre, explosion) ;
-- les autres voient la même chose dans l'arène, sans que leur caméra bouge. Le serveur le rend intouchable pendant ce temps.
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local Config = require(game:GetService("ReplicatedStorage").Shared.Config)
local Lang = require(game:GetService("ReplicatedStorage").Shared.Lang)
local Animate = require(script.Parent.Animate)
local Fx = require(script.Parent.Fx)
local Sfx = require(script.Parent.Sfx)
local Skin = require(script.Parent.Skin)
local U = require(script.Parent.Ui)
local X = Fx.tools
local me = Players.LocalPlayer
local cam = workspace.CurrentCamera
local V, rgb = Vector3.new, Color3.fromRGB
local E = { busy = false }

local TITLE = { Homura = { fr = "LE SOLEIL INTÉRIEUR", en = "THE SUN WITHIN" } }

-- temps de la scène, en secondes
local INK, GROW, LAND, BACK = 0.55, 0.97, 1.75, 2.72

local gui = U.new("ScreenGui", { Name = "Eveil", ResetOnSpawn = false, DisplayOrder = 5, IgnoreGuiInset = true, ScreenInsets = Enum.ScreenInsets.None, Enabled = false, Parent = me:WaitForChild("PlayerGui") })
local bars = {}
for i = 0, 1 do bars[i] = U.new("Frame", { AnchorPoint = Vector2.new(0, i), Position = UDim2.fromScale(0, i), Size = UDim2.fromScale(1, 0), BackgroundColor3 = rgb(12, 6, 10), Parent = gui }) end
local white = U.new("Frame", { Size = UDim2.fromScale(1, 1), BackgroundColor3 = Color3.new(1, 1, 1), BackgroundTransparency = 1, ZIndex = 5, Parent = gui })
local name = U.new("TextLabel", { AnchorPoint = Vector2.new(0, 1), Position = UDim2.fromScale(0.06, 0.8), Size = UDim2.fromScale(0.6, 0.17), TextScaled = true, FontFace = U.title, TextXAlignment = Enum.TextXAlignment.Left, TextTransparency = 1, ZIndex = 4, Parent = gui })
local under = U.new("TextLabel", { Position = UDim2.fromScale(0.063, 0.8), Size = UDim2.fromScale(0.6, 0.05), TextScaled = true, FontFace = U.bold, TextXAlignment = Enum.TextXAlignment.Left, TextTransparency = 1, ZIndex = 4, Parent = gui })
local function flash(color, t)
	white.BackgroundColor3, white.BackgroundTransparency = color, 0
	X.tween(white, t, { BackgroundTransparency = 1 }, Enum.EasingStyle.Quad)
end

-- Fond uni placé derrière le combattant, face à la caméra, avec son idéogramme géant.
local function backdrop()
	local p = X.part(V(120, 80, 0.2), CFrame.new(0, -500, 0), rgb(20, 4, 8), Enum.Material.Neon)
	local floor = X.part(V(0.1, 90, 90), CFrame.new(0, -500, 0), rgb(20, 4, 8), Enum.Material.Neon, Enum.PartType.Cylinder)
	local g = U.new("SurfaceGui", { Face = Enum.NormalId.Back, CanvasSize = Vector2.new(1200, 800), LightInfluence = 0, Parent = p })
	local k = U.new("TextLabel", { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.568, 0.47), Size = UDim2.fromOffset(140, 140), TextScaled = true, FontFace = U.bold, TextTransparency = 1, Parent = g })
	return { p = p, floor = floor, k = k }
end

function E.play(m, scene)
	local r = m:FindFirstChild("HumanoidRootPart")
	if not r then return end
	local id = m:GetAttribute("Fighter")
	local c, l = X.hue(m)
	local own = X.mine(m) and not E.busy
	local ink = Fx.ink(m)
	local t0 = os.clock()
	local feet = X.ground(r.Position) or r.Position - V(0, 3, 0)
	local base = CFrame.lookAt(r.Position, r.Position + V(r.CFrame.LookVector.X, 0, r.CFrame.LookVector.Z))
	Animate.play(m, "eveil")
	Sfx.play("draw", r.Position, 0.7, 0.7)
	local function at(t, fn) task.delay(t - (os.clock() - t0), function() if r.Parent and m.Humanoid.Health > 0 then fn() end end) end

	local back, step
	if own then
		E.busy = true
		gui.Enabled = true
		back = backdrop()
		me:SetAttribute("Cine", true)
		local huds, gone = {}, {} -- l'interface se tait, et le décor proche s'efface tant que dure la salle d'encre
		for _, g in me.PlayerGui:GetChildren() do if g:IsA("LayerCollector") and g.Enabled and g ~= gui then g.Enabled = false table.insert(huds, g) end end
		local near = OverlapParams.new()
		near.FilterType, near.FilterDescendantsInstances = Enum.RaycastFilterType.Exclude, { m, back.p, back.floor }
		for _, p in workspace:GetPartBoundsInRadius(base.Position, 48, near) do if p.LocalTransparencyModifier < 1 then gone[p] = p.LocalTransparencyModifier p.LocalTransparencyModifier = 1 end end
		local function world()
			for p, v in gone do p.LocalTransparencyModifier = v end
			gone = {}
		end
		at(LAND, world)
		local alone = false
		local function crowd(hide) -- les autres combattants ne traversent pas la scène
			if not hide and not alone then return end
			alone = hide
			for _, o in workspace.Fighters:GetChildren() do
				if o == m then continue end
				for _, p in o:GetDescendants() do if p:IsA("BasePart") then p.LocalTransparencyModifier = hide and 1 or 0 elseif p:IsA("SurfaceGui") and not o:FindFirstChild("Dessin") then p.Enabled = not hide and o:GetAttribute("Veil") == nil end end
				local i = Fx.ink(o)
				if i then i.Enabled = not hide and o:GetAttribute("Veil") == nil end
			end
		end
		for i = 0, 1 do X.tween(bars[i], 0.18, { Size = UDim2.fromScale(1, 0.1) }) end
		cam.CameraType = Enum.CameraType.Scriptable
		local function paint(color) back.p.Color, back.floor.Color = color, color end
		E.paint = paint
		local key = "EveilCam"
		local ended = false
		local function finish()
			if ended then return end
			ended = true
			RunService:UnbindFromRenderStep(key)
			back.p:Destroy() back.floor:Destroy()
			if cam.CameraType == Enum.CameraType.Scriptable then
				cam.CameraType = Enum.CameraType.Custom
				cam.CFrame = CFrame.lookAt(r.Position - base.LookVector * 14 + V(0, 6, 0), r.Position)
			end
			world()
			crowd(false)
			me:SetAttribute("Cine", nil)
			for _, g in huds do g.Enabled = true end
			for i = 0, 1 do X.tween(bars[i], 0.2, { Size = UDim2.fromScale(1, 0) }) end
			task.delay(0.45, function() if not E.busy then gui.Enabled = false end end)
			E.busy = false
		end
		-- plans de caméra, écrits dans le repère du combattant (x droite, y haut, z vers l'arrière)
		RunService:BindToRenderStep(key, Enum.RenderPriority.Camera.Value + 6, function()
			local t = os.clock() - t0
			if t > BACK + 0.36 or not r.Parent or m.Humanoid.Health <= 0 or cam.CameraType ~= Enum.CameraType.Scriptable then finish() return end
			crowd(t < BACK)
			local head = Skin.head(m) or m.Head.Position
			local from, look, f
			if t < INK then -- gros plan sur le regard
				local k = t / INK
				from, look, f = head + base:VectorToWorldSpace(V(0.9 - k * 0.55, -0.15, -4.6 + k * 0.7)), head + V(0, 0.05, 0), 32 - k * 5
			elseif t < GROW then -- silhouette à l'encre
				local k = (t - INK) / (GROW - INK)
				from, look, f = base:PointToWorldSpace(V(-1.6, -0.9, -11.8 + k * 1.6)), base:PointToWorldSpace(V(0, 0.2, 0)), 44
			elseif t < LAND then -- il s'élève, la caméra tourne en contre-plongée
				local k = (t - GROW) / (LAND - GROW)
				local a = math.rad(-34 + k * 58)
				from, look, f = base:PointToWorldSpace(V(math.sin(a) * 11, -2.2, -math.cos(a) * 11)), base:PointToWorldSpace(V(0, 1.4 + k * 0.8, 0)), 52
			else -- plan du héros, puis retour derrière lui
				local k = math.clamp((t - LAND) / (BACK - LAND), 0, 1)
				local a = CFrame.lookAt(base:PointToWorldSpace(V(3.9 - k * 0.9, -2 + k * 0.5, -8.2 + k * 0.6)), base:PointToWorldSpace(V(-0.9, 0.7, 0)))
				local q = math.clamp((t - BACK) / 0.34, 0, 1)
				q = q * q * (3 - 2 * q)
				local z = CFrame.lookAt(base:PointToWorldSpace(V(0, 6, 14)), base.Position)
				if q > 0 then -- on contourne, on ne traverse pas
					local ang = q * math.pi * 0.86 + 0.44
					local d = 10.5 + q * 3.5
					a = CFrame.lookAt(base:PointToWorldSpace(V(math.sin(ang) * d, -1.6 + q * 7.6, -math.cos(ang) * d)), base:PointToWorldSpace(V(-0.9 * (1 - q), 0.7 * (1 - q), 0)))
				end
				cam.CFrame, cam.FieldOfView = q >= 1 and z or a, 54 + q * 14
				from = nil
			end
			if from then cam.CFrame, cam.FieldOfView = CFrame.lookAt(from, look), f end
			if t < LAND then
				local d = cam.CFrame.LookVector
				local far = base.Position + V(d.X, 0, d.Z).Unit * 9
				back.p.CFrame = CFrame.lookAt(far + V(0, 1, 0), far + V(0, 1, 0) + V(d.X, 0, d.Z))
				back.floor.CFrame = CFrame.new(feet + V(0, 0.08, 0)) * CFrame.Angles(0, 0, math.pi / 2)
			elseif back.p.Transparency < 1 then
				back.p.Transparency, back.floor.Transparency = 1, 1
				back.k.Parent.Enabled = false
			end
			local n = t > INK and t < LAND and 0.09 or t < LAND + 0.4 and t > LAND and 0.35 * (1 - (t - LAND) / 0.4) or 0
			if n > 0 then cam.CFrame *= CFrame.new(math.noise(t * 38, 1) * n, math.noise(t * 38, 9) * n, 0) end
		end)
		task.delay(scene + 1, finish)
	end

	-- traits d'action autour de la silhouette, redessinés douze fois par seconde
	local function lines(from, to, color, inner)
		task.spawn(function()
			while os.clock() - t0 < to and r.Parent and (not own or E.busy) do
				if os.clock() - t0 >= from then
					local cf = CFrame.lookAt(base.Position, base.Position + (own and cam.CFrame.LookVector or cam.CFrame.LookVector)) * CFrame.new(0, 1, -7.5)
					for i = 1, own and 34 or 14 do
						local a = (i + math.random()) / (own and 34 or 14) * 6.283
						local d, len = inner + math.random() * 3, 9 + math.random() * 8
						local p = X.part(V(0.08 + math.random() * 0.3, len, 0.05), cf * CFrame.Angles(0, 0, a) * CFrame.new(0, d + len / 2, 0), color(), Enum.Material.Neon)
						X.kill(p, 0.075)
					end
				end
				task.wait(0.075)
			end
		end)
	end
	local function solid(color)
		if not ink then return end
		ink.FillColor, ink.FillTransparency, ink.OutlineColor = color, 0, color
	end

	-- 1. le souffle : des braises remontent vers lui
	task.spawn(function()
		while os.clock() - t0 < INK and r.Parent do
			for _ = 1, 3 do
				local d = V(math.random() - 0.5, math.random() * 0.7, math.random() - 0.5).Unit * (5 + math.random() * 5)
				local p = X.part(V(0.09, 0.09, 1.1), CFrame.lookAt(r.Position + d, r.Position), l, Enum.Material.Neon)
				X.tween(p, 0.28, { CFrame = CFrame.lookAt(r.Position + d * 0.12, r.Position), Size = V(0.03, 0.03, 0.4) }, Enum.EasingStyle.Quad, Enum.EasingDirection.In)
				X.kill(p, 0.28)
			end
			task.wait(0.03)
		end
	end)
	if own then
		E.paint(rgb(96, 10, 14))
		at(0.36, function() -- le regard s'allume
			local h = Skin.head(m) or m.Head.Position
			X.glow(h - base.LookVector * -1.2, l, 3.4, 0.2)
			Sfx.play("bolt", nil, 0.35, 1.9)
		end)
	end

	-- 2. images d'impact : encre sur papier, puis papier sur encre
	local dark, paper = rgb(14, 8, 12), rgb(238, 228, 210)
	at(INK, function()
		solid(dark)
		Sfx.play("gong", own and nil or r.Position, 0.9, 0.7)
		if own then
			E.paint(paper)
			back.k.Text, back.k.TextColor3, back.k.TextTransparency = Config.Roster[id].kanji, c:Lerp(rgb(190, 20, 16), 0.5), 0
			back.k.Size = UDim2.fromOffset(210, 210)
			X.tween(back.k, 0.4, { Size = UDim2.fromOffset(150, 150) })
		end
	end)
	local beat = 0
	lines(INK, GROW, function() return (beat % 2 == 0) and dark or paper end, own and 4.2 or 3.4)
	for i, t in { INK + 0.16, INK + 0.24, INK + 0.34 } do
		at(t, function()
			beat = i
			local inv = i % 2 == 1
			solid(inv and paper or dark)
			if own then E.paint(inv and dark or paper) back.k.TextColor3 = inv and paper or rgb(196, 30, 20) end
			Sfx.play("heavy", own and nil or r.Position, 0.45, 0.8 + i * 0.15)
		end)
	end

	-- 3. il s'élève dans la colonne de feu ; la nouvelle forme pousse sous l'encre
	at(GROW, function()
		if own then E.paint(rgb(214, 62, 20)) back.k.TextTransparency = 1 flash(rgb(255, 236, 200), 0.22) end
		solid(dark)
		Sfx.play("fire", own and nil or r.Position, 1.2, 0.6) Sfx.play("boom", own and nil or r.Position, 0.7, 1.2)
		for i = 1, 3 do
			local col = X.part(V(46, 7 - i * 1.5, 7 - i * 1.5), CFrame.new(feet + V(0, 20, 0)) * CFrame.Angles(0, 0, math.pi / 2), i == 3 and rgb(255, 240, 200) or i == 2 and l or c, Enum.Material.Neon, Enum.PartType.Cylinder)
			col.Transparency = i == 3 and 0.55 or 0.72
			X.tween(col, LAND - GROW, { Size = V(46, 11 - i * 2, 11 - i * 2), Transparency = 0.86 })
			X.kill(col, LAND - GROW)
		end
		task.spawn(function()
			while os.clock() - t0 < LAND and r.Parent do
				local a = math.random() * 6.28
				local o = V(math.cos(a), 0, math.sin(a)) * (2.5 + math.random() * 2.5)
				local s = 0.4 + math.random() * 0.8
				local p = X.part(V(s, s * 1.3, s), CFrame.new(feet + o) * CFrame.Angles(a, a, a), rgb(70, 34, 36), Enum.Material.Slate)
				X.tween(p, 0.7, { CFrame = CFrame.new(feet + o * 1.2 + V(0, 9 + math.random() * 5, 0)) * CFrame.Angles(a * 3, a, a * 2) }, Enum.EasingStyle.Quad, Enum.EasingDirection.In)
				X.kill(p, 0.7)
				X.flame(feet + o * 0.8 + V(0, 1, 0), 5, 4, 18)
				task.wait(0.035)
			end
		end)
	end)
	lines(GROW, LAND - 0.05, function() return math.random() < 0.4 and rgb(255, 238, 190) or rgb(255, 170, 60) end, own and 5.5 or 4)
	at(GROW + 0.3, function() Skin.form(m, true) end)

	-- 4. il retombe : le décor revient, onde de choc, prise de pose
	at(LAND, function()
		if ink then
			ink.OutlineColor = U.ink
			ink.FillColor, ink.FillTransparency = rgb(255, 244, 214), 0
			X.tween(ink, 0.35, { FillTransparency = 1 })
		end
		if own then flash(rgb(255, 250, 236), 0.4) end
		local p = feet + V(0, 2.5, 0)
		Sfx.play("boom", own and nil or p, 1.4, 0.8) Sfx.play("rock", own and nil or p, 1) Sfx.play("thunder", own and nil or p, 0.4, 0.8)
		X.shock(feet, l, 40, 0.7) X.shock(feet, rgb(255, 255, 255), 24, 0.35)
		for i = 1, 22 do -- le sol se soulève en couronne, ouverte du côté d'où on le regarde
			local a = i / 22 * 6.283
			local out = base:VectorToWorldSpace(V(math.sin(a), 0, -math.cos(a)))
			if math.cos(a - 0.4) < 0.45 then
				local s = 1.1 + math.random() * 1.5
				local q = X.part(V(s * 1.2, s * 1.7, s * 0.7), CFrame.lookAt(feet + out * 6 - V(0, s, 0), feet + out * 9), rgb(96, 66, 70), Enum.Material.Slate)
				X.tween(q, 0.22, { CFrame = CFrame.lookAt(feet + out * (7 + i % 3) + V(0, s * 0.35, 0), feet + out * 20) * CFrame.Angles(math.rad(-38), 0, math.rad(math.random(-20, 20))) }, Enum.EasingStyle.Back)
				task.delay(1.1, function() X.tween(q, 0.5, { Position = q.Position - V(0, 3.5, 0) }, Enum.EasingStyle.Quad, Enum.EasingDirection.In) end)
				X.kill(q, 1.6)
			end
		end
		X.sparks(p, c, 60, 90) X.flame(p, 46, 6, 60)
		X.smoke(feet + V(0, 1, 0), rgb(120, 74, 66), 16, 9, 44, 1.1)
		X.ball(p, l, 2, 13, 0.4, 0.45)
		for i = 1, 12 do -- pétales de feu qui s'ouvrent au sol, comme une fleur de cerisier
			local a = i / 12 * 6.283
			local out = V(math.cos(a), 0, math.sin(a))
			local q = X.part(V(1.6, 0.2, 0.4), CFrame.lookAt(feet + out * 2 + V(0, 0.2, 0), feet + out * 20 + V(0, 0.2, 0)), i % 2 == 0 and l or c, Enum.Material.Neon)
			X.tween(q, 0.45, { CFrame = CFrame.lookAt(feet + out * 11 + V(0, 0.2, 0), feet + out * 20 + V(0, 0.2, 0)), Size = V(0.1, 0.1, 13), Transparency = 0.5 })
			X.kill(q, 0.45)
		end
		Fx.shake(2.2, p)
		if own then
			name.Text, under.Text = Config.Roster[id].name, Lang.P(TITLE[id] or { fr = "ÉVEIL", en = "AWAKENED" })
			name.TextColor3, under.TextColor3 = rgb(255, 250, 240), l
			name.Position = UDim2.fromScale(0.01, 0.8)
			X.tween(name, 0.35, { TextTransparency = 0, Position = UDim2.fromScale(0.06, 0.8) })
			X.tween(under, 0.45, { TextTransparency = 0 })
			at(BACK - 0.12, function() for _, x in { name, under } do X.tween(x, 0.2, { TextTransparency = 1 }) end end)
		end
	end)
end

return E
