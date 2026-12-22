const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createStore } = require('../../src/server/store.js');

test('fichier abîmé : mis de côté, copie de secours lue', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'store-'));
  const s = createStore(dir);
  s.saveArchives('Moi', { username: 'Moi', months: { a: 1 } });
  s.saveArchives('Moi', { username: 'Moi', months: { a: 2 } });
  const f = path.join(dir, 'joueurs', 'moi', 'archives.json');
  fs.writeFileSync(f, '{"username":"M');
  assert.strictEqual(s.loadArchives('Moi').months.a, 1);
  assert.ok(fs.existsSync(`${f}.abime`));
  s.saveArchives('Moi', { username: 'Moi', months: { a: 3 } });
  assert.strictEqual(s.loadArchives('Moi').months.a, 3);
  assert.strictEqual(JSON.parse(fs.readFileSync(`${f}.bak`, 'utf8')).months.a, 1);
  fs.rmSync(dir, { recursive: true });
});
