-- Écran d'accueil : les quatre combattants sur le ponton, choix, déblocage.
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local GuiService = game:GetService("GuiService")
local UIS = game:GetService("UserInputService")
local RS = game:GetService("ReplicatedStorage")
local Config = require(RS.Shared.Config)
local Lang = require(RS.Shared.Lang)
local U = require(script.Parent.Ui)
local Sfx = require(script.Parent.Sfx)
local Hud = require(script.Parent.Hud)
local Animate = require(script.Parent.Animate)
local Ask = RS:WaitForChild("Net"):WaitForChild("Ask")
local T, P, D = Lang.T, Lang.P, Lang.D
local new, corner, tween = U.new, U.corner, U.tween
local me = Players.LocalPlayer
local Menu = {}

local gui = new("ScreenGui", { Name = "Menu", ResetOnSpawn = false, DisplayOrder = 5, IgnoreGuiInset = true, ScreenInsets = Enum.ScreenInsets.DeviceSafeInsets, ZIndexBehavior = Enum.ZIndexBehavior.Sibling, Parent = me:WaitForChild("PlayerGui") })
U.scale(gui, 0.46, 1.4)
local sel = "Homura"

-- titre
local head = new("Frame", { Position = UDim2.fromOffset(64, 60), Size = UDim2.fromOffset(620, 170), BackgroundTransparency = 1, Parent = gui })
new("TextLabel", { Position = UDim2.fromOffset(0, 0), Size = UDim2.fromOffset(620, 100), Text = "SAKURA CLASH", FontFace = U.title, TextSize = 96, TextXAlignment = Enum.TextXAlignment.Left, Parent = head }, { new("UIGradient", { Rotation = 90, Color = ColorSequence.new(Color3.new(1, 1, 1), Color3.fromRGB(255, 206, 222)) }), new("UIStroke", { Color = U.ink, Thickness = 4, Transparency = 0.1 }) })
new("Frame", { Position = UDim2.fromOffset(4, 108), Size = UDim2.fromOffset(90, 5), BackgroundColor3 = U.red, Parent = head })
new("TextLabel", { Position = UDim2.fromOffset(108, 97), Size = UDim2.fromOffset(500, 26), Text = T("Quatre combattants. Un sanctuaire. Une couronne.", "Four fighters. One shrine. One crown."), TextSize = 21, TextXAlignment = Enum.TextXAlignment.Left, Parent = head }, { U.outline(1.5) })
local purse = new("TextLabel", { AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -64, 0, 66), Size = UDim2.fromOffset(300, 40), TextXAlignment = Enum.TextXAlignment.Right, FontFace = U.title, TextSize = 34, TextColor3 = U.gold, Parent = gui }, { U.outline(2) })
local stat = new("TextLabel", { AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -64, 0, 104), Size = UDim2.fromOffset(300, 24), TextXAlignment = Enum.TextXAlignment.Right, TextSize = 18, Parent = gui }, { U.outline(1.5) })
local lang = new("TextButton", { Name = "Langue", AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -64, 0, 140), Size = UDim2.fromOffset(132, 44), BackgroundColor3 = U.ink, BackgroundTransparency = 0.25, FontFace = U.bold, TextSize = 20, RichText = true, Parent = gui }, { corner(12) })
U.stroke(U.sakura, 2, 0.5).Parent = lang
for _, l in { purse, stat } do l.UIStroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Contextual end
head:FindFirstChildWhichIsA("TextLabel", false)

