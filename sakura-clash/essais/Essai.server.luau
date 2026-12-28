-- Prise d'essai : absente du jeu livré. ServerStorage.Essai:Invoke("code") exécute du code avec accès au combat.
local S = game:GetService("ServerScriptService"):WaitForChild("Server")
while not workspace:GetAttribute("Ready") do task.wait() end
local env = { Combat = require(S.Combat), Skills = require(S.Skills), Bots = require(S.Bots), Data = require(S.Data), Seasons = require(S.Seasons), Map = require(S.Map), Config = require(game.ReplicatedStorage.Shared.Config) }
local f = Instance.new("BindableFunction")
f.Name = "Essai"
f.OnInvoke = function(code)
	local fn, err = loadstring(code)
	if not fn then return "SYNTAXE " .. tostring(err) end
	setfenv(fn, setmetatable({ env = env }, { __index = function(_, k) return env[k] or getfenv(0)[k] end }))
	local r = table.pack(pcall(fn))
	return if r[1] then r[2] else "ERREUR " .. tostring(r[2])
end
f.Parent = game:GetService("ServerStorage")
