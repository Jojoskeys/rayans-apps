-- Interface de combat : vie, garde, techniques, manche, K.O., tutoriel, fin de manche.
local Players = game:GetService("Players")
local UIS = game:GetService("UserInputService")
local RunService = game:GetService("RunService")
local GuiService = game:GetService("GuiService")
local Shared = game:GetService("ReplicatedStorage").Shared
local Config = require(Shared.Config)
local Lang = require(Shared.Lang)
local U = require(script.Parent.Ui)
local Sfx = require(script.Parent.Sfx)
local T, P = Lang.T, Lang.P
local new, corner, tween = U.new, U.corner, U.tween
local me = Players.LocalPlayer
local pg = me:WaitForChild("PlayerGui")
local Hud = { buttons = {} }
Hud.icons = { Homura = { "拳", "連", "柱", "陽" }, HomuraEveil = { "牙", "雨", "冠", "陽" }, Shiden = { "閃", "嵐", "返", "雷" }, Setsu = { "槍", "壁", "凍", "冬" }, Kage = { "歩", "爪", "煙", "蝕" } }
Hud.keys = { m1 = "MouseLeftButton", block = Enum.KeyCode.F, dash = Enum.KeyCode.Q, awaken = Enum.KeyCode.G, lock = Enum.KeyCode.R, menu = Enum.KeyCode.N }
local PAD = { m1 = "X", block = "LT", dash = "B", awaken = "D-pad ↑", lock = "R3", menu = "D-pad ↓", [1] = "Y", [2] = "RB", [3] = "LB", [4] = "RT" }

local function now() return workspace:GetServerTimeNow() end
local function touch() return UIS.PreferredInput == Enum.PreferredInput.Touch end
function Hud.key(k): string
	if UIS.PreferredInput == Enum.PreferredInput.Gamepad then return PAD[k] end
	if type(k) == "number" then return tostring(k) end
	if k == "m1" then return touch() and T("FRAPPE", "ATTACK") or T("CLIC", "CLICK") end
	if touch() then return ({ block = T("GARDE", "BLOCK"), dash = "DASH", awaken = T("ÉVEIL", "AWAKEN"), menu = "MENU", lock = "" })[k] end
	local s = UIS:GetStringForKeyCode(Hud.keys[k])
	return s ~= "" and s or Hud.keys[k].Name
end

local function screen(name, order, insets)
	return new("ScreenGui", { Name = name, ResetOnSpawn = false, DisplayOrder = order, IgnoreGuiInset = true, ScreenInsets = insets or Enum.ScreenInsets.DeviceSafeInsets, ZIndexBehavior = Enum.ZIndexBehavior.Sibling, Parent = pg })
end
local gui = screen("Hud", 2)
Hud.gui = gui
U.scale(gui, 0.55, 1.4)
local veil = screen("Impact", 1, Enum.ScreenInsets.None)

---------------------------------------------------------------- bas : vie, garde, énergie, techniques
local dock = new("Frame", { Name = "Dock", AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -22), Size = UDim2.fromOffset(520, 178), BackgroundTransparency = 1, Parent = gui })
local plate = new("TextLabel", { Size = UDim2.fromOffset(300, 30), Position = UDim2.fromOffset(6, 96), FontFace = U.title, TextSize = 26, TextXAlignment = Enum.TextXAlignment.Left, Parent = dock }, { U.outline(2) })
local hpText = new("TextLabel", { Size = UDim2.fromOffset(120, 30), Position = UDim2.fromOffset(394, 96), FontFace = U.title, TextSize = 24, TextXAlignment = Enum.TextXAlignment.Right, Parent = dock }, { U.outline(2) })
local function bar(y, h, color)
	local back = new("Frame", { Position = UDim2.fromOffset(0, y), Size = UDim2.fromOffset(520, h), BackgroundTransparency = 0.25, Parent = dock }, { corner(4), U.stroke(U.ink, 2, 0.2) })
	local ghost = new("Frame", { Size = UDim2.fromScale(1, 1), BackgroundColor3 = U.paper, BackgroundTransparency = 0.2, Parent = back }, { corner(4) })
	local fill = new("Frame", { Size = UDim2.fromScale(1, 1), BackgroundColor3 = color, Parent = back }, { corner(4), new("UIGradient", { Rotation = 90, Color = ColorSequence.new(Color3.new(1, 1, 1), Color3.fromRGB(190, 170, 190)) }) })
	return { back = back, ghost = ghost, fill = fill, v = 1 }
end
local hp, guard, energy = bar(130, 22, U.red), bar(156, 6, Color3.fromRGB(150, 200, 255)), bar(166, 8, U.gold)
local function setBar(b, v)
	v = math.clamp(v, 0, 1)
	if math.abs(v - b.v) < 0.002 then return end
	b.v = v
	tween(b.fill, 0.12, { Size = UDim2.fromScale(v, 1) })
	tween(b.ghost, 0.7, { Size = UDim2.fromScale(v, 1) }, Enum.EasingStyle.Quad)
end

