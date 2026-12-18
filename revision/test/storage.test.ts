import { beforeEach, describe, expect, it, vi } from "vitest";
import { sampleDb } from "../src/core/sample";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(), save: vi.fn() }));

// storage.ts regarde si l'on est dans Tauri dès son chargement : `window` doit exister avant l'import.
vi.stubGlobal("window", { __TAURI_INTERNALS__: {} });
const { loadDb } = await import("../src/storage");

/** Simule les fichiers présents sur le disque, comme les renvoie load_db (src-tauri/src/lib.rs). */
const disque = (main: string | null, backup: string | null) =>
  invoke.mockImplementation(async (cmd: string) => (cmd === "load_db" ? { main, backup, dir: "test" } : undefined));
const enregistrements = () => invoke.mock.calls.filter(([cmd]) => cmd === "save_db").length;

describe("chargement quand le fichier de données a disparu", () => {
  beforeEach(() => invoke.mockReset());

  it("charge la copie de secours, prévient, et n'écrit rien", async () => {
    const db = sampleDb();
    db.settings.dayStartHour = 2;
    disque(null, JSON.stringify(db));
    const r = await loadDb();
    expect(r.db.settings.dayStartHour).toBe(2);
    expect(r.notice).toContain("copie de secours");
    expect(r.firstRun).toBe(false);
    expect(enregistrements()).toBe(0);
  });

  it("repart de zéro si la copie de secours est illisible ou absente", async () => {
    for (const backup of ["{abîmé", null]) {
      invoke.mockReset();
      disque(null, backup);
      const r = await loadDb();
      expect(r.firstRun).toBe(true);
      expect(r.notice).toBeNull();
      expect(enregistrements()).toBe(1);
    }
  });
});