-- fiche
local card = new("Frame", { AnchorPoint = Vector2.new(1, 0.5), Position = UDim2.new(1, -64, 0.5, -10), Size = UDim2.fromOffset(430, 500), BackgroundTransparency = 0.14, ClipsDescendants = true, Parent = gui }, { corner(18) })
local edge = new("Frame", { Size = UDim2.new(0, 6, 1, 0), Parent = card })
local bigKanji = new("TextLabel", { AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, 14, 0, -34), Size = UDim2.fromOffset(210, 210), FontFace = U.bold, TextSize = 190, TextTransparency = 0.72, Parent = card })
local cName = new("TextLabel", { Position = UDim2.fromOffset(30, 20), Size = UDim2.fromOffset(300, 56), FontFace = U.title, TextSize = 52, TextXAlignment = Enum.TextXAlignment.Left, Parent = card })
local cStyle = new("TextLabel", { Position = UDim2.fromOffset(32, 76), Size = UDim2.fromOffset(360, 22), FontFace = U.bold, TextSize = 18, TextXAlignment = Enum.TextXAlignment.Left, Parent = card })
local cBio = new("TextLabel", { Position = UDim2.fromOffset(32, 106), Size = UDim2.fromOffset(372, 50), TextSize = 18, TextWrapped = true, TextXAlignment = Enum.TextXAlignment.Left, TextYAlignment = Enum.TextYAlignment.Top, Parent = card })
local sk = {}
for i = 1, 4 do
	local f = new("Frame", { Position = UDim2.fromOffset(26, 166 + (i - 1) * 79), Size = UDim2.fromOffset(382, 71), BackgroundColor3 = U.paper, BackgroundTransparency = 0.93, Parent = card }, { corner(10) })
	sk[i] = { f = f,
		k = new("TextLabel", { Position = UDim2.fromOffset(8, 8), Size = UDim2.fromOffset(55, 55), BackgroundTransparency = 0.1, FontFace = U.bold, TextSize = 32, Parent = f }, { corner(8) }),
		n = new("TextLabel", { Position = UDim2.fromOffset(76, 9), Size = UDim2.fromOffset(300, 24), FontFace = U.bold, TextSize = 20, TextXAlignment = Enum.TextXAlignment.Left, Parent = f }),
		d = new("TextLabel", { Position = UDim2.fromOffset(76, 35), Size = UDim2.fromOffset(300, 22), TextSize = 16, TextColor3 = Color3.fromRGB(210, 198, 214), TextXAlignment = Enum.TextXAlignment.Left, Parent = f }) }
end

-- sur un petit écran, la fiche et ses textes grossissent
do
	local big = new("UIScale", { Parent = card })
	local cam = workspace.CurrentCamera
	local function fit()
		local small = cam.ViewportSize.Y < 520
		big.Scale = small and 1.2 or 1
		for _, x in sk do x.n.TextSize, x.d.TextSize = small and 22 or 20, small and 18 or 16 end
	end
	cam:GetPropertyChangedSignal("ViewportSize"):Connect(fit)
	fit()
end

-- choix en bas
local tabs = new("Frame", { Name = "Onglets", AnchorPoint = Vector2.new(0, 1), Position = UDim2.new(0, 64, 1, -54), Size = UDim2.fromOffset(560, 116), BackgroundTransparency = 1, Parent = gui }, { new("UIListLayout", { FillDirection = Enum.FillDirection.Horizontal, Padding = UDim.new(0, 14), SortOrder = Enum.SortOrder.LayoutOrder }) })
local tab = {}
for i, id in Config.Order do
	local info = Config.Roster[id]
	local b = new("TextButton", { Name = id, LayoutOrder = i, Size = UDim2.fromOffset(128, 116), BackgroundTransparency = 0.2, Parent = tabs }, { corner(14) })
	local st = U.stroke(info.color, 3, 0.7) st.Parent = b
	new("TextLabel", { Size = UDim2.new(1, 0, 0, 76), Text = info.kanji, FontFace = U.bold, TextSize = 54, TextColor3 = info.light, Parent = b })
	local n = new("TextLabel", { Position = UDim2.fromOffset(0, 78), Size = UDim2.new(1, 0, 0, 26), Text = info.name, FontFace = U.title, TextSize = 21, Parent = b })
	tab[id] = { b = b, st = st, n = n }
