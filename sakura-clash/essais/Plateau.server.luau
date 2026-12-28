-- Plateau de tournage, côté serveur : workspace:SetAttribute("Plan", "coup") joue un plan. Absent du jeu livré.
local RS = game:GetService("ReplicatedStorage")
local S = game:GetService("ServerScriptService"):WaitForChild("Server")
while not workspace:GetAttribute("Ready") do task.wait() end
local Plans, Rig, Config = require(RS:WaitForChild("Plans")), require(RS.Shared.Rig), require(RS.Shared.Config)
local E = { Combat = require(S.Combat), Bots = require(S.Bots), Seasons = require(S.Seasons) }
local troupe, n = {}, 0
local function vider()
	for _, f in troupe do E.Combat.remove(f) f.model:Destroy() end
	troupe = {}
	E.Seasons.drop()
end
workspace:GetAttributeChangedSignal("Plan"):Connect(function()
	local p = Plans[workspace:GetAttribute("Plan") or ""]
	vider()
	n += 1
	local moi = n
	if not p then return end
	Config.Fighters = 0 -- pas de robots sur le plateau
	Config.Season.grace, Config.Season.every = p.grace or 1e6, 1e6
	for _, j in game:GetService("Players"):GetPlayers() do j:SetAttribute("Zone", p.zone or "arena") end
	for _, f in table.clone(E.Bots.list) do E.Combat.remove(f) f.model:Destroy() end
	table.clear(E.Bots.list)
	workspace:SetAttribute("Ends", E.Combat.now() + 3600)
	for i, a in p.acteurs or {} do
		local m = Rig.make(a[1])
		m.Name = "Acteur" .. i
		m:SetAttribute("Label", a[1]) m:SetAttribute("Bot", true) m:SetAttribute("Zone", "arena")
		local pos = a[2] + Vector3.new(0, 3.05, 0)
		m:PivotTo(CFrame.lookAt(pos, pos + a[3]))
		local f = E.Combat.add(m, nil, { zone = "arena", bot = true, label = a[1] })
		m.Parent = workspace.Fighters
		m.HumanoidRootPart:SetNetworkOwner(nil)
		f.ifr = 0
		troupe[i] = f
	end
	task.wait(1.2)
	if n ~= moi then return end
	if p.avant then p.avant(E, troupe) task.wait(p.attente or 1) end
	local T = E.Combat.now() + 0.3
	workspace:SetAttribute("PlanT", T)
	for _, acte in p.actes or {} do
		task.delay(T + acte[1] - E.Combat.now(), function() if n == moi then acte[2](E, troupe) end end)
	end
end)
