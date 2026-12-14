// Display preferences: theme and reduced motion. Stored on their own key,
// separate from learning progress (`finpath.learning-progress` is never read
// or written here).

export const DISPLAY_PREFERENCES_KEY = "finpath.display-preferences";

export type ThemeChoice = "light" | "dark" | "system";

export type DisplayPreferences = {
  theme: ThemeChoice;
  /** The site's own switch. The system setting also counts; see resolveReducedMotion. */
  reduceMotion: boolean;
};

export const defaultDisplayPreferences: DisplayPreferences = { theme: "system", reduceMotion: false };

export function parseDisplayPreferences(raw: string | null): DisplayPreferences {
  if (!raw) return defaultDisplayPreferences;
  try {
    const value = JSON.parse(raw) as Partial<DisplayPreferences>;
    return {
      theme: value.theme === "light" || value.theme === "dark" || value.theme === "system" ? value.theme : "system",
      reduceMotion: value.reduceMotion === true,
    };
  } catch {
    return defaultDisplayPreferences;
  }
}

/**
 * Runs in <head> before first paint (app/layout.tsx), so the page never shows
 * the wrong theme. It sets <html data-theme="light|dark"> and
 * data-motion="reduce|full". Either the system setting or the site's switch
 * turns reduced motion on. Kept in sync with applyDisplayPreferences below.
 */
export const displayPreferencesScript = `(function(){try{var p={};try{p=JSON.parse(localStorage.getItem(${JSON.stringify(
  DISPLAY_PREFERENCES_KEY,
)})||"{}")||{}}catch(e){}var d=document.documentElement;var t=p.theme==="light"||p.theme==="dark"?p.theme:(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");d.setAttribute("data-theme",t);var r=p.reduceMotion===true||matchMedia("(prefers-reduced-motion: reduce)").matches;d.setAttribute("data-motion",r?"reduce":"full")}catch(e){}})()`;
