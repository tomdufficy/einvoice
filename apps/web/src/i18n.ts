/**
 * English / German. The choice is kept in this browser (localStorage) and shared by the app and the help page.
 * Static text carries its German in `data-de` (and `data-de-label` for aria-label); code uses t("English", "Deutsch").
 * The PDF is always German.
 */
export type Lang = "en" | "de";
const KEY = "einvoice.lang";

const stored = localStorage.getItem(KEY);
let current: Lang = stored === "en" || stored === "de" ? stored : navigator.language.toLowerCase().startsWith("de") ? "de" : "en";

export const lang = () => current;
export const t = (en: string, de: string) => (current === "de" ? de : en);

/** Swaps every element marked with data-de into the current language and sets <html lang>. */
export function applyStatic(root: ParentNode = document): void {
  document.documentElement.lang = current;
  for (const el of root.querySelectorAll<HTMLElement>("[data-de]")) {
    el.dataset.en ??= el.textContent ?? "";
    el.textContent = current === "de" ? el.dataset.de! : el.dataset.en;
  }
  for (const el of root.querySelectorAll<HTMLElement>("[data-de-label]")) {
    el.dataset.enLabel ??= el.getAttribute("aria-label") ?? "";
    el.setAttribute("aria-label", current === "de" ? el.dataset.deLabel! : el.dataset.enLabel);
  }
  for (const el of root.querySelectorAll<HTMLElement>("[data-lang]")) el.hidden = el.dataset.lang !== current;
}

/** The switch button shows the other language, in that language. */
export function setupLangSwitch(button: HTMLButtonElement, changed: () => void = () => {}): void {
  const label = () => {
    const other: Lang = current === "de" ? "en" : "de";
    button.textContent = other === "de" ? "Deutsch" : "English";
    button.lang = other;
  };
  button.addEventListener("click", () => {
    current = current === "de" ? "en" : "de";
    localStorage.setItem(KEY, current);
    applyStatic();
    label();
    changed();
  });
  applyStatic();
  label();
}