local function slot(name, size, label)
	local b = new("TextButton", { Name = name, Size = UDim2.fromOffset(size, size), BackgroundTransparency = 0.18, ClipsDescendants = false, Parent = gui }, { corner(12) })
	local st = U.stroke(U.dim, 2, 0.35) st.Parent = b
	local icon = new("TextLabel", { Name = "Icon", Size = UDim2.fromScale(1, 1), Text = label or "", TextSize = math.floor(size * 0.5), FontFace = U.bold, Parent = b })
	local shade = new("Frame", { AnchorPoint = Vector2.new(0, 1), Position = UDim2.fromScale(0, 1), Size = UDim2.fromScale(1, 0), BackgroundTransparency = 0.3, ZIndex = 2, Parent = b }, { corner(12) })
	local cd = new("TextLabel", { Size = UDim2.fromScale(1, 1), FontFace = U.title, TextSize = math.floor(size * 0.42), ZIndex = 3, Parent = b }, { U.outline(2) })
	local key = new("TextLabel", { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.new(0.5, 0, 0, 0), Size = UDim2.fromOffset(28, 22), AutomaticSize = Enum.AutomaticSize.X, BackgroundTransparency = 0, BackgroundColor3 = U.paper, TextColor3 = U.ink, FontFace = U.bold, TextSize = 16, ZIndex = 4, Parent = b }, { corner(5), new("UIPadding", { PaddingLeft = UDim.new(0, 6), PaddingRight = UDim.new(0, 6) }) })
	return { b = b, st = st, icon = icon, shade = shade, cd = cd, key = key }
end
local slots, form = {}, nil
for i = 1, 4 do slots[i] = slot("Skill" .. i, 78) Hud.buttons[i] = slots[i].b end
local names = {}
for i = 1, 4 do names[i] = new("TextLabel", { AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 1, 1), Size = UDim2.fromOffset(86, 28), TextSize = 13, TextWrapped = true, TextYAlignment = Enum.TextYAlignment.Top, FontFace = U.bold, ZIndex = 3, Parent = slots[i].b }, { U.outline(1.5) }) end
-- place de chaque technique dans un combo
local ROLE = { start = { { fr = "DÉPART", en = "STARTER" }, Color3.fromRGB(120, 230, 150) }, ext = { { fr = "RELANCE", en = "EXTENDER" }, U.gold }, fin = { { fr = "FIN", en = "FINISHER" }, U.red }, spec = { { fr = "SPÉCIAL", en = "SPECIAL" }, U.dim } }
local roles = {}
for i = 1, 4 do roles[i] = new("TextLabel", { AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -4), Size = UDim2.new(1, 0, 0, 13), TextSize = 11, FontFace = U.bold, ZIndex = 3, Parent = slots[i].b }, { U.outline(1.5) }) end
local extra = { dash = slot("Dash", 62, "»"), awaken = slot("Awaken", 62, "覚") }
local thumb = { m1 = slot("M1", 104, "拳"), block = slot("Block", 70, "守") }
for k, s in extra do Hud.buttons[k] = s.b end
for k, s in thumb do Hud.buttons[k] = s.b s.key.Visible = false end
local burstTag = new("TextLabel", { AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -262), Size = UDim2.fromOffset(420, 34), FontFace = U.title, TextSize = 28, TextColor3 = U.gold, Visible = false, Parent = gui }, { U.outline(2.5) })

local function layout()
	local tch = touch()
	local function put(o, x, y, ax, ay) o.AnchorPoint = Vector2.new(0.5, 0.5) o.Position = UDim2.new(ax or 0.5, x, ay or 1, y) end
	thumb.m1.b.Visible, thumb.block.b.Visible = tch, tch
	if tch then -- en éventail autour du bouton de saut
		local jump = pg:FindFirstChild("TouchGui") and pg.TouchGui:FindFirstChild("JumpButton", true)
		local s = gui:FindFirstChildOfClass("UIScale").Scale
		local cx, cy, jr = -70 / s, -60 / s, 36 / s
		if jump then
			cx = (jump.AbsolutePosition.X + jump.AbsoluteSize.X / 2 - gui.AbsoluteSize.X - gui.AbsolutePosition.X) / s
			cy = (jump.AbsolutePosition.Y + jump.AbsoluteSize.Y / 2 - gui.AbsoluteSize.Y - gui.AbsolutePosition.Y) / s
			jr = jump.AbsoluteSize.X / 2 / s
		end
		local function ring(o, r, deg) local a = math.rad(deg) put(o, cx - math.cos(a) * r, cy - math.sin(a) * r, 1, 1) end
		ring(thumb.m1.b, jr + 74, 4)
		ring(extra.dash.b, jr + 54, 62) ring(thumb.block.b, jr + 56, 108)
		for i = 1, 4 do ring(slots[i].b, jr + 186, -4 + (i - 1) * 27) end
		ring(extra.awaken.b, jr + 142, 100)
		dock.Position = UDim2.new(0.5, -60, 1, -10)
	else
		for i = 1, 4 do put(slots[i].b, -135 + (i - 1) * 90, -168) end
		put(extra.dash.b, -222, -162) put(extra.awaken.b, 222, -162)
		dock.Position = UDim2.new(0.5, 0, 1, -14)
	end
	for i = 1, 4 do slots[i].key.Text, slots[i].key.Visible, names[i].Visible = Hud.key(i), not tch, not tch end
	for k, s in extra do s.key.Text, s.key.Visible = Hud.key(k), not tch end
end
Hud.layout = layout