end
local function button(x, w, color, text)
	local b = new("TextButton", { AnchorPoint = Vector2.new(1, 1), Position = UDim2.new(1, x, 1, -54), Size = UDim2.fromOffset(w, 76), BackgroundColor3 = color, FontFace = U.title, TextSize = 32, Text = text, Parent = gui }, { corner(14) })
	b.MouseEnter:Connect(function() tween(b, 0.12, { Size = UDim2.fromOffset(w + 8, 80) }) end)
	b.MouseLeave:Connect(function() tween(b, 0.12, { Size = UDim2.fromOffset(w, 76) }) end)
	return b
end
local go = button(-64, 270, U.red, "")
local train = button(-348, 220, U.ink, T("DOJO", "DOJO"))
go.Name, train.Name = "Combattre", "Dojo"
train.BackgroundTransparency = 0.2
U.stroke(U.sakura, 2, 0.4).Parent = train
local fade = new("Frame", { Size = UDim2.fromScale(1, 1), BackgroundTransparency = 0, ZIndex = 50, Parent = new("ScreenGui", { Name = "Fondu", IgnoreGuiInset = true, ScreenInsets = Enum.ScreenInsets.None, DisplayOrder = 20, ResetOnSpawn = false, Parent = me.PlayerGui }) })
local loading = new("TextLabel", { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromOffset(500, 60), Text = "SAKURA CLASH", FontFace = U.title, TextSize = 44, TextColor3 = U.sakura, ZIndex = 51, Parent = fade })
function Menu.fade(on, t) tween(fade, t or 0.35, { BackgroundTransparency = on and 0 or 1 }) tween(loading, 0.2, { TextTransparency = 1 }) end

local function owned(id) return me:GetAttribute("Own" .. id) == true end
local function refresh()
	local info = Config.Roster[sel]
	edge.BackgroundColor3, bigKanji.Text, bigKanji.TextColor3 = info.color, info.kanji, info.color
	cName.Text, cStyle.TextColor3 = info.name, info.light
	cStyle.Text = P(info.style) .. "   ·   " .. T("Difficulté ", "Difficulty ") .. string.rep("●", info.ease) .. string.rep("○", 3 - info.ease)
	cBio.Text = P(info.bio)
	for i, s in info.skills do
		sk[i].k.Text, sk[i].k.TextColor3, sk[i].n.Text, sk[i].d.Text = Hud.icons[sel][i], info.light, P(s), D(s)
		sk[i].n.TextColor3 = s.ult and U.gold or U.paper
	end
	for id, x in tab do
		x.st.Transparency = id == sel and 0 or 0.75
		x.b.BackgroundTransparency = id == sel and 0.05 or 0.35
		x.n.Text = owned(id) and Config.Roster[id].name or "◆ " .. Config.Roster[id].price
		x.n.TextColor3 = owned(id) and U.paper or U.gold
	end
	local shards = me:GetAttribute("Shards") or 0
	purse.Text = "◆ " .. shards .. T(" éclats", " shards")
	stat.Text = (me:GetAttribute("TotalKO") or 0) .. " K.O."
	local can = owned(sel) or shards >= info.price
	go.Text = owned(sel) and T("COMBATTRE", "FIGHT") or can and T("DÉBLOQUER ◆ ", "UNLOCK ◆ ") .. info.price or T("IL MANQUE ◆ ", "NEED ◆ ") .. (info.price - shards)
	go.TextSize = owned(sel) and 36 or 26
	go.BackgroundColor3 = can and U.red or Color3.fromRGB(84, 74, 90)
	train.Text = owned(sel) and "DOJO" or T("ESSAYER", "TRY OUT")
	lang.Text = Lang.isFr() and '<font color="#F6A8C4">FR</font>   EN' or 'FR   <font color="#F6A8C4">EN</font>'
end
Menu.refresh = refresh
local function speak(french)
	Lang.set(french, { me.PlayerGui, workspace:FindFirstChild("Fighters") or gui })
	refresh()
