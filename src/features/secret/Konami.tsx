// Le secret de N2. Code Konami au clavier (↑ ↑ ↓ ↓ ← → ← →, hors des champs de saisie) :
//  - un point à peine lumineux, 100 ms, là où se cache l'onglet Statistiques (invisible, tout à droite) ;
//  - puis les Préférences s'ouvrent sur « À propos » : l'auteur de N2 et ses liens (src/features/prefs/About.tsx).
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { css } from "styled-system/css";

const CODE = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight"].join(",");
/** Durée du point lumineux, avant l'ouverture de « À propos » */
const DOT_MS = 100;

export function Konami() {
  const navigate = useNavigate();
  const [dot, setDot] = useState<{ x: number; y: number } | null>(null);
  const keys = useRef<string[]>([]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    // même adresse que le bouton des Préférences (src/features/prefs/PreferencesDialog.tsx)
    const openAbout = () =>
      void navigate({ to: ".", search: (s) => ({ ...s, fenetre: "preferences", rubrique: "a-propos" }), replace: true, resetScroll: false });
    const trigger = () => {
      // le point : au centre de l'onglet invisible ; « À propos » s'ouvre quand il s'éteint
      const ghost = document.querySelector<HTMLElement>("nav a[data-ghost]")?.getBoundingClientRect();
      if (!ghost) return openAbout();
      setDot({ x: ghost.left + ghost.width / 2, y: ghost.top + ghost.height / 2 });
      clearTimeout(timer);
      timer = setTimeout(() => {
        setDot(null);
        openAbout();
      }, DOT_MS);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (/input|textarea|select/i.test(t.tagName) || t.isContentEditable) return;
      keys.current = [...keys.current, e.key].slice(-8);
      if (keys.current.join(",") === CODE) {
        keys.current = [];
        trigger();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      clearTimeout(timer);
    };
  }, [navigate]);

  return dot ? (
    <span
      aria-hidden
      className={css({ position: "fixed", w: "6px", h: "6px", ml: "-3px", mt: "-3px", borderRadius: "full", bg: "accent", opacity: 0.3, boxShadow: "0 0 6px token(colors.accent)", pointerEvents: "none", zIndex: 100 })}
      style={{ left: dot.x, top: dot.y }}
    />
  ) : null;
}
