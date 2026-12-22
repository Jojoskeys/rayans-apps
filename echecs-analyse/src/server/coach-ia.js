'use strict';
/** IA locale du coach : Ollama sur ce PC. Facultative : sans elle, l'app garde les explications calculées. */
const { SCHEMA, SYSTEM, promptFor, checkText } = require('../core/coach-texte');

// Toujours ce PC : OLLAMA_HOST est ignoré, sinon les réponses du joueur pourraient partir vers une autre machine.
const OLLAMA = 'http://127.0.0.1:11434';

function createCoachIa({ fetchImpl = globalThis.fetch, model = process.env.ANALYSE_ECHECS_MODELE || 'qwen3:14b', timeoutMs = 120000 } = {}) {
  /** { texte } ou { raison } (phrase à afficher). */
  async function explain(facts, answer) {
    for (const temperature of [0.2, 0.6]) {
      let res;
      try {
        res = await fetchImpl(`${OLLAMA}/api/chat`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(timeoutMs),
          body: JSON.stringify({
            model, stream: false, think: false, format: SCHEMA, keep_alive: '5m', options: { temperature, num_predict: 400 },
            messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: promptFor(facts, answer) }],
          }),
        });
        if (res.status === 404) return { raison: `Le modèle ${model} n’est pas installé dans Ollama.` };
        if (!res.ok) return { raison: `L’IA locale a répondu une erreur (${res.status}).` };
        const j = await res.json();
        const texte = checkText((j.message && j.message.content) || '', facts, answer);
        if (texte) return { texte };
      } catch (e) {
        return { raison: e.name === 'TimeoutError' ? 'L’IA locale est trop lente en ce moment.' : 'L’IA locale n’est pas lancée (ouvrez Ollama).' };
      }
    }
    return { raison: 'L’IA a cité un élément absent de l’analyse : son texte a été écarté.' };
  }
  return { explain, model };
}

module.exports = { createCoachIa, OLLAMA };
