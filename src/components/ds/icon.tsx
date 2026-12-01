// Icônes (SVG en ligne : rendu identique partout, contrairement aux emojis).
import { css, cx } from "styled-system/css";

const ICONS = {
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm9 16-4.35-4.35",
  refresh: "M20 11a8 8 0 1 0-2.34 5.66M20 4v7h-7",
  external: "M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
  check: "M5 12.5 10 17 19 7",
  target: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0 3.5a.5.5 0 1 0 0 1 .5.5 0 0 0 0-1Z",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v5l3 2",
  branch: "M6 3v12M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM18 9a9 9 0 0 1-9 9",
  chevron: "m6 9 6 6 6-6",
  // flèche vers la gauche : page précédente
  back: "M19 12H5M12 19l-7-7 7-7",
  bell: "M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0",
  // boulon (écrou) : préférences
  nut: "M12 2.5 20.25 7.25v9.5L12 21.5l-8.25-4.75v-9.5ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
  // cadenas : réglage figé (ex. un onglet toujours affiché)
  lock: "M7 11V8a5 5 0 0 1 10 0v3M6 11h12v10H6Z",
  close: "M6 6l12 12M18 6 6 18",
  // rubriques des préférences : réglages, apparence, onglets, code
  sliders: "M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4v4M9 10v4M17 16v4",
  palette: "M12 3a9 9 0 1 0 0 18c1.1 0 1.5-.8 1.5-1.5 0-.9-.6-1.2-.6-2 0-.8.7-1.5 1.6-1.5H17a4 4 0 0 0 4-4c0-5-4-9-9-9ZM7.5 11.5h.01M10.5 7.5h.01M15.5 8.5h.01",
  tabs: "M3 5h18v14H3ZM3 9h18M9 5v4",
  code: "m8 8-4 4 4 4M16 8l4 4-4 4M14 5l-4 14",
  // thème de jour, thème de nuit
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
  moon: "M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z",
  // À propos (préférences), mail de l'auteur
  info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 11v5M12 8h.01",
  mail: "M3 6h18v12H3ZM3 7l9 6 9-6",
  // crayon : modifier un texte (le .md de « Remind me »)
  edit: "M4 20h4L19 9a2.83 2.83 0 0 0-4-4L4 16v4ZM13.5 6.5l4 4",
  bellOff: "M8.7 3A6 6 0 0 1 18 8a21.3 21.3 0 0 0 .6 5M17 17H3s3-2 3-9a4.67 4.67 0 0 1 .3-1.7M10.3 21a1.94 1.94 0 0 0 3.4 0M2 2l20 20",
} as const;
export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 16, className, spin = false }: { name: IconName; size?: number; className?: string; spin?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cx(css({ flex: "none" }), spin && css({ animation: "spin 0.9s linear infinite" }), className)}
    >
      <path d={ICONS[name]} />
    </svg>
  );
}

/** Toutes les icônes disponibles (galerie du design system) */
export const ICON_NAMES = Object.keys(ICONS) as IconName[];
