import { PICTOS, type NomPicto } from "./pictos.ts";

/** Petit dessin qui prend la couleur du texte (remplace les emojis des titres). */
export function Picto({ n }: { n: NomPicto }) {
  return <i className="picto" aria-hidden="true" style={{ ["--img" as string]: `url("${PICTOS[n]}")` }} />;
}
