-- Corps dessinés : un vrai maillage à squelette par forme, plié par les mêmes poses que le corps R15.
-- Purement visuel et local : les volumes de combat et les règles ne changent pas. Sans modèle, l'ancien corps reste visible.
local AssetService = game:GetService("AssetService")
local EncodingService = game:GetService("EncodingService")
local HttpService = game:GetService("HttpService")
local Animate = require(script.Parent.Animate)
local V = Vector3.new
local Skin = {}
local shelf = script.Parent:FindFirstChild("Modeles")
local models, worn = {}, {}

-- bras un peu écartés au repos : le pantalon est large
local OPEN = { RS = 0.24, RE = 0.12, LS = -0.24, LE = -0.12 }
local function rot(from: Vector3, to: Vector3): CFrame -- plus petite rotation qui amène from sur to
	local axis = from:Cross(to)
	if axis.Magnitude < 1e-4 then return CFrame.new() end
	return CFrame.fromAxisAngle(axis.Unit, math.acos(math.clamp(from:Dot(to), -1, 1)))
end

-- Lit un modèle (fabriqué par modeles/exporte.mjs) et prépare la pièce à cloner.
local function load(folder: Instance)
	local bits = folder:GetChildren()
	table.sort(bits, function(a, b) return a.Name < b.Name end)
	local s = {}
	for i, b in bits do s[i] = (b :: StringValue).Value end
	local data = EncodingService:DecompressBuffer(EncodingService:Base64Decode(buffer.fromstring(table.concat(s))), Enum.CompressionAlgorithm.Zstd)
	local n = buffer.readu32(data, 0)
	local head = HttpService:JSONDecode(buffer.readstring(data, 4, n))
	local at = 4 + n
	local mesh = AssetService:CreateEditableMesh()
	local bones, ids = head.bones, {}
	for i, b in bones do
		ids[i] = mesh:AddBone({ Name = b.n, CFrame = CFrame.new(b.p[1], b.p[2], b.p[3]), Virtual = false, ParentId = b.up and ids[b.up] or nil })
	end
	local vs, ns, us = table.create(head.nv), table.create(head.nv), table.create(head.nv)
	local k = head.scale / 32767
	for i = 1, head.nv do
		vs[i] = mesh:AddVertex(V(buffer.readi16(data, at) * k, buffer.readi16(data, at + 2) * k, buffer.readi16(data, at + 4) * k))
		ns[i] = mesh:AddNormal(V(buffer.readi8(data, at + 6), buffer.readi8(data, at + 7), buffer.readi8(data, at + 8)).Unit)
		us[i] = mesh:AddUV(Vector2.new(buffer.readu16(data, at + 9) / 65535, buffer.readu16(data, at + 11) / 65535))
		local bs, ws = {}, {}
		for j = 0, 3 do
			local w = buffer.readu8(data, at + 17 + j)
			if w > 0 then table.insert(bs, ids[buffer.readu8(data, at + 13 + j) + 1]) table.insert(ws, w / 255) end
		end
		mesh:SetVertexBones(vs[i], bs)
		mesh:SetVertexBoneWeights(vs[i], ws)
		at += 21
		if i % 2500 == 0 then task.wait() end
	end
	for i = 1, head.nt do
		local a, b, c = buffer.readu16(data, at) + 1, buffer.readu16(data, at + 2) + 1, buffer.readu16(data, at + 4) + 1
		local f = mesh:AddTriangle(vs[a], vs[b], vs[c])
		mesh:SetFaceNormals(f, { ns[a], ns[b], ns[c] })
		mesh:SetFaceUVs(f, { us[a], us[b], us[c] })
		at += 6
		if i % 4000 == 0 then task.wait() end
	end
	local size = Vector2.new(head.tex, head.tex)
	local image = AssetService:CreateEditableImage({ Size = size })
	local px = buffer.create(head.tex * head.tex * 4)
	buffer.copy(px, 0, data, at, head.tex * head.tex * 4)
	image:WritePixelsBuffer(Vector2.zero, size, px)
	local p = AssetService:CreateMeshPartAsync(Content.fromObject(mesh), { CollisionFidelity = Enum.CollisionFidelity.Box })
	p.TextureContent = Content.fromObject(image)
	p.CanCollide, p.CanQuery, p.CanTouch, p.Massless, p.Material = false, false, false, true, Enum.Material.Rubber
	p.DoubleSided = true
	-- squelette : mêmes noms que les articulations d'Animate, plus des os souples (cheveux, étoffes)
	local made, fix = {}, {}
	for i, b in bones do
		local o = Instance.new("Bone")
		o.Name = b.n
		local up = b.up and bones[b.up]
		o.CFrame = CFrame.new(V(b.p[1], b.p[2], b.p[3]) - (up and V(up.p[1], up.p[2], up.p[3]) or Vector3.zero))
		o.Parent = b.up and made[b.up] or p
		made[i] = o
		fix[i] = b.dir and rot(V(b.dir[1], b.dir[2], b.dir[3]).Unit, V(OPEN[b.n] or 0, -1, 0).Unit) or b.like and fix[b.like] or CFrame.new()
	end
	return { part = p, bones = bones, fix = fix, offset = V(head.offset[1], head.offset[2], head.offset[3]) }
