// Envoi sur Discord par webhook : une « carte » (embed) par bonne affaire, dans le salon choisi.
// Le lien du webhook vaut un mot de passe : il reste dans reglages.json, ignoré par git.

/** Une carte Discord (format « embed » de l'API). */
export interface Carte {
  title: string;
  url?: string;
  description?: string;
  color?: number;
  author?: { name: string; url?: string };
  fields?: { name: string; value: string; inline?: boolean }[];
  thumbnail?: { url: string };
  image?: { url: string };
  footer?: { text: string };
  timestamp?: string;
}

export const COULEURS = { pepite: 0x2ecc71, dingue: 0xff0040, info: 0x95a5a6 };

/** Discord accepte au plus 10 cartes par message. */
const PAR_MESSAGE = 10;

export function estWebhookDiscord(url: string | undefined): url is string {
  return Boolean(url && /^https:\/\/(?:ptb\.|canary\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/.test(url));
}

/** Faux si Discord dit que le webhook n'existe plus. Une panne passagère ne compte pas comme une suppression. */
export async function webhookExiste(webhook: string, chercher: typeof fetch = fetch): Promise<boolean> {
  const rep = await chercher(webhook);
  return ![401, 403, 404].includes(rep.status);
}

const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Coupe un texte trop long pour Discord (titre 256 caractères, description 4096). */
export function couper(t: string, max: number): string {
  return t.length > max ? t.slice(0, max - 1) + "…" : t;
}

/** Envoie les cartes par paquets de 10 ; respecte l'attente demandée par Discord s'il freine (code 429).
 *  Tout le monde n'est tagué que si `taguerTout` est demandé : ni un texte ni un titre d'annonce ne tague sinon. */
export async function envoyerDiscord(
  webhook: string,
  cartes: Carte[],
  contenu?: string,
  chercher: typeof fetch = fetch,
  taguerTout = false,
): Promise<void> {
  const paquets: Carte[][] = [];
  for (let i = 0; i < cartes.length; i += PAR_MESSAGE) paquets.push(cartes.slice(i, i + PAR_MESSAGE));
  if (!paquets.length) paquets.push([]);
  for (const [i, embeds] of paquets.entries()) {
    const texte = i === 0 ? contenu : undefined;
    const mentions = { parse: taguerTout && texte ? ["everyone"] : [] };
    const corps = JSON.stringify({ username: "Bonnes Affaires", content: texte, embeds, allowed_mentions: mentions });
    for (let essai = 0; ; essai++) {
      const rep = await chercher(webhook, { method: "POST", headers: { "Content-Type": "application/json" }, body: corps });
      if (rep.ok) break;
      if (rep.status === 429 && essai < 3) {
        const info = (await rep.json().catch(() => ({}))) as { retry_after?: number };
        await attendre(Math.ceil((info.retry_after ?? 2) * 1000));
        continue;
      }
      throw new Error(`Discord : envoi refusé (${rep.status})${rep.status === 404 ? " — webhook supprimé ?" : ""}`);
    }
    if (i < paquets.length - 1) await attendre(1000);
  }
}