---------------------------------------------------------------- haut : manche, classement
local top = new("Frame", { AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 14), Size = UDim2.fromOffset(150, 56), BackgroundTransparency = 0.2, Parent = gui }, { corner(10), U.stroke(U.sakura, 2, 0.35) })
local timer = new("TextLabel", { Size = UDim2.new(1, 0, 0, 40), FontFace = U.title, TextSize = 34, Parent = top })
local phaseText = new("TextLabel", { Position = UDim2.fromOffset(0, 36), Size = UDim2.new(1, 0, 0, 16), TextSize = 13, FontFace = U.bold, TextColor3 = U.sakura, Parent = top })
local reign = new("TextLabel", { AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 74), Size = UDim2.fromOffset(560, 26), FontFace = U.title, TextSize = 21, Parent = gui }, { U.outline(2) })
local board = new("Frame", { AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -16, 0, 70), Size = UDim2.fromOffset(236, 0), AutomaticSize = Enum.AutomaticSize.Y, BackgroundTransparency = 1, Parent = gui }, { new("UIListLayout", { Padding = UDim.new(0, 3) }) })
local rows = {}
for i = 1, 6 do
	local r = new("Frame", { Size = UDim2.fromOffset(236, 26), BackgroundTransparency = 0.45, LayoutOrder = i, Parent = board }, { corner(5) })
	rows[i] = { f = r,
		n = new("TextLabel", { Position = UDim2.fromOffset(34, 0), Size = UDim2.new(1, -80, 1, 0), TextXAlignment = Enum.TextXAlignment.Left, TextTruncate = Enum.TextTruncate.AtEnd, FontFace = U.bold, TextSize = 17, Parent = r }),
		k = new("TextLabel", { AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -10, 0, 0), Size = UDim2.new(0, 40, 1, 0), TextXAlignment = Enum.TextXAlignment.Right, FontFace = U.title, TextSize = 19, Parent = r }),
		i = new("TextLabel", { Size = UDim2.new(0, 30, 1, 0), FontFace = U.bold, TextSize = 17, Parent = r }) }
end
local feed = new("Frame", { Position = UDim2.new(0, 16, 0, 74), Size = UDim2.fromOffset(330, 200), BackgroundTransparency = 1, Parent = gui }, { new("UIListLayout", { Padding = UDim.new(0, 4), SortOrder = Enum.SortOrder.LayoutOrder }) })
local purse = new("TextLabel", { AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -16, 0, 34), Size = UDim2.fromOffset(150, 28), TextXAlignment = Enum.TextXAlignment.Right, FontFace = U.title, TextSize = 24, TextColor3 = U.gold, Parent = gui }, { U.outline(2) })
local menuBtn = new("TextButton", { Position = UDim2.new(0, 16, 0, 236), Size = UDim2.fromOffset(150, 34), BackgroundTransparency = 0.3, FontFace = U.bold, TextSize = 16, Parent = gui }, { corner(8), U.stroke(U.dim, 1.5, 0.5) })
Hud.menuButton = menuBtn

---------------------------------------------------------------- annonces, combo, gains
local shout = new("TextLabel", { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.27), Size = UDim2.fromOffset(900, 90), FontFace = U.title, TextSize = 72, TextTransparency = 1, Parent = gui }, { U.outline(4) })
local under = new("TextLabel", { AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0.27, 40), Size = UDim2.fromOffset(700, 30), FontFace = U.bold, TextSize = 24, TextTransparency = 1, Parent = gui }, { U.outline(2) })
shout.UIStroke.ApplyStrokeMode, under.UIStroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Contextual, Enum.ApplyStrokeMode.Contextual
local shoutId = 0
function Hud.shout(text, sub, color, time)
	shoutId += 1
	local id = shoutId
	shout.Text, shout.TextColor3, shout.TextSize = text, color or U.paper, 110
	under.Text = sub or ""
	shout.TextTransparency, under.TextTransparency, shout.UIStroke.Transparency, under.UIStroke.Transparency = 0, 0, 0.1, 0.1
	tween(shout, 0.22, { TextSize = 68 }, Enum.EasingStyle.Back)
	task.delay(time or 1.3, function()
		if id ~= shoutId then return end
		for _, l in { shout, under } do tween(l, 0.35, { TextTransparency = 1 }) tween(l.UIStroke, 0.35, { Transparency = 1 }) end
	end)
end
shout.UIStroke.Transparency, under.UIStroke.Transparency = 1, 1
local combo = new("TextLabel", { AnchorPoint = Vector2.new(1, 0.5), Position = UDim2.new(1, -40, 0.5, 0), Size = UDim2.fromOffset(260, 80), TextXAlignment = Enum.TextXAlignment.Right, FontFace = U.title, TextSize = 60, TextColor3 = U.gold, RichText = true, Visible = false, Parent = gui }, { U.outline(3) })
combo.UIStroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Contextual
local comboN, comboD, comboAt = 0, 0, 0
function Hud.combo(dmg, tag, v)
	Hud.route(tag, v)
	comboN, comboD = (now() - comboAt > 1.4) and 1 or comboN + 1, (now() - comboAt > 1.4) and dmg or comboD + dmg
	comboAt = now()
	if comboN < 2 then return end
	combo.Visible = true
	combo.Text = string.format('%d <font size="24" color="#FAF2E8">%s · %d</font>', comboN, T("COUPS", "HITS"), math.round(comboD))
	combo.TextSize = 78
	tween(combo, 0.16, { TextSize = 60 }, Enum.EasingStyle.Back)
