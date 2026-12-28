-- Plateau de tournage, côté joueur : cache l'interface et tient la caméra du plan. Absent du jeu livré.
local RS, RunService = game:GetService("ReplicatedStorage"), game:GetService("RunService")
local me = game:GetService("Players").LocalPlayer
local Plans = require(RS:WaitForChild("Plans"))
RunService:BindToRenderStep("Plateau", Enum.RenderPriority.Camera.Value + 2, function()
	local p = Plans[workspace:GetAttribute("Plan") or ""]
	if not p then return end
	local cam = workspace.CurrentCamera
	local t = math.clamp(workspace:GetServerTimeNow() - (workspace:GetAttribute("PlanT") or math.huge), 0, p.dur)
	local oeil, vise, fov = p.cam(t)
	cam.CameraType, cam.CFrame, cam.FieldOfView = Enum.CameraType.Scriptable, CFrame.lookAt(oeil, vise), fov
	for _, m in workspace.Fighters:GetChildren() do local h = m:FindFirstChild("Head") local g = h and h:FindFirstChild("Tag") if g then g.Enabled = false end end
end)
-- l'interface se rallume seule à chaque image : pendant un plan, on la sort du jeu
local PG = me:WaitForChild("PlayerGui")
local dehors = {}
local clap = Instance.new("ScreenGui")
clap.Name, clap.IgnoreGuiInset, clap.DisplayOrder, clap.ResetOnSpawn, clap.Enabled = "Clap", true, 99, false, false
local blanc = Instance.new("Frame")
blanc.Size, blanc.BackgroundColor3, blanc.BorderSizePixel, blanc.Parent = UDim2.fromScale(1, 1), Color3.new(1, 1, 1), 0, clap
clap.Parent = PG
RunService.RenderStepped:Connect(function()
	if not workspace:GetAttribute("Plan") then
		clap.Enabled = false
		for g in dehors do g.Parent = PG end
		table.clear(dehors)
		return
	end
	for _, nom in { "Hud", "Menu", "Fondu", "Fleche", "Cible" } do
		local g = PG:FindFirstChild(nom)
		if g then dehors[g] = true g.Parent = nil end
	end
	local t = workspace:GetServerTimeNow() - (workspace:GetAttribute("PlanT") or 0)
	clap.Enabled = t > -0.15 and t < 0 -- éclair blanc : repère de montage
end)
