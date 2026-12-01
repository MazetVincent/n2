// Préférences de N2 : lues et écrites dans config.local.json (fenêtre « Préférences »).
// Les chemins MODIFIÉS sont vérifiés avant d'écrire (un réglage qu'on n'a pas touché ne bloque pas l'enregistrement) :
//  - projet : chemin absolu d'un dépôt git ;
//  - lanceur JetBrains : exécutable d'un paquet …/Applications/<IDE>.app/Contents/MacOS/ sous macOS,
//    script de JetBrains Toolbox ou /opt/<IDE>/bin/<ide>.sh sous Linux (N2 le lance, voir isJetbrainsLauncher) ;
//  - guide : fichier .html (N2 le sert à la page) ;
// Le fichier de « Remind me » n'est PAS réglable ici : N2 l'écrit, la page ne doit pas pouvoir viser un autre fichier (ADR 0010).
// Ces garde-fous limitent ce qu'une page compromise pourrait faire de cette fonction (lancer un programme, lire un fichier).
import { accessSync, constants, existsSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
import { expandHome, readRawConfig, writeRawConfig } from "../config.ts";
import { msg } from "../messages.ts";
import { forgetAll, MessageError } from "../run.ts";
import { applyPreferences, applySecret, defaultJetbrains, isJetbrainsLauncher, readPreferences, type Preferences, type SecretEvent } from "../../features/prefs/logic.ts";
import { currentPlatform } from "../platform.ts";

// lanceur JetBrains affiché quand la config n'en donne pas (dépend du système)
const defaultIde = () => defaultJetbrains(currentPlatform());
export const getPrefs = (): Preferences => readPreferences(readRawConfig(), defaultIde());

const isDir = (p: string) => existsSync(p) && statSync(p).isDirectory();
const isFile = (p: string) => existsSync(p) && statSync(p).isFile();
const isExecutable = (p: string) => {
  try {
    accessSync(p, constants.X_OK);
    return isFile(p);
  } catch {
    return false;
  }
};

/** Chemins vérifiés : dossier du projet, lanceur JetBrains, fichier du guide */
export type PathKind = "project" | "jetbrains" | "guide";

/**
 * Le chemin est-il acceptable ? null si oui, sinon le message d'erreur. Mêmes règles à l'enregistrement (savePrefs) et
 * pendant la saisie (fenêtre Préférences, checkPrefPath) : la page apprend seulement si le chemin convient, ce que
 * l'enregistrement lui disait déjà.
 */
export function checkPath(kind: PathKind, value: string): ReturnType<typeof msg> | null {
  const raw = value.trim();
  const abs = expandHome(raw);
  if (kind === "project") return isAbsolute(abs) && isDir(abs) && isDir(join(abs, ".git")) ? null : msg("srv_prefs_project_not_found", { path: raw });
  if (kind === "jetbrains") return isJetbrainsLauncher(abs, currentPlatform(), homedir()) && isExecutable(abs) ? null : msg("srv_prefs_ide_invalid", { path: raw });
  return isAbsolute(abs) && /\.html?$/i.test(abs) && isFile(abs) ? null : msg("srv_prefs_guide_not_found", { path: raw });
}

export function savePrefs(input: Preferences): Preferences {
  if (process.env.N2_DEMO === "1") throw new MessageError(msg("srv_demo_read_only"));
  const p: Preferences = { ...input, projectPath: input.projectPath.trim(), jetbrains: input.jetbrains.trim(), guide: { ...input.guide, path: input.guide.path.trim() } };
  const before = getPrefs();
  const refuse = (error: ReturnType<typeof msg> | null) => {
    if (error) throw new MessageError(error);
  };
  if (p.projectPath !== before.projectPath) refuse(checkPath("project", p.projectPath));
  if (p.jetbrains !== before.jetbrains && p.jetbrains) refuse(checkPath("jetbrains", p.jetbrains));
  if (p.guide.enabled && (p.guide.path !== before.guide.path || !before.guide.enabled)) refuse(checkPath("guide", p.guide.path));
  writeRawConfig(applyPreferences(readRawConfig(), p, defaultIde()));
  // projet, guide… ont pu changer : toutes les sources repartent de zéro
  forgetAll();
  return getPrefs();
}

/** Évènement du secret (code Konami, option du guide cliquée, page Statistiques ouverte) : retenu dans config.local.json */
export function recordSecret(event: SecretEvent): Preferences {
  // mode démo : rien n'est retenu (la config de démo n'est pas écrite)
  if (process.env.N2_DEMO === "1") return getPrefs();
  const before = getPrefs();
  const already = event === "konami" ? before.secret.unlocked : event === "stats" ? before.secret.statsFound : before.secret.guideTouched || !before.secret.unlocked;
  if (!already) {
    writeRawConfig(applySecret(readRawConfig(), event));
    // le guide apparaît (ou non) : ses sources repartent de zéro
    if (event === "konami") forgetAll();
  }
  return getPrefs();
}
