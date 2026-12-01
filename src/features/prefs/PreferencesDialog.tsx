// Préférences (icône boulon, à droite de la cloche), en rubriques (menu à gauche, en haut sur un écran étroit) :
//   Général : langue, où s'ouvrent les liens, diagnostic ; Apparence : thèmes ; Onglets : onglets affichés ;
//   Projet et code : chemin du projet, éditeur, guide (fichier et lecture), fichier de « Remind me » (affiché seulement) ;
//   À propos : N2 et son auteur (About.tsx).
// La langue et le thème sont des cookies du navigateur (la langue recharge la page, le thème s'applique tout de suite,
// sans « Enregistrer ») ; le reste est écrit dans config.local.json par le serveur, qui vérifie les chemins avant
// d'enregistrer. Une rubrique modifiée porte un point dans le menu ; fermer avec des modifications (Échap, croix, clic à
// côté, « Annuler », lien du diagnostic) demande confirmation.
import { Dialog } from "@ark-ui/react/dialog";
import { Portal } from "@ark-ui/react/portal";
import { Tabs } from "@ark-ui/react/tabs";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { Fragment, useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { css } from "styled-system/css";
import { token } from "styled-system/tokens";
import { Button, ErrorBox, H3, Icon, IconButton, type IconName, input, overlay, Segmented, Skeleton, Switch, ToggleChip } from "~/components/ds";
import { toaster } from "~/lib/actions";
import { usePreferences } from "~/lib/data";
import { getLang, m, msg, setLang } from "~/lib/i18n";
import { checkPrefPath, savePreferences } from "~/server/fns";
import { THEME_FONTS, THEME_GRADIENTS, themeColors } from "~/styles/themes";
import type { Message } from "~/server/types";
import { useGuideTouched } from "~/features/secret/Konami";
import { DAY_THEMES, type DayTheme, NIGHT_THEMES, type NightTheme, type ThemeChoice, type ThemeId, type ThemeMode } from "~/features/theme/logic";
import { getTheme, setTheme } from "~/features/theme/theme";
import { About } from "./About";
import { CHOOSABLE_TABS, changedSections, EDITOR_LABEL, EDITORS, HOME_TAB, LINK_TARGETS, type LinkTarget, PREF_SECTIONS, type PrefSection, type Preferences, TAB_GROUPS, type TabPath } from "./logic";

const TAB_LABEL: Record<string, () => string> = {
  "/pull-requests": m.tab_pull_requests,
  "/sprint": m.tab_sprint,
  "/carte": m.tab_map,
  "/librairies": m.tab_libraries,
  "/observabilite": m.tab_observability,
  "/deploiements": m.tab_deployments,
};

/** Libellé de chaque groupe de la barre d'onglets, par son premier onglet (TAB_GROUPS, src/features/prefs/logic.ts) */
const GROUP_LABEL: Record<string, () => string> = { "/dashboard": m.prefs_group_today, "/carte": m.prefs_group_code, "/observabilite": m.prefs_group_prod };

/** Rubriques du menu : nom et icône */
const SECTION: Record<PrefSection, { label: () => string; icon: IconName }> = {
  general: { label: m.prefs_section_general, icon: "sliders" },
  apparence: { label: m.prefs_section_appearance, icon: "palette" },
  onglets: { label: m.prefs_section_tabs, icon: "tabs" },
  code: { label: m.prefs_section_code, icon: "code" },
  "a-propos": { label: m.prefs_section_about, icon: "info" },
};

// La fenêtre est ouverte par l'adresse (?fenetre=preferences&rubrique=…, route racine) : elle reste ouverte, sur la même
// rubrique, quand la page est rechargée (changement de langue). Ouvrir, fermer et changer de rubrique remplacent
// l'adresse : le bouton retour ne la rouvre pas.
export function PreferencesButton({ className }: { className: string }) {
  const search = useSearch({ strict: false });
  const open = search.fenetre === "preferences";
  const navigate = useNavigate();
  const go = (fenetre: "preferences" | undefined, rubrique?: PrefSection) =>
    void navigate({ to: ".", search: (s) => ({ ...s, fenetre, rubrique: fenetre && rubrique !== "general" ? rubrique : undefined }), replace: true, resetScroll: false });
  return (
    <>
      <button type="button" onClick={() => go("preferences")} aria-label={m.prefs_title()} title={m.prefs_title()} aria-haspopup="dialog" className={className}>
        <Icon name="nut" size={16} />
      </button>
      <PreferencesDialog open={open} onClose={() => go(undefined)} section={search.rubrique ?? "general"} onSection={(r) => go("preferences", r)} />
    </>
  );
}

/** Brouillon gardé le temps du rechargement de la page quand la langue change (sessionStorage, cet onglet seulement) */
const DRAFT_KEY = "n2.prefs.draft";
function readDraft(): Preferences | undefined {
  try {
    // gardé seulement le temps du rechargement : un brouillon plus ancien n'est pas repris
    const kept = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "null") as { at: number; draft: Preferences } | null;
    return kept && Date.now() - kept.at < 30_000 ? kept.draft : undefined;
  } catch {
    return undefined;
  }
}
function dropDraft() {
  try {
    sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    /* rien à retirer */
  }
}
function keepDraft(draft: Preferences) {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ at: Date.now(), draft }));
  } catch {
    /* brouillon perdu au rechargement */
  }
}

