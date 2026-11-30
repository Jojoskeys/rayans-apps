import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";

// Police arabe (public/fonts) : déclarée ici pour que son chemin parte de la page (PC comme iPhone).
const police = document.createElement("style");
police.textContent = '@font-face { font-family: "Amiri Quran"; src: url("fonts/AmiriQuran.ttf") format("truetype"); font-display: swap; }';
document.head.appendChild(police);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
