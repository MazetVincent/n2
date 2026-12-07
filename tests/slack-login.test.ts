// bun run slack:login : vérification de ce qui est collé, commandes du trousseau, fichier d'environnement,
// et en-têtes envoyés à Slack avec une session web. Valeurs inventées.
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { checkCredentials, keychainCommands, saveEnvFile, withSlackEnv } from "../src/server/slack-login.ts";
import { cookieValue, slackApi } from "../src/server/sources/slack.ts";

const XOXC = `${"xo"}xc-1111-2222-3333-abcdef`;
const XOXP = `${"xo"}xp-1111-2222-3333-abcdef`;
const XOXD = `${"xo"}xd-AbC%2FdEf%2BgH%3D`;

describe("cookieValue : cookie « d » tel que copié", () => {
  it("garde un cookie déjà encodé, encode un cookie décodé", () => {
    expect(cookieValue(XOXD)).toBe(XOXD);
    expect(cookieValue(`${"xo"}xd-AbC/dEf+gH=`)).toBe(XOXD);
  });

  it("enlève « d= », les attributs et les espaces autour", () => {
    expect(cookieValue(` d=${XOXD}; Path=/; Secure `)).toBe(XOXD);
  });
});

describe("checkCredentials", () => {
  it("session web : jeton xoxc- et cookie xoxd-, guillemets de copie enlevés", () => {
    expect(checkCredentials(`"${XOXC}"`, `'${XOXD}'`)).toEqual({ ok: true, token: XOXC, cookie: XOXD });
  });

  it("app Slack : jeton xoxp- sans cookie", () => {
    expect(checkCredentials(XOXP, "ignoré")).toEqual({ ok: true, token: XOXP });
  });

  it("refuse un jeton ou un cookie qui pourrait glisser autre chose dans une commande", () => {
    expect(checkCredentials(`${XOXC} -s autre`, XOXD).ok).toBe(false);
    expect(checkCredentials("abc", XOXD).ok).toBe(false);
    expect(checkCredentials(XOXC, "").ok).toBe(false);
    expect(checkCredentials(XOXC, `${XOXD}"\ndelete-keychain`).ok).toBe(false);
  });
});

describe("keychainCommands : entrée de security -i", () => {
  it("session web : jeton et cookie, remplacés s'ils existent", () => {
    expect(keychainCommands({ token: XOXC, cookie: XOXD }, "camille")).toEqual({
      save: `add-generic-password -U -a camille -s n2-slack -w ${XOXC}\nadd-generic-password -U -a camille -s n2-slack-cookie -w ${XOXD}\n`,
    });
  });

  it("jeton xoxp- : l'ancien cookie de session est retiré à part ; compte bizarre remplacé", () => {
    expect(keychainCommands({ token: XOXP }, "a b")).toEqual({
      save: `add-generic-password -U -a n2 -s n2-slack -w ${XOXP}\n`,
      cleanup: "delete-generic-password -s n2-slack-cookie\n",
    });
  });
});

describe("~/.config/n2/env (Linux, WSL)", () => {
  let dir = "";
  afterEach(() => {
    vi.unstubAllEnvs();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it("remplace les lignes Slack, garde les autres", () => {
    const before = `# N2\n\nN2_PORT=4848\nSLACK_USER_TOKEN=${XOXP}\nexport SLACK_COOKIE=vieux\n\n`;
    expect(withSlackEnv(before, { token: XOXC, cookie: XOXD })).toBe(`# N2\n\nN2_PORT=4848\nSLACK_USER_TOKEN=${XOXC}\nSLACK_COOKIE=${XOXD}\n`);
    expect(withSlackEnv(before, { token: XOXP })).toBe(`# N2\n\nN2_PORT=4848\nSLACK_USER_TOKEN=${XOXP}\n`);
    expect(withSlackEnv("", { token: XOXP })).toBe(`SLACK_USER_TOKEN=${XOXP}\n`);
  });

  it("écrit le fichier lisible par soi seul", () => {
    dir = mkdtempSync(join(tmpdir(), "n2-slack-"));
    vi.stubEnv("N2_STATE_DIR", dir);
    writeFileSync(join(dir, "env"), "AUTRE=1\n", { mode: 0o644 });
    const path = saveEnvFile({ token: XOXC, cookie: XOXD });
    expect(readFileSync(path, "utf8")).toBe(`AUTRE=1\nSLACK_USER_TOKEN=${XOXC}\nSLACK_COOKIE=${XOXD}\n`);
    expect(statSync(path).mode & 0o777).toBe(0o600);
  });
});

describe("slackApi : en-têtes d'une session web", () => {
  afterEach(() => vi.unstubAllGlobals());

  const stubFetch = (body: unknown) => {
    const seen: { url: string; headers: Record<string, string> }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      seen.push({ url, headers: init.headers as Record<string, string> });
      return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
    });
    return seen;
  };

  it("envoie le jeton et le cookie « d »", async () => {
    const seen = stubFetch({ ok: true, team: "Démo", user: "moi" });
    await slackApi({ token: XOXC, cookie: XOXD })("auth.test");
    expect(seen[0].url).toBe("https://slack.com/api/auth.test?");
    expect(seen[0].headers).toEqual({ Authorization: `Bearer ${XOXC}`, Cookie: `d=${XOXD}` });
  });

  it("app Slack : pas de cookie", async () => {
    const seen = stubFetch({ ok: true });
    await slackApi({ token: XOXP })("auth.test");
    expect(seen[0].headers).toEqual({ Authorization: `Bearer ${XOXP}` });
  });

  it("session refusée : conseil de relancer bun run slack:login", async () => {
    stubFetch({ ok: false, error: "invalid_auth" });
    await expect(slackApi({ token: XOXC, cookie: XOXD })("auth.test")).rejects.toMatchObject({
      detail: { kind: "auth", message: { key: "srv_slack_session_rejected" }, hint: { key: "srv_hint_slack_login_again" } },
    });
  });
});