end

local function get(id: string)
	if models[id] ~= nil then
		while models[id] == "attente" do task.wait() end
		return models[id]
	end
	local folder = shelf and shelf:FindFirstChild(id)
	if not folder then models[id] = false return false end
	models[id] = "attente"
	local out = {}
	for _, form in { "normal", "eveil" } do
		local f = folder:FindFirstChild(form)
		if f then
			local ok, r = pcall(load, f)
			if ok then out[form] = r else warn("Modèle " .. id .. " " .. form .. " : " .. tostring(r)) end
		end
	end
	models[id] = out.normal and out or false
	return models[id]
end
Skin.get = get

local function wear(m: Model, k)
	local p = k.part:Clone()
	local root = m:WaitForChild("HumanoidRootPart")
	p.Name = "Dessin"
	p.CFrame = root.CFrame * CFrame.new(k.offset)
	local w = Instance.new("Weld")
	w.Part0, w.Part1, w.C0, w.Parent = root, p, CFrame.new(k.offset), p
	p.Parent = m
	local list = {}
	for i, b in k.bones do
		list[i] = { bone = p:FindFirstChild(b.n, true), name = b.n, inv = b.up and k.fix[b.up]:Inverse() or CFrame.new(), fix = k.fix[i], soft = b.soft, x = 0, z = 0, vx = 0, vz = 0 }
	end
	return { part = p, list = list }
end

local ID = CFrame.new()
local function pose(s, cur, dt, lv, t)
	for _, b in s.list do
		if b.soft then -- os souple : un ressort tiré par la vitesse, avec un peu de vent
			local k = b.soft
			local tx = math.clamp(lv.Z * 1.5 * k, -48, 62) + math.sin(t * 3.1 + b.fix.X + #b.name) * 3.5 * k + math.clamp(-lv.Y * 0.8 * k, -20, 34)
			local tz = math.clamp(-lv.X * 1.3 * k, -40, 40) + math.cos(t * 2.3 + #b.name) * 2.5 * k
			b.vx += ((tx - b.x) * 130 - b.vx * 13) * dt
			b.vz += ((tz - b.z) * 130 - b.vz * 13) * dt
			b.x += b.vx * dt
			b.z += b.vz * dt
			b.bone.Transform = CFrame.Angles(math.rad(-b.x), 0, math.rad(b.z))
		else
			b.bone.Transform = b.inv * (cur[b.name] or ID) * b.fix
		end
	end
end

local function show(w)
	for form, s in w.forms do s.part.Transparency = form == w.now and 0 or 1 end
end
function Skin.form(m: Model, awake: boolean)
	local w = worn[m]
	if not w then return end
	local was = w.now
	w.now = awake and w.forms.eveil and "eveil" or "normal"
	if was == "eveil" and w.now == "normal" and m:FindFirstChild("HumanoidRootPart") then -- la forme se dissipe
		local X = require(script.Parent.Fx).tools
		local p, c = m.HumanoidRootPart.Position, X.hue(m)
		X.smoke(p, Color3.fromRGB(244, 226, 220), 16, 5, 12, 0.7)
		X.sparks(p, c, 18, 26)
		require(script.Parent.Sfx).play("fire", p, 0.5, 1.5)
	end
	show(w)
end
function Skin.head(m: Model): Vector3?
	local w = worn[m]
	local s = w and w.forms[w.now]
	local b = s and s.part:FindFirstChild("Neck", true)
	return b and (b.TransformedWorldCFrame * V(0, 0.32, 0)) or nil
end

function Skin.attach(m: Model)
	local id = m:GetAttribute("Fighter")
	local k = type(id) == "string" and get(id)
	if not k or not m.Parent or worn[m] then return end
	local w = { forms = {}, now = "normal" }
	for form, d in k do w.forms[form] = wear(m, d) end
	worn[m] = w
	local function hide(x) -- le corps en blocs s'efface, mais continue de porter le combat
		if x:IsA("BasePart") and x.Name ~= "Dessin" then x.Transparency = 1
		elseif x:IsA("SurfaceGui") then x.Enabled = false end
	end
	for _, x in m:GetDescendants() do hide(x) end
	m.DescendantAdded:Connect(hide) -- certaines pièces arrivent après les autres
	show(w)
	local root = m.HumanoidRootPart
	Animate.follow(m, function(cur, dt)
		local lv = root.CFrame:VectorToObjectSpace(root.AssemblyLinearVelocity)
		pose(w.forms[w.now], cur, math.min(dt, 0.033), lv, os.clock())
	end)
	-- fin de l'Éveil : la forme normale revient
	local function check()
		local left = (m:GetAttribute("Awake") or 0) - workspace:GetServerTimeNow()
		if left <= 0 then if w.now == "eveil" then Skin.form(m, false) end
		elseif (m:GetAttribute("Scene") or 0) < workspace:GetServerTimeNow() then Skin.form(m, true) end
		if left > 0 then task.delay(left + 0.05, function() if m.Parent then check() end end) end
	end
	m:GetAttributeChangedSignal("Awake"):Connect(check)
	check()
	m.Destroying:Once(function() worn[m] = nil end)
end

return Skin