end
-- Carnet de combos du dojo : les suites à essayer, qui s'allument au fur et à mesure.
local book = new("Frame", { AnchorPoint = Vector2.new(0, 0.5), Position = UDim2.new(0, 16, 0.5, 60), Size = UDim2.fromOffset(330, 0), AutomaticSize = Enum.AutomaticSize.Y, BackgroundTransparency = 0.2, Visible = false, Parent = gui }, { corner(12), U.stroke(U.sakura, 2, 0.4), new("UIPadding", { PaddingLeft = UDim.new(0, 12), PaddingRight = UDim.new(0, 12), PaddingTop = UDim.new(0, 10), PaddingBottom = UDim.new(0, 12) }), new("UIListLayout", { Padding = UDim.new(0, 5), SortOrder = Enum.SortOrder.LayoutOrder }) })
local routes, routeId, routeFoe = {}, nil, nil
local WORD = { tilt = "↑", slam = "↓", launch = "↑↑", air = "↓↓" }
local function chip(parent, i, text, color)
	return new("TextLabel", { LayoutOrder = i, Size = UDim2.fromOffset(28, 28), AutomaticSize = Enum.AutomaticSize.X, BackgroundTransparency = 0.6, BackgroundColor3 = U.ink, Text = text, TextColor3 = color, FontFace = U.bold, TextSize = 17, Parent = parent }, { corner(6), new("UIPadding", { PaddingLeft = UDim.new(0, 6), PaddingRight = UDim.new(0, 6) }), U.stroke(color, 1.5, 0.5) })
end
local function writeBook(id)
	routeId, routes = id, {}
	for _, c in book:GetChildren() do if c:IsA("GuiObject") then c:Destroy() end end
	new("TextLabel", { LayoutOrder = 0, Size = UDim2.new(1, 0, 0, 24), Text = T("COMBOS À TROUVER", "COMBOS TO FIND"), TextXAlignment = Enum.TextXAlignment.Left, FontFace = U.title, TextSize = 20, TextColor3 = U.sakura, Parent = book })
	new("TextLabel", { LayoutOrder = 1, Size = UDim2.new(1, 0, 0, 34), Text = T("Mannequin rouge : ton combo tient. Flèche : saut + coup.", "Red dummy: your combo holds. Arrow: jump + hit."), TextWrapped = true, TextXAlignment = Enum.TextXAlignment.Left, TextSize = 14, TextColor3 = U.dim, Parent = book })
	for n, seq in Config.Routes[id] or {} do
		local row = new("Frame", { LayoutOrder = n + 1, Size = UDim2.new(1, 0, 0, 28), AutomaticSize = Enum.AutomaticSize.Y, BackgroundTransparency = 1, Parent = book }, { new("UIListLayout", { FillDirection = Enum.FillDirection.Horizontal, Wraps = true, Padding = UDim.new(0, 5), SortOrder = Enum.SortOrder.LayoutOrder }) })
		local r = { seq = seq, at = 1, n = 0, chips = {} }
		for i, x in seq do
			local s = type(x) == "string" and tonumber(string.match(x, "^s(%d)$"))
			local ro = s and ROLE[Config.Roster[id].skills[s].role]
			r.chips[i] = chip(row, i, type(x) == "number" and "×" .. x or s and Hud.icons[id][s] or WORD[x], ro and ro[2] or type(x) == "number" and U.paper or U.gold)
		end
		routes[n] = r
	end
end
local function lit(r) for i, c in r.chips do c.BackgroundTransparency = i < r.at and 0 or 0.6 c.BackgroundColor3 = i < r.at and U.red or U.ink end end
function Hud.route(tag, v)
	if not book.Visible or not tag then return end
	routeFoe = v
	for _, r in routes do
		if r.done then continue end
		local want = r.seq[r.at]
		if tag == r.seq[r.at - 1] then continue end -- une technique à plusieurs coups ne compte qu'une fois
		if type(want) == "number" and tag == "m" then
			r.n += 1
			if r.n >= want then r.at, r.n = r.at + 1, 0 end
		elseif tag == want then r.at, r.n = r.at + 1, 0
		else
			r.at, r.n = 1, 0
			if tag == r.seq[1] then r.at = 2 elseif tag == "m" and type(r.seq[1]) == "number" then r.n = 1 end
		end
		if r.at > #r.seq then
			r.done = true
			task.delay(1.6, function() r.done, r.at, r.n = nil, 1, 0 lit(r) end)
			Hud.shout(T("COMBO !", "COMBO!"), "", U.gold, 1)
			Sfx.play("gong", nil, 0.4, 1.4)
		end
		lit(r)
	end
