-- Sons et musique.
local SoundService = game:GetService("SoundService")
local Config = require(game:GetService("ReplicatedStorage").Shared.Config)
local S = {}
local fx = Instance.new("SoundGroup") fx.Name, fx.Volume, fx.Parent = "Effets", 0.8, SoundService
local mu = Instance.new("SoundGroup") mu.Name, mu.Volume, mu.Parent = "Musique", 0.5, SoundService
local bank = {}
for name, ids in Config.Sounds do
	bank[name] = {}
	for i, id in ids do
		local s = Instance.new("Sound")
		s.SoundId, s.SoundGroup, s.RollOffMaxDistance, s.RollOffMinDistance, s.RollOffMode = "rbxassetid://" .. id, fx, 130, 12, Enum.RollOffMode.InverseTapered
		s.Parent = SoundService
		bank[name][i] = s
	end
end
local host = Instance.new("Folder") host.Name, host.Parent = "FxSons", workspace
local tracks = {}
for name, id in Config.Music do
	local s = Instance.new("Sound")
	s.SoundId, s.SoundGroup, s.Looped, s.Volume, s.Parent = "rbxassetid://" .. id, mu, true, 0, SoundService
	tracks[name] = s
end
function S.play(name: string, at: Vector3?, vol: number?, pitch: number?)
	local list = bank[name]
	if not list then return end
	local s = list[math.random(#list)]:Clone()
	s.Volume, s.PlaybackSpeed = vol or 0.6, (pitch or 1) * (0.94 + math.random() * 0.12)
	if at then
		local a = Instance.new("Attachment")
		a.WorldPosition, a.Parent = at, workspace.Terrain
		s.Parent = a
		s:Play()
		task.delay(6, a.Destroy, a)
	else
		s.Parent = SoundService
		s:Play()
		task.delay(6, s.Destroy, s)
	end
end
function S.music(name)
	for n, s in tracks do
		if n == name then
			if not s.IsPlaying then s:Play() end
			game:GetService("TweenService"):Create(s, TweenInfo.new(1.6), { Volume = 0.55 }):Play()
		else
			game:GetService("TweenService"):Create(s, TweenInfo.new(1.2), { Volume = 0 }):Play()
		end
	end
end
function S.muted(on) mu.Volume = on and 0 or 0.5 end
return S