end
lang.Activated:Connect(function()
	Sfx.play("click", nil, 0.6)
	speak(not Lang.isFr())
	Ask:FireServer("lang", Lang.isFr() and "fr" or "en") -- le choix est gardé pour la prochaine visite
end)
local function saved() local l = me:GetAttribute("Lang") if l then speak(l == "fr") end end
me:GetAttributeChangedSignal("Lang"):Connect(saved)
task.defer(saved)
local function choose(id)
	if id == sel then return end
	sel = id
	me:SetAttribute("Apercu", id) -- le monde prend déjà sa saison
	Sfx.play("click", nil, 0.6)
	card.Position = UDim2.new(1, -34, 0.5, -10)
	tween(card, 0.35, { Position = UDim2.new(1, -64, 0.5, -10) })
	refresh()
	local m = workspace.Vitrine:FindFirstChild(id)
	if m then Animate.play(m, ({ Homura = "fist5", Shiden = "blade1", Setsu = "raise", Kage = "claws" })[id], 0, 0.8) end
end
for id, x in tab do x.b.Activated:Connect(function() choose(id) end) end
local busy = false
local function enter(zone)
	if busy then return end
	busy = true
	Sfx.play("draw", nil, 0.7)
	Menu.fade(true)
	task.wait(0.35)
	Ask:FireServer("play", sel, zone)
	task.delay(1.5, function() busy = false if me:GetAttribute("Zone") == "menu" then Menu.fade(false) end end)
end
go.Activated:Connect(function()
	if owned(sel) then enter(me:GetAttribute("New") and "dojo" or "arena") me:SetAttribute("New", false)
	elseif (me:GetAttribute("Shards") or 0) >= Config.Roster[sel].price then Ask:FireServer("buy", sel)
	else Sfx.play("block", nil, 0.3) end
end)
train.Activated:Connect(function() enter("dojo") end)

-- caméra : glisse vers le combattant choisi
local stage = CFrame.lookAt(Vector3.new(230, 1.6, 0), Vector3.new(260, 1.6, 0))
local cur
RunService:BindToRenderStep("Vitrine", Enum.RenderPriority.Camera.Value + 1, function(dt)
	local cam = workspace.CurrentCamera
	if me:GetAttribute("Zone") ~= "menu" then
		if cur then cur = nil cam.CameraType = Enum.CameraType.Custom end
		return
	end
	cam.CameraType = Enum.CameraType.Scriptable
	cam.FieldOfView = 46
	local x = (2.5 - table.find(Config.Order, sel)) * 6.4
	local m = UIS:GetMouseLocation() / cam.ViewportSize - Vector2.new(0.5, 0.5)
	if UIS.PreferredInput ~= Enum.PreferredInput.KeyboardAndMouse then m = Vector2.zero end
	local eye = stage * Vector3.new(x * 0.8 - 2 + m.X * -0.8, 3.6 - m.Y * 0.5, -15.5)
	local look = stage * Vector3.new(x * 0.86 - 3.4, 3.9, 2)
	local goal = CFrame.lookAt(eye, look)
	cur = cur and cur:Lerp(goal, 1 - math.exp(-6 * dt)) or goal
	cam.CFrame = cur
end)
local function zone()
	local on = me:GetAttribute("Zone") == "menu"
	gui.Enabled = on
	if on then
		sel = sel or me:GetAttribute("Last")
		refresh()
		Sfx.music("menu")
		if UIS.PreferredInput == Enum.PreferredInput.Gamepad then GuiService.SelectedObject = go end
	else
		GuiService.SelectedObject = nil
		Sfx.music("fight")
	end
	Menu.fade(false, 0.6)
end
function Menu.start()
	local last = me:GetAttribute("Last")
	if last and Config.Roster[last] then sel = last end
	me:GetAttributeChangedSignal("Zone"):Connect(zone)
	for _, a in { "Shards", "OwnSetsu", "OwnKage", "TotalKO" } do me:GetAttributeChangedSignal(a):Connect(refresh) end
	zone()
end
return Menu