function PreferencesDialog({ open, onClose, section, onSection }: { open: boolean; onClose: () => void; section: PrefSection; onSection: (s: PrefSection) => void }) {
  // des modifications pas encore enregistrées ? (tenu à jour par Body) : Échap, la croix ou un clic à côté demandent alors confirmation
  const dirty = useRef(false);
  const [confirming, setConfirming] = useState(false);
  const close = () => {
    setConfirming(false);
    dirty.current = false;
    onClose();
  };
  const requestClose = () => (dirty.current ? setConfirming(true) : close());
  const onDirty = useCallback((d: boolean) => {
    dirty.current = d;
    if (!d) setConfirming(false);
  }, []);
  return (
    <Dialog.Root open={open} onOpenChange={(d) => !d.open && requestClose()} lazyMount unmountOnExit>
      <Portal>
        <Dialog.Backdrop className={overlay.backdrop} />
        <Dialog.Positioner className={overlay.positioner({ align: "scroll" })}>
          <Dialog.Content className={overlay.dialog({ size: "wide" })}>
            <div className={css({ display: "flex", alignItems: "center", justifyContent: "space-between", px: "5", pt: "4", pb: "3", borderBottom: "1px solid token(colors.border)" })}>
              <Dialog.Title className={css({ textStyle: "heading" })}>{m.prefs_title()}</Dialog.Title>
              <Dialog.CloseTrigger asChild>
                <IconButton label={m.prefs_cancel()}>
                  <Icon name="close" size={16} />
                </IconButton>
              </Dialog.CloseTrigger>
            </div>
            <Body
              section={section}
              onSection={onSection}
              onDirty={onDirty}
              confirming={confirming}
              onKeepEditing={() => setConfirming(false)}
              onRequestClose={requestClose}
              onDone={close}
            />
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}

const LINK_LABEL: Record<LinkTarget, () => string> = { browser: m.prefs_links_browser, chrome: m.prefs_links_chrome };

function Body({
  section,
  onSection,
  onDirty,
  confirming,
  onKeepEditing,
  onRequestClose,
  onDone,
}: {
  section: PrefSection;
  onSection: (s: PrefSection) => void;
  onDirty: (dirty: boolean) => void;
  /** fermeture demandée avec des modifications : le pied de la fenêtre demande quoi en faire */
  confirming: boolean;
  onKeepEditing: () => void;
  /** fermer comme Échap ou la croix : demande confirmation s'il reste des modifications */
  onRequestClose: () => void;
  /** ferme la fenêtre sans rien demander */
  onDone: () => void;
}) {
  const q = usePreferences();
  const saved = q.data?.ok ? q.data.data : undefined;
  // après un changement de langue : le brouillon d'avant le rechargement (le secret, lui, vient toujours du serveur)
  const [kept] = useState(readDraft);
  const fromSaved = (p: Preferences): Preferences => (kept ? { ...p, ...kept, secret: p.secret } : p);
  const [draft, setDraft] = useState<Preferences | undefined>(saved && fromSaved(saved));
  useEffect(() => {
    if (kept) dropDraft();
  }, [kept]);
  useEffect(() => {
    if (saved && !draft) setDraft(fromSaved(saved));
  }, [saved, draft]);
  const [error, setError] = useState<Message | null>(null);
  const touchGuide = useGuideTouched();
  const readingId = useId();
  const qc = useQueryClient();
  const changed = saved && draft ? changedSections(saved, draft) : new Set<PrefSection>();
  const dirty = changed.size > 0;
  useEffect(() => onDirty(dirty), [dirty, onDirty]);
  useEffect(() => () => onDirty(false), [onDirty]);
  // écran étroit : le menu défile en largeur, la rubrique ouverte (rechargement, lien) y reste visible
  const list = useRef<HTMLDivElement>(null);
  const saveButton = useRef<HTMLButtonElement>(null);
  const narrow = useNarrow();
  const ready = draft !== undefined;
  useEffect(() => {
    if (ready) list.current?.querySelector(`[data-value="${section}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [section, ready]);

  const save = useMutation({
    mutationFn: (p: Preferences) => savePreferences({ data: p }),
    onSuccess: (r) => {
      if (!r.ok) return setError(r.error);
      qc.setQueryData(["prefs"], r);
      // projet, guide, éditeur ont pu changer : tout est relu
      void qc.invalidateQueries({ predicate: (query) => query.queryKey[0] !== "prefs" });
      toaster.create({ title: m.prefs_saved(), type: "success", duration: 2500 });
      onDone();
    },
    onError: () => setError({ key: "srv_raw", params: { text: m.common_n2_server_not_responding() } }),
  });

  if (q.data && !q.data.ok) return <div className={css({ p: "5" })}><ErrorBox error={{ kind: "config", message: q.data.error }} /></div>;
  if (!draft) return <div className={css({ p: "5" })}><Skeleton h={240} /></div>;
  const set = (patch: Partial<Preferences>) => setDraft({ ...draft, ...patch });
  const toggleTab = (t: TabPath, on: boolean) => set({ tabs: on ? [...draft.tabs, t] : draft.tabs.filter((x) => x !== t) });
  const lang = getLang();
  const allTabs = draft.tabs.length === CHOOSABLE_TABS.length;

  const panels: Record<PrefSection, ReactNode> = {
    general: (
      <>
        <Field title={m.prefs_language()} hint={m.prefs_language_reload()}>
          <Segmented
            label={m.prefs_language()}
            value={lang}
            onChange={(v) => {
              if (v === lang) return;
              keepDraft(draft);
              setLang(v);
            }}
            items={[
              { value: "fr", label: <span className={flagRow}><FlagFr /> Français</span> },
              { value: "en", label: <span className={flagRow}><FlagUk /> English</span> },
            ]}
          />
        </Field>

        <Field title={m.prefs_links()} hint={draft.links === "chrome" ? m.prefs_links_chrome_hint() : undefined}>
          <Segmented label={m.prefs_links()} value={draft.links} onChange={(links) => set({ links })} items={LINK_TARGETS.map((t) => ({ value: t, label: LINK_LABEL[t]() }))} />
        </Field>

        <Field title={m.prefs_diagnostic()} hint={m.prefs_diagnostic_hint()}>
          <Link
            to="/sources"
            onClick={(e) => {
              // des modifications : on reste, le pied demande quoi en faire (rien n'est perdu sans le dire)
              if (dirty) {
                e.preventDefault();
                onRequestClose();
              } else onDone();
            }}
            className={css({ fontSize: "md", color: "info", alignSelf: "flex-start" })}>
            {m.prefs_source_status()} →
          </Link>
        </Field>
      </>
    ),

    apparence: <ThemeField />,

    // une ligne par groupe de la barre ; « Tout afficher / Tout masquer » sur la ligne du titre
    onglets: (
      <Field
        title={m.prefs_tabs()}
        hint={m.prefs_tabs_hint()}
        action={
          <Button variant="link" size="xs" onClick={() => set({ tabs: allTabs ? [] : [...CHOOSABLE_TABS] })}>
            {allTabs ? m.prefs_hide_all() : m.prefs_show_all()}
          </Button>
        }
      >
        <div className={css({ display: "grid", gridTemplateColumns: "max-content repeat(3, minmax(0, 1fr))", alignItems: "center", columnGap: "2", rowGap: "1.5", smDown: { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" } })}>
          {TAB_GROUPS.map((group, i) => (
            <Fragment key={i}>
              <span className={css({ textStyle: "caption", color: "muted", pr: "2", smDown: { gridColumn: "1 / -1", pt: "1" } })}>{GROUP_LABEL[group[0]]?.()}</span>
              {group.includes(HOME_TAB as never) && (
                <ToggleChip pressed disabled icon={<Icon name="lock" size={12} />} title={m.prefs_tabs_hint()} onClick={() => {}}>
                  {m.tab_dashboard()}
                </ToggleChip>
              )}
              {CHOOSABLE_TABS.filter((t) => (group as readonly TabPath[]).includes(t)).map((t) => (
                <ToggleChip key={t} pressed={draft.tabs.includes(t)} onClick={() => toggleTab(t, !draft.tabs.includes(t))}>
                  {TAB_LABEL[t]()}
                </ToggleChip>
              ))}
              {/* chaque groupe commence sur une nouvelle ligne */}
              <span aria-hidden className={css({ gridColumn: "1 / -1", h: 0 })} />
            </Fragment>
          ))}
        </div>
      </Field>
    ),

    code: (
      <>
        <Field title={m.prefs_project()} hint={m.prefs_project_hint()}>
          <PathInput label={m.prefs_project()} value={draft.projectPath} onChange={(projectPath) => set({ projectPath })} check="project" saved={saved?.projectPath} />
        </Field>

        <Field title={m.prefs_editor()} hint={draft.editor === "github" ? m.prefs_github_hint() : undefined}>
          <Segmented label={m.prefs_editor()} value={draft.editor} onChange={(editor) => set({ editor })} items={EDITORS.map((e) => ({ value: e, label: EDITOR_LABEL[e] }))} />
          {draft.editor === "jetbrains" && <PathInput label={m.prefs_jetbrains_path()} value={draft.jetbrains} onChange={(jetbrains) => set({ jetbrains })} check="jetbrains" saved={saved?.jetbrains} />}
        </Field>

        {/* l'option du guide n'existe qu'une fois le secret débloqué (src/features/secret/Konami.tsx) */}
        {saved?.secret.unlocked && (
          <Field title={m.prefs_guide()}>
            <Segmented
              label={m.prefs_guide()}
              value={draft.guide.enabled ? "on" : "off"}
              onChange={(v) => {
                touchGuide();
                set({ guide: { ...draft.guide, enabled: v === "on" } });
              }}
              items={[
                { value: "off", label: m.prefs_guide_off() },
                { value: "on", label: m.prefs_guide_on() },
              ]}
            />
            {draft.guide.enabled && (
              <>
                <PathInput label={m.prefs_guide_path()} value={draft.guide.path} onChange={(path) => set({ guide: { ...draft.guide, path } })} check="guide" saved={saved?.guide.path} />
                {/* réglages transmis au guide à son chargement (src/features/guide/embed.ts) */}
                <div role="group" aria-labelledby={readingId} className={css({ display: "flex", flexDirection: "column", gap: "2", mt: "1" })}>
                  <span id={readingId} className={css({ fontSize: "sm", color: "muted" })}>
                    {m.prefs_guide_reading()}
                  </span>
                  <SettingSwitch
                    title={m.prefs_guide_references()}
                    hint={m.prefs_guide_references_hint()}
                    checked={draft.guide.references}
                    onChange={(references) => set({ guide: { ...draft.guide, references } })}
                  />
                  <SettingSwitch title={m.prefs_guide_terms()} hint={m.prefs_guide_terms_hint()} checked={draft.guide.terms} onChange={(terms) => set({ guide: { ...draft.guide, terms } })} />
                </div>
              </>
            )}
          </Field>
        )}

        {/* affiché seulement : la page ne peut pas changer le fichier que N2 écrit (docs/adr/0010-fichier-de-rappels.md) */}
        <Field title={m.prefs_remind_path()} hint={m.prefs_remind_config_hint()}>
          <code className={css({ fontFamily: "mono", fontSize: "sm", overflowWrap: "anywhere" })}>{draft.remindPath}</code>
        </Field>
      </>
    ),

    "a-propos": <About />,
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        save.mutate(draft);
      }}
      className={css({ display: "flex", flexDirection: "column", h: "min(620px, calc(90vh - 60px))", smDown: { h: "calc(90vh - 60px)" } })}
    >
      {/* menu des rubriques (onglets verticaux ; en haut, horizontal, sur un écran étroit) et la rubrique ouverte, qui défile seule */}
      <Tabs.Root
        value={section}
        onValueChange={(e) => onSection(e.value as PrefSection)}
        orientation={narrow ? "horizontal" : "vertical"}
        // une rubrique n'est montée qu'à sa première ouverture (photo de l'auteur, vérification des chemins)
        lazyMount
        className={css({ flex: 1, minH: 0, display: "grid", gridTemplateColumns: "200px minmax(0, 1fr)", smDown: { gridTemplateColumns: "minmax(0, 1fr)", gridTemplateRows: "auto minmax(0, 1fr)" } })}
      >
        <Tabs.List
          ref={list}
          aria-label={m.prefs_sections()}
          className={css({
            display: "flex",
            flexDirection: "column",
            gap: "0.5",
            p: "2",
            bg: "surface.alt",
            borderRight: "1px solid token(colors.border)",
            smDown: { flexDirection: "row", overflowX: "auto", borderRight: "none", borderBottom: "1px solid token(colors.border)" },
          })}
        >
          {PREF_SECTIONS.map((s) => (
            <Tabs.Trigger key={s} value={s} className={sectionTab}>
              <Icon name={SECTION[s].icon} size={16} />
              {SECTION[s].label()}
              {changed.has(s) && (
                <span title={m.prefs_unsaved()} className={css({ ml: "auto", w: "2", h: "2", borderRadius: "full", bg: "accent", flex: "none", boxShadow: "neonText", smDown: { ml: "1" } })}>
                  <span className={srOnly}>{m.prefs_section_changed()}</span>
                </span>
              )}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        {PREF_SECTIONS.map((s) => (
          <Tabs.Content key={s} value={s} className={css({ overflowY: "auto", px: "5", pb: "4", display: "flex", flexDirection: "column", gap: "1", _focusVisible: { outline: "none" } })}>
            {panels[s]}
          </Tabs.Content>
        ))}
      </Tabs.Root>

      {/* pied : où c'est enregistré (ou qu'il reste des modifications), l'erreur du serveur, et les boutons */}
      <div className={css({ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "2", px: "5", py: "3", borderTop: "1px solid token(colors.border)" })}>
        {error && <p role="alert" className={css({ flexBasis: "100%", color: "bad", fontSize: "md" })}>{msg(error)}</p>}
        {confirming ? (
          <span role="alert" className={css({ flex: "1 1 auto", fontSize: "md", fontWeight: "semibold" })}>
            {m.prefs_discard_question()}
          </span>
        ) : (
          <span className={css({ flex: "1 1 auto", textStyle: "caption", color: dirty ? "text" : "muted", display: "inline-flex", alignItems: "center", gap: "1.5" })}>
            {dirty && <span aria-hidden className={css({ w: "2", h: "2", borderRadius: "full", bg: "accent", boxShadow: "neonText", flex: "none" })} />}
            {dirty ? m.prefs_unsaved() : m.prefs_saved_where()}
          </span>
        )}
        {/* les boutons restent ensemble, à droite (sur une seconde ligne si la place manque) */}
        <div className={css({ display: "flex", gap: "2", ml: "auto" })}>
          {confirming ? (
            <>
              <Button
                size="sm"
                onClick={() => {
                  onKeepEditing();
                  // le bouton disparaît : le focus va sur « Enregistrer » plutôt que de retomber sur la page
                  requestAnimationFrame(() => saveButton.current?.focus());
                }}
                autoFocus
              >
                {m.prefs_keep_editing()}
              </Button>
              <Button size="sm" onClick={onDone}>
                {m.prefs_discard()}
              </Button>
            </>
          ) : (
            <Button size="sm" onClick={onRequestClose}>
              {m.prefs_cancel()}
            </Button>
          )}
          <Button ref={saveButton} size="sm" variant="solid" type="submit" disabled={!dirty || save.isPending}>
            {m.prefs_save()}
          </Button>
        </div>
      </div>
    </form>
  );
}

const sectionTab = css({
  display: "flex",
  alignItems: "center",
  gap: "2.5",
  w: "full",
  px: "3",
  py: "2",
  border: "none",
  borderRadius: "md",
  bg: "transparent",
  textAlign: "left",
  fontFamily: "display",
  fontWeight: "semibold",
  fontSize: "md",
  color: "muted",
  cursor: "pointer",
  whiteSpace: "nowrap",
  _hover: { color: "text", bg: "surface" },
  _selected: { color: "text", bg: "surface", boxShadow: "neonFrame", textShadow: "neonText" },
  _focusVisible: { outline: "2px solid token(colors.accent)", outlineOffset: "-2px" },
  smDown: { w: "auto" },
});

const srOnly = css({ position: "absolute", w: "1px", h: "1px", overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" });

const THEME_LABEL: Record<ThemeId, () => string> = { enseigne: m.theme_enseigne, classique: m.theme_classique, miami: m.theme_miami, retrowave: m.theme_retrowave, holo: m.theme_holo, aubergine: m.theme_aubergine };

/**
 * Apparence : quand afficher le thème de jour ou de nuit, une galerie de tous les thèmes, et les clignotements du logo.
 * Appliqué tout de suite (cookie, src/features/theme). Dans la galerie, un thème clair devient le thème de jour, un
 * sombre le thème de nuit ; Enseigne existe dans les deux : sa moitié claire pour le jour, sa moitié sombre pour la nuit.
 */
function ThemeField() {
  const [theme, setChoice] = useState(getTheme);
  const change = (patch: Partial<ThemeChoice>) => {
    const next = { ...theme, ...patch };
    setTheme(next);
    setChoice(next);
  };
  // Enseigne en premier, puis les clairs et les sombres : deux rangées de trois sur un écran large
  const others = [...DAY_THEMES, ...NIGHT_THEMES].filter((t) => t !== "enseigne");
  return (
    <>
      <Field title={m.prefs_theme_when()} hint={m.prefs_theme_hint()}>
        <Segmented<ThemeMode>
          label={m.prefs_theme_when()}
          value={theme.mode}
          onChange={(mode) => change({ mode })}
          items={[
            { value: "auto", label: m.prefs_theme_auto() },
            { value: "day", label: m.prefs_theme_day_only() },
            { value: "night", label: m.prefs_theme_night_only() },
          ]}
        />
      </Field>

      <Field title={m.prefs_theme_gallery()} hint={m.prefs_theme_gallery_hint()}>
        <div className={css({ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "3", smDown: { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" } })}>
          <ThemeTile id="enseigne" choice={theme} onPick={change} />
          {others.map((t) => (
            <ThemeTile key={t} id={t} choice={theme} onPick={change} />
          ))}
        </div>
      </Field>

      <Field title={m.prefs_logo()}>
        <SettingSwitch title={m.prefs_logo_blink()} hint={m.prefs_logo_blink_hint()} checked={theme.logoBlink} onChange={(logoBlink) => change({ logoBlink })} />
      </Field>
    </>
  );
}

const isDay = (t: ThemeId): t is DayTheme => (DAY_THEMES as readonly string[]).includes(t);
const isNight = (t: ThemeId): t is NightTheme => (NIGHT_THEMES as readonly string[]).includes(t);

/** Vignette d'un thème : son aperçu (une moitié claire et une sombre pour Enseigne), son nom, et s'il sert le jour ou la nuit */
function ThemeTile({ id, choice, onPick }: { id: ThemeId; choice: ThemeChoice; onPick: (patch: Partial<ThemeChoice>) => void }) {
  const day = choice.day === id;
  const night = choice.night === id;
  const name = THEME_LABEL[id]();
  // les moitiés de la vignette : celle du jour (thème clair), celle de la nuit (thème sombre)
  const halves = [
    ...(isDay(id) ? [{ scheme: 0 as const, on: day, pick: () => onPick({ day: id }), label: m.prefs_theme_pick_day({ name }) }] : []),
    ...(isNight(id) ? [{ scheme: 1 as const, on: night, pick: () => onPick({ night: id }), label: m.prefs_theme_pick_night({ name }) }] : []),
  ];
  return (
    <div
      data-selected={day || night || undefined}
      className={css({
        display: "flex",
        flexDirection: "column",
        borderRadius: "lg",
        border: "1px solid token(colors.border)",
        bg: "surface.alt",
        overflow: "hidden",
        transition: "box-shadow 0.15s, border-color 0.15s",
        _selected: { borderColor: "accent", boxShadow: "neonFrame" },
      })}
    >
      <div className={css({ display: "flex" })}>
        {halves.map((h) => (
          <button
            key={h.scheme}
            type="button"
            aria-pressed={h.on}
            aria-label={h.label}
            title={h.label}
            onClick={h.pick}
            className={css({ flex: 1, minW: 0, p: 0, border: "none", bg: "transparent", cursor: "pointer", _focusVisible: { outline: "2px solid token(colors.accent)", outlineOffset: "-2px" } })}
          >
            <ThemePreview theme={id} scheme={h.scheme} />
          </button>
        ))}
      </div>
      <div className={css({ display: "flex", alignItems: "center", gap: "1.5", flexWrap: "wrap", px: "2.5", py: "1.5", borderTop: "1px solid token(colors.border)" })}>
        <span className={css({ fontSize: "sm", fontWeight: "semibold", color: day || night ? "text" : "muted", mr: "auto" })}>{name}</span>
        {day && <ThemeBadge icon="sun" label={m.prefs_theme_badge_day()} />}
        {night && <ThemeBadge icon="moon" label={m.prefs_theme_badge_night()} />}
      </div>
    </div>
  );
}

const ThemeBadge = ({ icon, label }: { icon: IconName; label: string }) => (
  <span className={css({ display: "inline-flex", alignItems: "center", gap: "1", px: "1.5", borderRadius: "full", bg: "accent.soft", color: "text", fontSize: "xs", fontWeight: "semibold" })}>
    <Icon name={icon} size={11} />
    {label}
  </span>
);

/** Police des titres d'un thème (jeton fonts.*), pour le « Aa » de son aperçu */
const headingFont = (t: ThemeId) => token.var((t === "enseigne" ? "fonts.sign" : THEME_FONTS[t].heading.slice(1, -1)) as Parameters<typeof token.var>[0]);

/** Aperçu d'un thème : ses couleurs (src/styles/themes.ts) sur une barre et une carte miniatures ; décoratif (le nom est sur le bouton) */
function ThemePreview({ theme, scheme }: { theme: ThemeId; scheme: 0 | 1 }) {
  const c = themeColors(theme, scheme);
  const ink = theme === "enseigne" ? undefined : THEME_GRADIENTS[theme].headingInk;
  return (
    <span aria-hidden style={{ background: c.bg }} className={css({ display: "flex", flexDirection: "column", h: "84px", textAlign: "left" })}>
      <span style={{ background: c.surface, borderBottom: `1px solid ${c.border}` }} className={css({ display: "flex", alignItems: "center", gap: "1", h: "14px", px: "1.5" })}>
        <span style={{ background: c.accent }} className={css({ w: "10px", h: "4px", borderRadius: "full" })} />
        <span style={{ background: c.muted }} className={css({ w: "8px", h: "4px", borderRadius: "full", opacity: 0.5 })} />
        <span style={{ background: c.muted }} className={css({ w: "8px", h: "4px", borderRadius: "full", opacity: 0.5 })} />
      </span>
      <span style={{ background: c.surface, border: `1px solid ${c.border}` }} className={css({ display: "flex", flexDirection: "column", gap: "1", m: "2", p: "1.5", borderRadius: "md", flex: 1 })}>
        <span
          style={{ fontFamily: headingFont(theme), color: c.text, ...(ink ? { backgroundImage: ink, backgroundClip: "text", WebkitBackgroundClip: "text", color: "transparent" } : {}) }}
          className={css({ fontSize: "sm", lineHeight: "1", alignSelf: "flex-start" })}
        >
          Aa
        </span>
        <span style={{ background: c.muted }} className={css({ h: "3px", w: "80%", borderRadius: "full", opacity: 0.45 })} />
        <span className={css({ display: "flex", alignItems: "center", gap: "1", mt: "auto" })}>
          <span style={{ background: c.accent }} className={css({ h: "7px", w: "22px", borderRadius: "full" })} />
          <span style={{ background: c.ok }} className={css({ h: "5px", w: "5px", borderRadius: "full" })} />
          <span style={{ background: c.info }} className={css({ h: "5px", w: "5px", borderRadius: "full" })} />
        </span>
      </span>
    </span>
  );
}

/** Rubrique des préférences : un titre en simple texte ; `action` : un lien posé sur la ligne du titre (ex. « Tout masquer ») */
function Field({ title, hint, action, children }: { title?: string; hint?: string; action?: ReactNode; children?: ReactNode }) {
  return (
    <section className={css({ display: "flex", flexDirection: "column", gap: "2", pb: "2" })}>
      {title && (
        <H3>
          {title}
          {action && <span className={css({ ml: "auto", textTransform: "none", letterSpacing: "normal", fontWeight: "normal" })}>{action}</span>}
        </H3>
      )}
      {children}
      {hint && <p className={css({ fontSize: "sm", color: "muted" })}>{hint}</p>}
    </section>
  );
}

/** Interrupteur d'un réglage : son nom sur la ligne de l'interrupteur (toute la ligne est cliquable), son explication dessous */
function SettingSwitch({ title, hint, checked, onChange }: { title: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  const hintId = useId();
  return (
    <div className={css({ display: "flex", flexDirection: "column", gap: "0.5" })}>
      <Switch
        checked={checked}
        onChange={onChange}
        describedBy={hintId}
        className={css({ w: "full", justifyContent: "space-between", gap: "4" })}
        label={<span className={css({ fontSize: "md", color: "text" })}>{title}</span>}
      />
      <span id={hintId} className={css({ fontSize: "sm", color: "muted" })}>
        {hint}
      </span>
    </div>
  );
}

/** Écran étroit (point de rupture `sm` de Panda) : le menu des rubriques passe en haut, à l'horizontale */
const NARROW = "(max-width: 639.98px)";
function useNarrow() {
  const [narrow, setNarrow] = useState(() => typeof window !== "undefined" && window.matchMedia(NARROW).matches);
  useEffect(() => {
    const q = window.matchMedia(NARROW);
    const on = () => setNarrow(q.matches);
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  return narrow;
}

type PathKind = Parameters<typeof checkPrefPath>[0]["data"]["kind"];
const PATH_OK: Record<PathKind, () => string> = { project: m.prefs_path_ok_project, jetbrains: m.prefs_path_ok_jetbrains, guide: m.prefs_path_ok_guide };

/**
 * Champ d'un chemin. Avec `check`, le serveur le vérifie pendant la saisie (400 ms après la dernière touche, mêmes
 * règles qu'à l'enregistrement) : ✓ s'il convient, sinon la raison, sous le champ. Un chemin déjà enregistré (`saved`)
 * qui ne convient plus est signalé en orange, sans marquer le champ invalide : l'enregistrement ne le revérifie pas.
 */
function PathInput({ label, value, onChange, check, saved }: { label: string; value: string; onChange: (v: string) => void; check?: PathKind; saved?: string }) {
  const statusId = useId();
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), 400);
    return () => clearTimeout(t);
  }, [value]);
  const path = settled.trim();
  const q = useQuery({
    queryKey: ["prefs-path", check, path],
    queryFn: () => checkPrefPath({ data: { kind: check as PathKind, path } }),
    enabled: Boolean(check && path),
    staleTime: 5_000,
    retry: false,
  });
  const active = Boolean(check && value.trim());
  const waiting = active && (value !== settled || q.isFetching);
  const result = active && !waiting ? q.data : undefined;
  const invalid = Boolean(result && !result.ok && value.trim() !== saved?.trim());
  const status = waiting ? (
    <span className={css({ color: "muted" })}>{m.prefs_path_checking()}</span>
  ) : result?.ok && result.checked ? (
    <span className={css({ color: "ok", display: "inline-flex", alignItems: "center", gap: "1" })}>
      <Icon name="check" size={12} />
      {check && PATH_OK[check]()}
    </span>
  ) : result && !result.ok ? (
    <span className={invalid ? css({ color: "bad", display: "inline-flex", alignItems: "flex-start", gap: "1" }) : css({ color: "warn", display: "inline-flex", alignItems: "flex-start", gap: "1" })}>
      <Icon name="close" size={12} className={css({ mt: "0.5" })} />
      {msg(result.error)}
    </span>
  ) : null;
  return (
    <div className={css({ display: "flex", flexDirection: "column", gap: "1" })}>
      <label className={css({ display: "flex", flexDirection: "column", gap: "1", fontSize: "sm", color: "muted" })}>
        {label}
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          spellCheck={false}
          autoComplete="off"
          aria-invalid={invalid || undefined}
          aria-describedby={check ? statusId : undefined}
          className={css(input.raw(), { fontFamily: "mono", fontSize: "sm", _invalid: { borderColor: "bad" } })}
        />
      </label>
      {check && (
        <span id={statusId} aria-live="polite" className={css({ fontSize: "sm", minH: "1lh", overflowWrap: "anywhere" })}>
          {status}
        </span>
      )}
    </div>
  );
}

const flagRow = css({ display: "inline-flex", alignItems: "center", gap: "1.5" });
const flag = css({ w: "18px", h: "12px", borderRadius: "2px", flex: "none", boxShadow: "0 0 0 1px rgb(0 0 0 / 12%)" });

const FlagFr = () => (
  <svg viewBox="0 0 3 2" className={flag} aria-hidden>
    <rect width="1" height="2" fill="#0055A4" />
    <rect x="1" width="1" height="2" fill="#FFFFFF" />
    <rect x="2" width="1" height="2" fill="#EF4135" />
  </svg>
);

const FlagUk = () => (
  <svg viewBox="0 0 60 30" preserveAspectRatio="none" className={flag} aria-hidden>
    <clipPath id="n2-uk-t">
      <path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z" />
    </clipPath>
    <rect width="60" height="30" fill="#012169" />
    <path d="M0,0 L60,30 M60,0 L0,30" stroke="#FFFFFF" strokeWidth="6" />
    <path d="M0,0 L60,30 M60,0 L0,30" clipPath="url(#n2-uk-t)" stroke="#C8102E" strokeWidth="4" />
    <path d="M30,0 v30 M0,15 h60" stroke="#FFFFFF" strokeWidth="10" />
    <path d="M30,0 v30 M0,15 h60" stroke="#C8102E" strokeWidth="6" />
  </svg>
);
