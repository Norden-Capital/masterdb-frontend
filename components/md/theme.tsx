/**
 * Runs in <head> before the first paint (app/layout.tsx): puts the signed-in
 * user's own look (lib/preferences.ts, md_prefs cookie copy) on <html>, or the
 * default look on the sign-in pages and when there is no copy yet.
 */
export { PREFS_SCRIPT as THEME_SCRIPT } from "@/lib/preferences"
