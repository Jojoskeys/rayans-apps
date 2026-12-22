// IA locale : Ollama tourne sur le PC (http://127.0.0.1:11434), rien ne part sur Internet. Le modèle reçoit la
// phrase de Rayan et le contexte, et doit répondre dans la forme imposée (SCHEMA_REPONSE).
import { lireReponse, SCHEMA_REPONSE, type ReponseIA } from "../core/assistant.ts";

// Toujours ce PC : OLLAMA_HOST est ignoré, sinon la phrase et le planning pourraient partir vers une autre machine.
export const OLLAMA = "http://127.0.0.1:11434";
export const MODELE = process.env.AUJOURDHUI_MODELE || "qwen3:14b";

export class IaIndisponible extends Error {}

export async function demanderIA(systeme: string, phrase: string, fetchFn: typeof fetch = fetch): Promise<ReponseIA> {
  let res: Response;
  try {
    res = await fetchFn(`${OLLAMA}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODELE,
        stream: false,
        think: false,
        format: SCHEMA_REPONSE,
        options: { temperature: 0.2 },
        keep_alive: "2m" /* libère vite la carte graphique (10 Go) */,
        messages: [{ role: "system", content: systeme }, { role: "user", content: phrase }],
      }),
      signal: AbortSignal.timeout(180_000),
    });
  } catch (e) {
    if ((e as Error)?.name === "TimeoutError") throw new IaIndisponible("L'IA est trop lente en ce moment : ferme le jeu ouvert s'il y en a un, puis réessaie.");
    throw new IaIndisponible("L'IA n'est pas lancée : ouvre Ollama (menu Démarrer), puis réessaie.");
  }
  if (res.status === 404) throw new IaIndisponible(`Le modèle ${MODELE} n'est pas installé dans Ollama.`);
  if (!res.ok) throw new Error(`L'IA a répondu une erreur (${res.status}).`);
  const corps = (await res.json()) as { message?: { content?: string } };
  const r = lireReponse(corps.message?.content ?? "");
  if (!r) throw new Error("Réponse de l'IA illisible : reformule ta demande.");
  return r;
}
