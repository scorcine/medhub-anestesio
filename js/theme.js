const ANEST_THEME_KEY = "medhub-anestesio-theme";

function anestGetTheme() {
  const saved = localStorage.getItem(ANEST_THEME_KEY);
  if (saved === "dark" || saved === "light") return saved;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function anestApplyTheme(theme) {
  const next = theme === "dark" ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem(ANEST_THEME_KEY, next);

  const toLight = next === "dark";
  document.querySelectorAll(".theme-toggle").forEach((btn) => {
    btn.setAttribute("aria-label", toLight ? "Ativar modo claro" : "Ativar modo escuro");
    btn.setAttribute("title", toLight ? "Modo claro" : "Modo escuro");
    btn.setAttribute("aria-pressed", String(next === "dark"));
  });
}

function anestToggleTheme() {
  const current = document.documentElement.getAttribute("data-theme") || anestGetTheme();
  anestApplyTheme(current === "dark" ? "light" : "dark");
}

function anestBootTheme() {
  anestApplyTheme(anestGetTheme());
  document.querySelectorAll(".theme-toggle").forEach((btn) => {
    btn.addEventListener("click", anestToggleTheme);
  });
}

document.addEventListener("DOMContentLoaded", anestBootTheme);
