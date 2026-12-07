import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { stateDir } from "./session.ts";
import { cookieValue, isSessionToken, KEYCHAIN_COOKIE_SERVICE, KEYCHAIN_SERVICE } from "./sources/slack.ts";

// Pièces de `bun run slack:login` (scripts/slack-login.ts), séparées pour être testées.
// Les valeurs sont vérifiées avant d'entrer dans une commande ou un fichier : un jeton ou un cookie
// collé de travers (espace, guillemet, retour à la ligne) est refusé plutôt que glissé dans `security`.

const TOKEN = /^xox[cp]-[A-Za-z0-9-]{10,}$/;
const COOKIE = /^xoxd-[A-Za-z0-9%._~-]{10,}$/;

export type Checked = { ok: true; token: string; cookie?: string } | { ok: false; error: string };

/** Guillemets et espaces autour d'une valeur copiée (la console de Chrome affiche les chaînes entre guillemets) */
export const unquote = (v: string) => v.trim().replace(/^["']|["']$/g, "");

/** Jeton xoxc- (session web, avec son cookie « d ») ou xoxp- (app Slack, sans cookie) */
export function checkCredentials(rawToken: string, rawCookie = ""): Checked {
  const token = unquote(rawToken);
  if (!TOKEN.test(token)) return { ok: false, error: "Le jeton doit commencer par xoxc- (session de Slack web) ou xoxp- (app Slack)." };
  if (!isSessionToken(token)) return { ok: true, token };
  const cookie = cookieValue(unquote(rawCookie));
  if (!COOKIE.test(cookie)) return { ok: false, error: "Le cookie « d » doit commencer par xoxd-." };
  return { ok: true, token, cookie };
}

const ACCOUNT = /^[A-Za-z0-9._-]{1,64}$/;

/**
 * Commandes pour `security -i` (lues sur l'entrée standard : les secrets n'apparaissent pas dans `ps`).
 * -U remplace l'entrée existante. `cleanup` retire l'ancien cookie de session quand on passe à un jeton xoxp- ;
 * à lancer à part, car il échoue sans gravité s'il n'y en avait pas.
 */
export function keychainCommands(c: { token: string; cookie?: string }, account: string): { save: string; cleanup?: string } {
  const a = ACCOUNT.test(account) ? account : "n2";
  const save = [`add-generic-password -U -a ${a} -s ${KEYCHAIN_SERVICE} -w ${c.token}`];
  if (c.cookie) save.push(`add-generic-password -U -a ${a} -s ${KEYCHAIN_COOKIE_SERVICE} -w ${c.cookie}`);
  return { save: `${save.join("\n")}\n`, ...(!c.cookie && { cleanup: `delete-generic-password -s ${KEYCHAIN_COOKIE_SERVICE}\n` }) };
}

export const envFile = () => join(stateDir(), "env");

/** ~/.config/n2/env sans ses anciennes lignes Slack, avec les nouvelles ; le reste du fichier est gardé */
export function withSlackEnv(text: string, c: { token: string; cookie?: string }): string {
  const kept = text.split("\n").filter((l) => !/^\s*(export\s+)?SLACK_(USER_TOKEN|COOKIE)=/.test(l));
  while (kept.length && !kept[kept.length - 1].trim()) kept.pop();
  return `${[...kept, `SLACK_USER_TOKEN=${c.token}`, ...(c.cookie ? [`SLACK_COOKIE=${c.cookie}`] : [])].join("\n")}\n`;
}

/** Linux, WSL : écrit les lignes Slack dans ~/.config/n2/env (600), lu par le service systemd sous Linux */
export function saveEnvFile(c: { token: string; cookie?: string }): string {
  const path = envFile();
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  writeFileSync(path, withSlackEnv(existsSync(path) ? readFileSync(path, "utf8") : "", c), { mode: 0o600 });
  chmodSync(path, 0o600);
  return path;
}