end
local feedN = 0
function Hud.feed(a, b, mine)
	feedN += 1
	local l = new("TextLabel", { LayoutOrder = feedN, Size = UDim2.fromOffset(20, 26), AutomaticSize = Enum.AutomaticSize.X, BackgroundTransparency = mine and 0.1 or 0.45, BackgroundColor3 = mine and U.red or U.ink, FontFace = U.bold, TextSize = 16, Text = a .. "  ›  " .. b, Parent = feed }, { corner(5), new("UIPadding", { PaddingLeft = UDim.new(0, 10), PaddingRight = UDim.new(0, 10) }) })
	task.delay(5, l.Destroy, l)
	local n = {}
	for _, c in feed:GetChildren() do if c:IsA("TextLabel") then table.insert(n, c) end end
	if #n > 5 then table.sort(n, function(x, y) return x.LayoutOrder < y.LayoutOrder end) n[1]:Destroy() end
end
function Hud.gain(n, why)
	local label = ({ ko = "K.O.", assist = T("Aide", "Assist"), round = T("Manche jouée", "Round played"), win = T("Victoire", "Victory"), tutorial = T("Entraînement réussi", "Training complete") })[why] or ""
	local l = new("TextLabel", { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.66), Size = UDim2.fromOffset(400, 30), FontFace = U.title, TextSize = 28, TextColor3 = U.gold, Text = "+" .. n .. " ◆  " .. label, Parent = gui }, { U.outline(2) })
	l.UIStroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Contextual
	tween(l, 1.4, { Position = UDim2.fromScale(0.5, 0.6) })
	task.delay(1, function() tween(l, 0.4, { TextTransparency = 1 }) tween(l.UIStroke, 0.4, { Transparency = 1 }) end)
	task.delay(1.5, l.Destroy, l)
	Sfx.play("click", nil, 0.5, 1.5)
end
local frame = new("Frame", { Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, Parent = veil })
local hurt = new("Frame", { Size = UDim2.fromScale(1, 1), BackgroundColor3 = U.red, BackgroundTransparency = 1, Parent = veil }, { new("UIGradient", { Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0), NumberSequenceKeypoint.new(0.22, 1), NumberSequenceKeypoint.new(0.78, 1), NumberSequenceKeypoint.new(1, 0) }) }) })
function Hud.impact(color) frame.BackgroundColor3, frame.BackgroundTransparency = color, 0.35 tween(frame, 0.35, { BackgroundTransparency = 1 }) end
function Hud.hurt() hurt.BackgroundTransparency = 0.45 tween(hurt, 0.4, { BackgroundTransparency = 1 }) end

