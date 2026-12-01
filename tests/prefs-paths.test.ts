// Vérification des chemins des préférences (pendant la saisie et à l'enregistrement) : mêmes règles des deux côtés.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { checkPath } from "../src/server/sources/prefs.ts";
import { remove, tempDir } from "./helpers.ts";

const root = tempDir();
afterAll(() => remove(root));

describe("checkPath", () => {
  it("projet : un dossier absolu qui contient .git", () => {
    const repo = join(root, "depot");
    mkdirSync(join(repo, ".git"), { recursive: true });
    mkdirSync(join(root, "vide"));
    expect(checkPath("project", `  ${repo}  `)).toBeNull();
    expect(checkPath("project", join(root, "vide"))?.key).toBe("srv_prefs_project_not_found");
    expect(checkPath("project", "depot")?.key).toBe("srv_prefs_project_not_found");
  });

  it("guide : un fichier .html absolu qui existe", () => {
    writeFileSync(join(root, "guide.html"), "<p>guide</p>");
    writeFileSync(join(root, "notes.txt"), "pas du HTML");
    expect(checkPath("guide", join(root, "guide.html"))).toBeNull();
    expect(checkPath("guide", join(root, "notes.txt"))?.key).toBe("srv_prefs_guide_not_found");
    expect(checkPath("guide", join(root, "absent.html"))?.params).toEqual({ path: join(root, "absent.html") });
  });

  it("lanceur JetBrains : refusé hors des emplacements prévus, même s'il est exécutable", () => {
    expect(checkPath("jetbrains", "/bin/sh")?.key).toBe("srv_prefs_ide_invalid");
    expect(checkPath("jetbrains", "/Applications/Absent.app/Contents/MacOS/absent")?.key).toBe("srv_prefs_ide_invalid");
  });
});
