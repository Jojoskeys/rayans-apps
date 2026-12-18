// Rayan's Mots sur l'iPhone : l'interface de l'app Windows telle quelle, avec le magasin synchronisé
// (mots/src/storage.ts l'utilise automatiquement quand window.rayansStore existe).
import "../shared/sync.ts";
import { mountChrome } from "../shared/chrome.ts";
import "../../../mots/src/main.tsx";

mountChrome(["mots"]);