---------------------------------------------------------------- tutoriel
local tut = new("Frame", { AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 12), Size = UDim2.fromOffset(620, 112), BackgroundTransparency = 0.12, Visible = false, Parent = gui }, { corner(14), U.stroke(U.sakura, 2, 0.2) })
local tutStep = new("TextLabel", { Position = UDim2.fromOffset(20, 10), Size = UDim2.fromOffset(200, 18), TextXAlignment = Enum.TextXAlignment.Left, FontFace = U.bold, TextSize = 15, TextColor3 = U.sakura, Parent = tut })
local tutTitle = new("TextLabel", { Position = UDim2.fromOffset(20, 28), Size = UDim2.new(1, -40, 0, 34), TextXAlignment = Enum.TextXAlignment.Left, FontFace = U.title, TextSize = 28, Parent = tut })
local tutText = new("TextLabel", { Position = UDim2.fromOffset(20, 64), Size = UDim2.new(1, -40, 0, 22), TextXAlignment = Enum.TextXAlignment.Left, TextSize = 18, TextColor3 = U.dim, Parent = tut })
local tutBar = new("Frame", { Position = UDim2.new(0, 20, 1, -14), Size = UDim2.new(0, 0, 0, 5), BackgroundColor3 = U.sakura, Parent = tut }, { corner(3) })
local skip = new("TextButton", { AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -14, 0, 10), Size = UDim2.fromOffset(150, 28), BackgroundColor3 = U.paper, BackgroundTransparency = 0.88, FontFace = U.bold, TextSize = 15, Text = T("Passer au combat ›", "Skip to the fight ›"), Parent = tut }, { corner(7) })
Hud.skip = skip
-- flèche au-dessus du mannequin visé par l'étape
local arrow = new("BillboardGui", { Name = "Fleche", ResetOnSpawn = false, Size = UDim2.fromOffset(60, 60), StudsOffset = Vector3.new(0, 0, 2.5), LightInfluence = 0, Enabled = false, Parent = pg }, { new("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromOffset(26, 26), Rotation = 45, BackgroundColor3 = U.sakura }, { corner(5), U.stroke(U.ink, 3) }) })
local GOAL = { [1] = "Mannequin_libre", [2] = "Mannequin_libre", [4] = "Mannequin_attaque", [5] = "Mannequin_libre" }
local function point(n)
	local m = GOAL[n] and workspace.Fighters:FindFirstChild(GOAL[n])
	arrow.Adornee, arrow.Enabled = m and m:FindFirstChild("Head"), m ~= nil
end
local function tutorial()
	local n = me:GetAttribute("Tut") or 0
	tut.Visible = n > 0
	point(n)
	if n == 0 then return end
	local k = Hud.key
	local S = {
		{ T("Frappe le mannequin", "Hit the dummy"), k("m1") .. T(" ×5 : le cinquième coup projette.", " ×5: the fifth blow sends it flying."), 5 },
		{ T("Ton premier combo", "Your first combo"), k("m1") .. " ×3, " .. T("puis SAUT + ", "then JUMP + ") .. k("m1") .. T(" : il reste au sol. Continue à frapper !", ": it stays down. Keep hitting!"), 3 },
		{ T("Esquive", "Dash"), k("dash") .. T(" en te déplaçant : tu es intouchable un instant.", " while moving: you can't be hit for a moment."), 2 },
		{ T("Garde un coup", "Block a hit"), T("Va devant le mannequin qui attaque (à droite) et maintiens ", "Face the attacking dummy (on the right) and hold ") .. k("block") .. ".", 1 },
		{ T("Lance une technique", "Use a skill"), T("Vise le mannequin et appuie sur ", "Aim at the dummy and press ") .. (touch() and T("la première icône", "the first icon") or k(1)) .. ".", 1 },
		{ T("Éveille-toi", "Awaken"), T("Ta jauge dorée est pleine : ", "Your gold gauge is full: ") .. k("awaken") .. ".", 1 },
		{ T("Technique ultime", "Ultimate"), T("L'Éveil débloque la quatrième technique : ", "Awakening unlocks your fourth skill: ") .. (touch() and T("la dernière icône", "the last icon") or k(4)) .. ".", 1 },
	}
	local s = S[n]
	if not s then return end
	tutStep.Text = T("ENTRAÎNEMENT ", "TRAINING ") .. n .. " / 7"
	tutTitle.Text, tutText.Text = s[1], s[2]
	local done = (n - 1 + math.min(1, (me:GetAttribute("TutCount") or 0) / s[3])) / 7
	tween(tutBar, 0.3, { Size = UDim2.new(done, -40 * done, 0, 5) })
end
me:GetAttributeChangedSignal("Tut"):Connect(function() tutorial() if (me:GetAttribute("Tut") or 0) > 1 then Sfx.play("gong", nil, 0.25, 1.6) end end)
me:GetAttributeChangedSignal("TutCount"):Connect(tutorial)

---------------------------------------------------------------- fin de manche
local res = new("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromOffset(640, 450), BackgroundTransparency = 0.08, Visible = false, ZIndex = 10, Parent = gui }, { corner(18), U.stroke(U.gold, 2.5, 0.2) })
local resTitle = new("TextLabel", { Position = UDim2.fromOffset(0, 20), Size = UDim2.new(1, 0, 0, 60), FontFace = U.title, TextSize = 50, TextColor3 = U.gold, Parent = res })
local resList = new("Frame", { Position = UDim2.fromOffset(40, 96), Size = UDim2.new(1, -80, 0, 330), BackgroundTransparency = 1, Parent = res }, { new("UIListLayout", { Padding = UDim.new(0, 7) }) })
function Hud.results(list)
	for _, c in resList:GetChildren() do if c:IsA("Frame") then c:Destroy() end end
	local first = list[1]
	local won = first and first.user == me.UserId and first.pts > 0
	resTitle.Text = won and T("TU REMPORTES LA MANCHE", "YOU WIN THE ROUND") or first and (first.name .. T(" L'EMPORTE", " WINS")) or T("FIN DE MANCHE", "ROUND OVER")
	resTitle.TextSize = #resTitle.Text > 24 and 38 or 50
	for i, r in list do
		if i > 6 then break end
		local mineRow = r.user == me.UserId
		local info = Config.Roster[r.id]
		local f = new("Frame", { LayoutOrder = i, Size = UDim2.new(1, 0, 0, 47), BackgroundColor3 = mineRow and U.sakura or U.paper, BackgroundTransparency = mineRow and 0.65 or 0.93, Parent = resList }, { corner(8) })
		new("TextLabel", { Size = UDim2.fromOffset(56, 47), Text = tostring(i), FontFace = U.title, TextSize = 30, TextColor3 = i == 1 and U.gold or U.dim, Parent = f })
		new("TextLabel", { Position = UDim2.fromOffset(56, 0), Size = UDim2.fromOffset(44, 47), Text = info.kanji, FontFace = U.bold, TextSize = 28, TextColor3 = info.color, Parent = f })
		new("TextLabel", { Position = UDim2.fromOffset(108, 0), Size = UDim2.fromOffset(300, 47), Text = r.name .. (r.bot and T("  (robot)", "  (bot)") or ""), TextXAlignment = Enum.TextXAlignment.Left, FontFace = U.bold, TextSize = 22, TextTruncate = Enum.TextTruncate.AtEnd, Parent = f })
		new("TextLabel", { AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -18, 0, 0), Size = UDim2.fromOffset(120, 47), Text = r.pts .. (r.pts > 1 and " pts" or " pt"), TextXAlignment = Enum.TextXAlignment.Right, FontFace = U.title, TextSize = 26, Parent = f })
	end
	res.Visible = true
	res.Position = UDim2.fromScale(0.5, 0.56)
	tween(res, 0.4, { Position = UDim2.fromScale(0.5, 0.5) }, Enum.EasingStyle.Back)
	Sfx.play("gong", nil, 0.7, 0.9)
end
function Hud.round() res.Visible = false end

---------------------------------------------------------------- étiquettes au-dessus des autres
local tags = {}
local function tagged(m, g) -- l'éclipse cache les noms, sauf celui du roi ; le voile de Kage cache toujours
	local h = m:FindFirstChildOfClass("Humanoid")
	local night = m:GetAttribute("Zone") == "arena" and workspace:GetAttribute("Season") == "Kage" and not m:GetAttribute("Crown")
	g.Enabled = h ~= nil and h.Health > 0 and m:GetAttribute("Veil") == nil and not night and not me:GetAttribute("Cine")
end
workspace:GetAttributeChangedSignal("Season"):Connect(function() for m, g in tags do tagged(m, g) end end)
me:GetAttributeChangedSignal("Cine"):Connect(function() for m, g in tags do tagged(m, g) end end)
function Hud.tag(m)
	local head = m:WaitForChild("Head", 10)
	if not head or m == me.Character then return end
	local g = new("BillboardGui", { Name = "Tag", Adornee = head, Size = UDim2.fromScale(6.4, 1.5), StudsOffsetWorldSpace = Vector3.new(0, 2.5, 0), MaxDistance = 95, DistanceLowerLimit = 32, LightInfluence = 0, Parent = head })
	local n = new("TextLabel", { Size = UDim2.fromScale(1, 0.62), TextScaled = true, FontFace = U.bold, Text = (m:GetAttribute("Label") or m.Name) .. (m:GetAttribute("Bot") and T("  · robot", "  · bot") or ""), Parent = g }, { new("UIStroke", { Thickness = 1.6, Color = U.ink }) })
	local kind = m:GetAttribute("Dummy")
	if kind then n.Text = ({ libre = T("Frappe-moi", "Hit me"), garde = T("Je me protège", "I block"), attaque = T("J'attaque", "I attack") })[kind] end
	local b = new("Frame", { Position = UDim2.fromScale(0.06, 0.7), Size = UDim2.fromScale(0.88, 0.2), BackgroundTransparency = 0.2, Parent = g }, { new("UICorner", { CornerRadius = UDim.new(0.5, 0) }) })
	local f = new("Frame", { Size = UDim2.fromScale(1, 1), BackgroundColor3 = U.red, Parent = b }, { new("UICorner", { CornerRadius = UDim.new(0.5, 0) }) })
	local h = m:WaitForChild("Humanoid")
	local function up() f.Size = UDim2.fromScale(math.clamp(h.Health / h.MaxHealth, 0, 1), 1) tagged(m, g) end
	tags[m] = g
	m.Destroying:Once(function() tags[m] = nil end)
	m:GetAttributeChangedSignal("Crown"):Connect(function() tagged(m, g) end)
	h.HealthChanged:Connect(up)
	up()
	m:GetAttributeChangedSignal("Veil"):Connect(function() tagged(m, g) end)
end

---------------------------------------------------------------- rafraîchissement
local shown, nextBoard, lastHp = nil, 0, 100
RunService.RenderStepped:Connect(function()
	local t = now()
	local ends, phase = workspace:GetAttribute("Ends") or 0, workspace:GetAttribute("Phase")
	local zone = me:GetAttribute("Zone")
	gui.Enabled = (zone == "arena" or zone == "dojo") and not me:GetAttribute("Cine")
	if not gui.Enabled then return end
	top.Visible, board.Visible, feed.Visible, reign.Visible = zone == "arena", zone == "arena", zone == "arena", zone == "arena" and phase == "fight"
	local left = math.max(0, math.ceil(ends - t))
	timer.Text = string.format("%d:%02d", left // 60, left % 60)
	timer.TextColor3 = left <= 10 and phase == "fight" and U.red or U.paper
	phaseText.Text = phase == "results" and T("PROCHAINE MANCHE", "NEXT ROUND") or T("MÊLÉE", "FREE FOR ALL")
	purse.Text = "◆ " .. (me:GetAttribute("Shards") or 0)
	menuBtn.Text = touch() and "MENU" or Hud.key("menu") .. T("  ·  Changer", "  ·  Switch")
	menuBtn.Position = UDim2.new(0, 16, 0, touch() and 70 or 236)
	feed.Position = UDim2.new(0, 16, 0, touch() and 112 or 74)
	if arrow.Enabled then arrow.StudsOffsetWorldSpace = Vector3.new(0, 4.6 + math.sin(t * 5) * 0.3, 0) end
	if combo.Visible and t - comboAt > 1.4 then combo.Visible = false end
	if t > nextBoard then
		nextBoard = t + 0.4
		local list = {}
		for _, m in workspace.Fighters:GetChildren() do if m:GetAttribute("Zone") == "arena" then table.insert(list, m) end end
		table.sort(list, function(a, b) local x, y = a:GetAttribute("Pts") or 0, b:GetAttribute("Pts") or 0 if x == y then return (a:GetAttribute("Label") or "") < (b:GetAttribute("Label") or "") end return x > y end)
		local max = touch() and 3 or 6
		local season, king = Config.Seasons[workspace:GetAttribute("Season") or ""], nil
		for _, x in list do if x:GetAttribute("Crown") then king = x end end
		if season and king then
			local you = king == me.Character
			reign.Text = P(season) .. "   ·   " .. (you and T("TU PORTES LA COURONNE", "YOU WEAR THE CROWN") or T("ROI : ", "KING: ") .. string.upper(king:GetAttribute("Label") or king.Name) .. T("  (2 points)", "  (2 points)"))
			reign.TextColor3 = you and U.gold or Config.Roster[king:GetAttribute("Fighter")].light
		else
			reign.Text, reign.TextColor3 = T("Premier K.O. = la couronne", "First K.O. = the crown"), U.sakura
		end
		for i, r in rows do
			local m = list[i]
			r.f.Visible = m ~= nil and i <= max
			if m then
				local info = Config.Roster[m:GetAttribute("Fighter")]
				r.n.Text, r.k.Text = m:GetAttribute("Label") or m.Name, tostring(m:GetAttribute("Pts") or 0)
				r.i.Text, r.i.TextColor3 = info.kanji, info.color
				r.f.BackgroundColor3 = m == me.Character and U.sakura or U.ink
				r.n.TextColor3 = i == 1 and (m:GetAttribute("Pts") or 0) > 0 and U.gold or U.paper
			end
		end
	end
	local m = me.Character
	local h = m and m:FindFirstChildOfClass("Humanoid")
	if not h then return end
	local id = m:GetAttribute("Fighter")
	local info = Config.Roster[id]
	if shown ~= m then
		shown, form = m, nil
		plate.Text, plate.TextColor3 = info.name, info.light
		hp.fill.BackgroundColor3 = info.color
		for i = 1, 4 do
			slots[i].icon.Text, slots[i].icon.TextColor3 = Hud.icons[id][i], info.light
			names[i].Text = P(info.skills[i])
			local ro = ROLE[info.skills[i].role] or { { fr = "ULTIME", en = "ULTIMATE" }, info.light }
			roles[i].Text, roles[i].TextColor3 = P(ro[1]), ro[2]
		end
		lastHp = h.Health
		layout()
		tutorial()
	end
		local dojo = zone == "dojo" and ((me:GetAttribute("Tut") or 0) == 0 or me:GetAttribute("Tut") == 2) and not touch()
		book.Visible = dojo
		if dojo and routeId ~= m:GetAttribute("Fighter") then writeBook(m:GetAttribute("Fighter")) end
		if routeFoe and (not routeFoe.Parent or (routeFoe:GetAttribute("Stun") or 0) + 0.2 < t) then -- le combo est tombé
			routeFoe = nil
			for _, r in routes do if not r.done then r.at, r.n = 1, 0 lit(r) end end
		end
		if h.Health < lastHp - 0.5 then Hud.hurt() end
	lastHp = h.Health
	hpText.Text = math.ceil(h.Health) .. " / " .. h.MaxHealth
	setBar(hp, h.Health / h.MaxHealth)
	setBar(guard, (m:GetAttribute("Guard") or 100) / 100)
	local awake = (m:GetAttribute("Awake") or 0) - t
	if info.awake and form ~= (awake > 0) then -- les techniques changent avec la forme
		form = awake > 0
		for i = 1, 4 do
			local sk = Config.skills(id, form)[i]
			slots[i].icon.Text, names[i].Text = (form and Hud.icons[id .. "Eveil"] or Hud.icons[id])[i], P(sk)
			local ro = ROLE[sk.role] or { { fr = "ULTIME", en = "ULTIMATE" }, info.light }
			roles[i].Text, roles[i].TextColor3 = P(ro[1]), ro[2]
			if form then slots[i].icon.TextSize = 62 tween(slots[i].icon, 0.5, { TextSize = 39 }, Enum.EasingStyle.Back) end
		end
	end
	local en = m:GetAttribute("Energy") or 0
	setBar(energy, awake > 0 and awake / Config.Awake.time or en / 100)
	local function cool(s, untilT, total, locked)
		local l = math.max(0, untilT - t)
		s.shade.Size = UDim2.fromScale(1, locked and 1 or math.clamp(l / total, 0, 1))
		s.cd.Text = not locked and l > 0 and (l < 1 and string.format("%.1f", l) or tostring(math.ceil(l))) or ""
		s.icon.TextTransparency = (l > 0 or locked) and 0.6 or 0
		s.st.Color = (l > 0 or locked) and U.dim or info.color
		s.st.Transparency = (l > 0 or locked) and 0.6 or 0.1
	end
	for i = 1, 4 do
		local sk = Config.skills(id, awake > 0)[i]
		cool(slots[i], m:GetAttribute("CD" .. i) or 0, sk.cd * (awake > 0 and Config.Awake.cooldown or 1), sk.ult and awake <= 0)
	end
	cool(extra.dash, m:GetAttribute("DashAt") or 0, Config.Dash.cooldown, false)
	local ready = en >= 100 and awake <= 0
	cool(extra.awaken, 0, 1, not ready)
	if ready then extra.awaken.st.Color = U.gold extra.awaken.b.Rotation = math.sin(t * 8) * 4 else extra.awaken.b.Rotation = 0 end
	local stunned = (m:GetAttribute("Stun") or 0) > t + 0.15 and (m:GetAttribute("Down") or 0) < t and (m:GetAttribute("Burst") or 0) < t
	burstTag.Visible = stunned and h.Health > 0 and zone == "arena"
	burstTag.Text = Hud.key("dash") .. T(" : SE DÉGAGER", ": BREAK FREE")
end)
UIS:GetPropertyChangedSignal("PreferredInput"):Connect(function() layout() tutorial() end)
gui:GetPropertyChangedSignal("AbsoluteSize"):Connect(function() task.defer(layout) end)
pg.ChildAdded:Connect(function(c) if c.Name == "TouchGui" then task.delay(0.5, layout) end end)
layout()
return Hud
