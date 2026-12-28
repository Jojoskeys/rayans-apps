-- Petite boîte à outils d'interface : couleurs, polices, création rapide.
local TweenService = game:GetService("TweenService")
local U = {}
local rgb = Color3.fromRGB
U.ink, U.paper, U.sakura, U.red, U.gold, U.dim = rgb(20, 15, 27), rgb(250, 242, 232), rgb(255, 150, 184), rgb(234, 66, 56), rgb(247, 200, 92), rgb(176, 162, 184)
U.title = Font.new("rbxasset://fonts/families/Oswald.json", Enum.FontWeight.Bold)
U.body = Font.new("rbxasset://fonts/families/BuilderSans.json", Enum.FontWeight.Medium)
U.bold = Font.new("rbxasset://fonts/families/BuilderSans.json", Enum.FontWeight.Bold)

function U.new(class, props, kids)
	local o = Instance.new(class)
	if o:IsA("GuiObject") then o.BorderSizePixel = 0 o.BackgroundColor3 = U.ink end
	if class == "TextLabel" or class == "TextButton" then
		o.BackgroundTransparency, o.FontFace, o.TextColor3, o.TextSize, o.Text = class == "TextLabel" and 1 or 0, U.body, U.paper, 20, ""
		if class == "TextButton" then o.AutoButtonColor = false end
	end
	local parent = props.Parent
	for k, v in props do if k ~= "Parent" then o[k] = v end end
	for _, c in kids or {} do c.Parent = o end
	o.Parent = parent
	return o
end
function U.corner(r) return U.new("UICorner", { CornerRadius = UDim.new(0, r) }) end
function U.stroke(c, t, a) return U.new("UIStroke", { Color = c, Thickness = t or 2, Transparency = a or 0, ApplyStrokeMode = Enum.ApplyStrokeMode.Border }) end
function U.outline(t) return U.new("UIStroke", { Color = U.ink, Thickness = t or 2, Transparency = 0.15 }) end
function U.tween(o, time, props, style, dir)
	local t = TweenService:Create(o, TweenInfo.new(time, style or Enum.EasingStyle.Quint, dir or Enum.EasingDirection.Out), props)
	t:Play()
	return t
end
-- Échelle commune : maquette dessinée pour un écran de 900 px de haut.
function U.scale(gui, min, max)
	local s = U.new("UIScale", { Parent = gui })
	local cam = workspace.CurrentCamera
	local function fit()
		local v = cam.ViewportSize
		s.Scale = math.clamp(math.min(v.Y / 900, v.X / 1500), min or 0.5, max or 1.5)
	end
	cam:GetPropertyChangedSignal("ViewportSize"):Connect(fit)
	fit()
	return s
end
return U
