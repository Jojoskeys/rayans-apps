-- Sauvegarde : une clé par joueur. Dans Studio, tout reste en mémoire (aucune vraie donnée touchée).
local RunService = game:GetService("RunService")
local Players = game:GetService("Players")
local Data = {}
local cache = {}
local store
if not RunService:IsStudio() then
	local ok, s = pcall(function() return game:GetService("DataStoreService"):GetDataStore("SakuraClash_v1") end)
	store = ok and s or nil
end
local function fresh() return { shards = 0, owned = { Homura = true, Shiden = true }, kos = 0, wins = 0, tut = false, last = "Homura" } end
local function key(p) return "player_" .. p.UserId end

function Data.load(p: Player)
	local d, loaded = fresh(), store == nil
	if store then
		for try = 1, 4 do
			local ok, v = pcall(function() return store:GetAsync(key(p)) end)
			if ok then
				loaded = true
				if type(v) == "table" then for k, x in v do d[k] = x end end
				break
			end
			task.wait(try)
		end
	end
	d.ok = loaded -- si la lecture a échoué, on n'écrasera jamais l'ancienne sauvegarde
	if not p.Parent then return nil end
	cache[p] = d
	return d
end
function Data.get(p: Player) return cache[p] end
function Data.save(p: Player)
	local d = cache[p]
	if not d or not d.ok or not store then return end
	local copy = table.clone(d)
	copy.ok = nil
	for try = 1, 3 do
		if pcall(function() store:UpdateAsync(key(p), function() return copy, { p.UserId } end) end) then return end
		task.wait(try)
	end
	warn("Sauvegarde impossible pour", p.UserId)
end
function Data.drop(p: Player) Data.save(p) cache[p] = nil end

task.spawn(function()
	while task.wait(120) do for _, p in Players:GetPlayers() do task.spawn(Data.save, p) end end
end)
game:BindToClose(function()
	local left = 0
	for p in cache do left += 1 task.spawn(function() Data.save(p) left -= 1 end) end
	local t = os.clock()
	while left > 0 and os.clock() - t < 25 do task.wait() end
end)
return Data
