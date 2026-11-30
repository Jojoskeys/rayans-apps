import type { MobileApp } from "../shared/apps.ts";

// Pictogramme d'une tuile : l'image icones/<id>.png (blanc sur transparent) sert de pochoir et prend la couleur
// de la tuile. Les images sont mises en cache par le service worker comme le reste de l'app.
export function IconeApp({ x }: { x: MobileApp }) {
  return (
    <span className="icone" aria-hidden="true">
      <i className="picto" style={{ ["--img" as string]: `url("icones/${x.id}.png")` }} />
    </span>
  );
}
