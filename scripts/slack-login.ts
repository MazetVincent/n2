// Connecte N2 à Slack avec ta session de Slack web : pas d'app Slack à créer, pas d'admin pour l'approuver.
//   bun run slack:login
//
// Demande le jeton xoxc- et le cookie « d » (xoxd-) copiés depuis app.slack.com, sans les afficher,
// les vérifie auprès de Slack (auth.test), puis les range :
//  - macOS : dans le trousseau (services « n2-slack » et « n2-slack-cookie »), par `security -i` sur l'entrée standard ;
//  - Linux, WSL : dans ~/.config/n2/env (600), lu par le démarrage automatique.
// Un token xoxp- d'app Slack (slack-app-manifest.yml) est aussi accepté : le cookie n'est alors pas demandé.
// N2 relit le trousseau à chaque appel : pas besoin de le redémarrer sous macOS.
import { spawnSync } from "node:child_process";
import { userInfo } from "node:os";
import { createInterface } from "node:readline";
import { loadConfig } from "../src/server/config.ts";
import { currentPlatform } from "../src/server/platform.ts";
import { checkCredentials, keychainCommands, saveEnvFile, unquote } from "../src/server/slack-login.ts";
import { isSessionToken, slackApi } from "../src/server/sources/slack.ts";
import { SourceFailure } from "../src/server/run.ts";

const CONSOLE_SNIPPET = 'Object.values(JSON.parse(localStorage.localConfig_v2).teams).map((t) => t.name + " : " + t.token).join("\\n")';

console.log(`Connexion de N2 à Slack, avec ta session de Slack web (lecture seule).

1. Ouvre https://app.slack.com/client dans Chrome, connecté à ton espace de travail.
2. Outils de développement (⌥⌘I) → onglet Console. Colle cette ligne (Chrome demande parfois d'écrire « allow pasting » avant) :

   ${CONSOLE_SNIPPET}

   puis copie le jeton xoxc-… de ton espace.
3. Onglet Application → Cookies → https://app.slack.com → ligne « d » : copie sa valeur (xoxd-…).

Ce que tu colles ici ne s'affiche pas. Ctrl+C pour abandonner.
`);

// lignes de l'entrée standard quand elle n'est pas un terminal (tests, redirection)
let piped: string[] | null = null;
async function pipedLine(): Promise<string> {
  if (!piped) {
    piped = [];
    for await (const line of createInterface({ input: process.stdin })) piped.push(line);
  }
  return piped.shift() ?? "";
}

const ESC = String.fromCharCode(27);
const ESCAPES = new RegExp(`${ESC}\\[[0-9;]*[~A-Za-z]|${ESC}`, "g");

/** Saisie masquée : les caractères ne s'affichent pas, seul leur nombre est rappelé à la fin */
function ask(question: string): Promise<string> {
  process.stdout.write(question);
  if (!process.stdin.isTTY) {
    return pipedLine().then((v) => {
      process.stdout.write("\n");
      return v.trim();
    });
  }
  return new Promise((resolve) => {
    const stdin = process.stdin;
    let value = "";
    const finish = () => {
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      value = value.replace(ESCAPES, "").trim(); // flèches, marques d'un collage « bracketed paste »
      process.stdout.write(value ? `•••• (${value.length} caractères)\n` : "\n");
      resolve(value);
    };
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === "\r" || ch === "\n") return finish();
        if (ch === "\u0003") {
          stdin.setRawMode(false);
          process.stdout.write("\nAbandon.\n");
          process.exit(130);
        }
        if (ch === "\u007f" || ch === "\b") value = value.slice(0, -1);
        else if (ch >= " " || ch === ESC) value += ch;
      }
    };
    stdin.setRawMode(true);
    stdin.setEncoding("utf8");
    stdin.resume();
    stdin.on("data", onData);
  });
}

const fail = (text: string): never => {
  console.error(`✗ ${text}`);
  process.exit(1);
};

const token = await ask("Jeton (xoxc-…) : ");
const cookie = isSessionToken(unquote(token)) ? await ask("Cookie d (xoxd-…) : ") : "";
const checked = checkCredentials(token, cookie);
if (!checked.ok) fail(checked.error);
const creds = checked as Extract<typeof checked, { ok: true }>;

// vérification auprès de Slack avant de ranger quoi que ce soit
let who: { team: string; user: string };
try {
  who = await slackApi(creds)<{ team: string; user: string }>("auth.test");
} catch (e) {
  if (!(e instanceof SourceFailure)) fail(`Slack ne répond pas (${e instanceof Error ? e.message : String(e)}).`);
  const { key, params } = (e as SourceFailure).detail.message;
  if (key === "srv_slack_session_rejected" || key === "srv_slack_token_rejected") fail("Slack refuse ce jeton ou ce cookie : recopie-les depuis la même session de Slack web.");
  if (key === "srv_slack_rate_limited") fail("Slack limite les appels : réessaie dans une minute.");
  if (key === "srv_timeout") fail("Slack n'a pas répondu à temps : vérifie ta connexion, puis réessaie.");
  fail(`Slack a répondu : ${params?.error ?? params?.status ?? key}.`);
}

const platform = currentPlatform();
if (platform === "mac") {
  const cmds = keychainCommands(creds, userInfo().username);
  const r = spawnSync("security", ["-i"], { input: cmds.save, encoding: "utf8" });
  if (r.status !== 0 || (r.stderr ?? "").trim()) fail(`Trousseau inaccessible : ${(r.stderr ?? "").trim()}`);
  if (cmds.cleanup) spawnSync("security", ["-i"], { input: cmds.cleanup, encoding: "utf8" });
  console.log(`✓ Connecté à ${who!.team} en tant que ${who!.user}. Jeton${creds.cookie ? " et cookie" : ""} rangés dans le trousseau.`);
  console.log("  N2 les lit à chaque appel : clique sur Actualiser dans la carte Slack (inutile de redémarrer N2).");
  if (process.env.SLACK_USER_TOKEN) {
    console.log("⚠ SLACK_USER_TOKEN est défini dans ton environnement : là où il l'est aussi pour N2, il passe avant le trousseau. Retire-le.");
  }
} else if (platform === "linux") {
  const path = saveEnvFile(creds);
  console.log(`✓ Connecté à ${who!.team} en tant que ${who!.user}. Écrit dans ${path} (lisible par toi seul).`);
  console.log("  Redémarre N2 pour qu'il le lise : systemctl --user restart n2-dashboard");
  console.log(`  Sans le démarrage automatique : set -a; . ${path}; set +a   avant bun run dev.`);
} else {
  // WSL : pas de démarrage automatique, le fichier est chargé à la main avant de lancer N2
  const path = saveEnvFile(creds);
  console.log(`✓ Connecté à ${who!.team} en tant que ${who!.user}. Écrit dans ${path} (lisible par toi seul).`);
  console.log(`  Avant bun run dev, charge-le dans le terminal : set -a; . ${path}; set +a`);
}

if (!loadConfig().slack) {
  console.log('\n→ Il reste à activer Slack dans config.local.json : "slack": { "channels": ["dev-front"], "messages": 5 }');
}
console.log("\nTa session Slack web dure plusieurs mois ; si Slack te déconnecte, N2 te demandera de relancer bun run slack:login.");
