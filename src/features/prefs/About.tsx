// Préférences → À propos : N2 (version, commit compilé, code source, licence) et son auteur (photo GitHub, liens).
// La photo vient de github.com, chargée seulement à l'ouverture de la rubrique ; hors ligne, les initiales la remplacent.
import { useState } from "react";
import { css } from "styled-system/css";
import { ExtLink, Icon } from "~/components/ds";
import { m } from "~/lib/i18n";

/** Auteur de N2 ; un lien vide n'est pas affiché */
export const AUTHOR = {
  name: "Vincent Mazet",
  github: "MazetVincent",
  linkedin: "https://www.linkedin.com/in/vincent-mazet-89378612b",
  // la description de son profil GitHub (recopiée : rien n'est lu sur GitHub à part la photo)
  bio: "Just a random frontend",
  email: "vincent.mazet.dev@gmail.com",
} as const;

export const REPO_URL = "https://github.com/MazetVincent/n2";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

export function About() {
  const [photo, setPhoto] = useState(true);
  const links = [
    { href: `https://github.com/${AUTHOR.github}`, label: "GitHub", icon: <GithubMark />, ext: true },
    ...(AUTHOR.linkedin ? [{ href: AUTHOR.linkedin, label: "LinkedIn", icon: <LinkedinMark />, ext: true }] : []),
    { href: `mailto:${AUTHOR.email}`, label: AUTHOR.email, icon: <Icon name="mail" size={14} />, ext: false },
  ];
  return (
    <div className={css({ display: "flex", flexDirection: "column", gap: "5", pt: "4" })}>
      {/* N2 : l'enseigne (même police et même lueur que le logo), ce que c'est, sa version */}
      <section className={css({ display: "flex", alignItems: "center", gap: "4" })}>
        <span aria-hidden className={css({ fontFamily: "sign", fontSize: "4xl", lineHeight: "1", color: "sign", textShadow: "neonSign", flex: "none" })}>
          N2
        </span>
        <div className={css({ display: "flex", flexDirection: "column", gap: "1", minW: 0 })}>
          <p className={css({ fontSize: "md", color: "text" })}>{m.prefs_about_tagline()}</p>
          <p className={css({ fontSize: "sm", color: "muted", display: "flex", flexWrap: "wrap", columnGap: "3", rowGap: "1" })}>
            <span>
              {m.prefs_about_version({ version: __N2_VERSION__ })}
              {__N2_COMMIT__ && (
                <>
                  {" · "}
                  <ExtLink href={`${REPO_URL}/commit/${__N2_COMMIT__}`} className={css({ fontFamily: "mono", color: "info" })}>
                    {__N2_COMMIT__}
                  </ExtLink>
                </>
              )}
            </span>
            <ExtLink href={REPO_URL} className={css({ color: "info" })}>
              {m.prefs_about_source()}
            </ExtLink>
            <ExtLink href={`${REPO_URL}/blob/main/LICENSE`} className={css({ color: "info" })}>
              {m.prefs_about_license()}
            </ExtLink>
          </p>
        </div>
      </section>

      {/* l'auteur : photo GitHub (initiales si elle ne charge pas), nom, liens */}
      <section aria-labelledby="n2-about-author" className={css({ display: "flex", flexDirection: "column", gap: "3" })}>
        <h3 id="n2-about-author" className={css({ textStyle: "overline", color: "muted" })}>
          {m.prefs_about_author()}
        </h3>
        <div className={css({ display: "flex", alignItems: "center", gap: "4", p: "4", borderRadius: "lg", border: "1px solid token(colors.border)", bg: "surface.alt", smDown: { flexDirection: "column", textAlign: "center" } })}>
          {/* les initiales sont dessous : visibles le temps du chargement, ou si la photo ne charge pas (hors ligne) */}
          <span role="img" aria-label={AUTHOR.name} className={css({ position: "relative", w: "72px", h: "72px", borderRadius: "full", flex: "none", overflow: "hidden", display: "grid", placeItems: "center", bg: "accent.soft", boxShadow: "neonFrame" })}>
            <span aria-hidden className={css({ fontFamily: "display", fontWeight: "semibold", fontSize: "xl", color: "text" })}>
              {initials(AUTHOR.name)}
            </span>
            {photo && (
              <img
                src={`https://github.com/${AUTHOR.github}.png?size=144`}
                alt=""
                width={72}
                height={72}
                referrerPolicy="no-referrer"
                onError={() => setPhoto(false)}
                className={css({ position: "absolute", inset: 0, w: "full", h: "full", objectFit: "cover" })}
              />
            )}
          </span>
          <div className={css({ display: "flex", flexDirection: "column", gap: "2", minW: 0 })}>
            <div>
              <p className={css({ textStyle: "heading", color: "text" })}>{AUTHOR.name}</p>
              <p className={css({ fontSize: "sm", color: "muted" })}>@{AUTHOR.github}</p>
              <p className={css({ fontSize: "sm", color: "text", fontStyle: "italic", mt: "1" })}>“{AUTHOR.bio}”</p>
            </div>
            <ul className={css({ display: "flex", flexWrap: "wrap", gap: "2", listStyle: "none", p: 0, m: 0, smDown: { justifyContent: "center" } })}>
              {links.map((l) => (
                <li key={l.href}>
                  {l.ext ? (
                    <ExtLink href={l.href} className={chip}>
                      {l.icon}
                      {l.label}
                    </ExtLink>
                  ) : (
                    <a href={l.href} className={chip}>
                      {l.icon}
                      {l.label}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}

const chip = css({
  display: "inline-flex",
  alignItems: "center",
  gap: "1.5",
  px: "2.5",
  py: "1",
  borderRadius: "full",
  border: "1px solid token(colors.border)",
  bg: "surface",
  color: "text",
  fontSize: "sm",
  fontWeight: "semibold",
  textDecoration: "none",
  overflowWrap: "anywhere",
  _hover: { borderColor: "accent", boxShadow: "neonButton" },
  _focusVisible: { outline: "2px solid token(colors.accent)", outlineOffset: "2px" },
});

// Marques GitHub (octicon mark-github, licence MIT) et LinkedIn, en aplat de la couleur du texte
const GithubMark = () => (
  <svg viewBox="0 0 16 16" width={14} height={14} aria-hidden fill="currentColor" className={css({ flex: "none" })}>
    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
  </svg>
);

const LinkedinMark = () => (
  <svg viewBox="0 0 24 24" width={14} height={14} aria-hidden fill="currentColor" className={css({ flex: "none" })}>
    <path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 9h4v12H3ZM9 9h3.8v1.7h.05c.53-1 1.83-2.05 3.77-2.05 4.03 0 4.78 2.65 4.78 6.1V21h-4v-5.6c0-1.34-.03-3.06-1.86-3.06-1.87 0-2.15 1.46-2.15 2.96V21H9Z" />
  </svg>
);
