const ANEST_FILTER_KEY = "medhub-anestesio-filters-v1";

const ANEST_CAST = {
  r1: {
    mood: "primeiro plantão",
    joke: "Capacete novo, olho arregalado e a via aérea pedindo licença.",
    cta: "Entrar no R1"
  },
  r2: {
    mood: "sala especial",
    joke: "Agora a sala ganhou bebê, gestante e bloqueio no mesmo plantão.",
    cta: "Entrar no R2"
  },
  r3: {
    mood: "quase chefia",
    joke: "Café na mão, UTI no radar e cara de quem já viu o capnógrafo piscar.",
    cta: "Entrar no R3"
  },
  tea: {
    mood: "hora do crachá",
    joke: "A prova de título chegou sorrindo. Você também pode.",
    cta: "Entrar no TEA"
  },
  tsa: {
    mood: "modo chefão",
    joke: "Jaleco de gala, tema avançado e zero pose de sofrimento.",
    cta: "Entrar no TSA"
  }
};

const anestState = {
  panel: "entrada",
  year: "all",
  exam: "all",
  topic: "all",
  curriculum: null,
  questions: { items: [] },
  materials: { items: [] }
};

function anestLoadFilters() {
  try {
    const saved = JSON.parse(localStorage.getItem(ANEST_FILTER_KEY) || "{}");
    if (saved.year) anestState.year = saved.year;
    if (saved.exam) anestState.exam = saved.exam;
  } catch (e) {}
}

function anestSaveFilters() {
  localStorage.setItem(ANEST_FILTER_KEY, JSON.stringify({
    year: anestState.year,
    exam: anestState.exam
  }));
}

function anestFilters() {
  return {
    year: anestState.year,
    exam: anestState.exam,
    topic: anestState.topic
  };
}

function anestCurrentArea() {
  if (anestState.exam === "tea" || anestState.exam === "tsa") return anestState.exam;
  if (["r1", "r2", "r3"].includes(anestState.year)) return anestState.year;
  return "all";
}

function anestAreaLabel(area) {
  if (area === "all") return "Toda a residência";
  const track = (anestState.curriculum?.tracks || []).find((item) => item.id === area);
  return track ? `${track.label} · ${track.title}` : area.toUpperCase();
}

function anestCloseSidebar() {
  document.body.classList.remove("sidebar-open");
  const toggle = document.getElementById("sidebar-toggle");
  const backdrop = document.getElementById("sidebar-backdrop");
  if (toggle) toggle.setAttribute("aria-expanded", "false");
  if (backdrop) backdrop.hidden = true;
}

function anestOpenSidebar() {
  document.body.classList.add("sidebar-open");
  const toggle = document.getElementById("sidebar-toggle");
  const backdrop = document.getElementById("sidebar-backdrop");
  if (toggle) toggle.setAttribute("aria-expanded", "true");
  if (backdrop) backdrop.hidden = false;
}

function anestSetPanel(panel) {
  anestState.panel = panel;
  document.querySelectorAll("[data-panel]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-panel") === panel);
  });
  document.querySelectorAll("[data-panel-view]").forEach((view) => {
    view.classList.toggle("hidden", view.getAttribute("data-panel-view") !== panel);
  });
  anestRender();
  anestCloseSidebar();
}

function anestSetArea(area, panel) {
  if (["r1", "r2", "r3"].includes(area)) {
    anestState.year = area;
    anestState.exam = "all";
  } else if (area === "tea" || area === "tsa") {
    anestState.year = "all";
    anestState.exam = area;
  } else {
    anestState.year = "all";
    anestState.exam = "all";
  }
  anestSaveFilters();
  anestSetPanel(panel || "hoje");
}

function anestCastSvg(id) {
  const faces = {
    r1: `
      <svg class="cast-face" viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="64" r="34" fill="#f3c7a5"/>
        <path d="M28 58c4-24 60-24 64 0v-8c0-16-14-28-32-28S28 34 28 50z" fill="#0f8f8b"/>
        <circle cx="48" cy="64" r="5.5" fill="#142033"/>
        <circle cx="74" cy="62" r="7" fill="#142033"/>
        <circle cx="76" cy="60" r="2.2" fill="#fff"/>
        <path d="M50 80c6 7 16 7 22 0" fill="none" stroke="#142033" stroke-width="3" stroke-linecap="round"/>
        <path d="M86 78c10 2 16 10 14 18" fill="none" stroke="#9eb0c6" stroke-width="4" stroke-linecap="round"/>
        <rect x="96" y="90" width="10" height="16" rx="3" fill="#67e8f9"/>
        <circle cx="40" cy="74" r="4" fill="#f0a3a0" opacity=".7"/>
        <path d="M78 48c6-8 14-6 16 0" fill="none" stroke="#142033" stroke-width="2.4" stroke-linecap="round"/>
      </svg>`,
    r2: `
      <svg class="cast-face" viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="52" cy="64" r="32" fill="#e8b892"/>
        <path d="M22 56c4-22 56-22 60 0v-6c0-15-13-26-30-26S22 35 22 50z" fill="#2563eb"/>
        <circle cx="42" cy="64" r="4.5" fill="#142033"/>
        <circle cx="62" cy="64" r="4.5" fill="#142033"/>
        <path d="M44 78c5 6 14 6 18 0" fill="none" stroke="#142033" stroke-width="3" stroke-linecap="round"/>
        <circle cx="88" cy="78" r="16" fill="#f7d7c4"/>
        <circle cx="83" cy="76" r="2.2" fill="#142033"/>
        <circle cx="93" cy="76" r="2.2" fill="#142033"/>
        <path d="M84 84c3 3 7 3 10 0" fill="none" stroke="#142033" stroke-width="2" stroke-linecap="round"/>
        <path d="M78 64c8-10 20-8 24 2" fill="#fda4af"/>
      </svg>`,
    r3: `
      <svg class="cast-face" viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="58" cy="64" r="33" fill="#d9a57d"/>
        <path d="M26 56c5-22 60-22 64 0v-6c0-16-14-27-32-27S26 34 26 50z" fill="#0a6e6a"/>
        <path d="M42 64h12" stroke="#142033" stroke-width="3.4" stroke-linecap="round"/>
        <path d="M66 64h12" stroke="#142033" stroke-width="3.4" stroke-linecap="round"/>
        <path d="M48 80c6 4 16 4 22 0" fill="none" stroke="#142033" stroke-width="3" stroke-linecap="round"/>
        <rect x="84" y="78" width="18" height="16" rx="3" fill="#f4f8fc" stroke="#142033" stroke-width="2"/>
        <path d="M102 82h6c3 0 3 8 0 8h-6" fill="none" stroke="#142033" stroke-width="2"/>
        <path d="M90 74c2-6 8-6 10 0" fill="none" stroke="#9eb0c6" stroke-width="2"/>
      </svg>`,
    tea: `
      <svg class="cast-face" viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="64" r="33" fill="#f0c2a0"/>
        <path d="M28 56c4-22 60-22 64 0v-6c0-16-14-27-32-27S28 34 28 50z" fill="#142033"/>
        <circle cx="48" cy="64" r="4.8" fill="#142033"/>
        <circle cx="72" cy="64" r="4.8" fill="#142033"/>
        <path d="M46 56l8 2M74 56l-8 2" stroke="#142033" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M50 80c6 6 14 6 20 0" fill="none" stroke="#142033" stroke-width="3" stroke-linecap="round"/>
        <rect x="78" y="84" width="26" height="16" rx="4" fill="#fbbf24"/>
        <text x="91" y="96" text-anchor="middle" font-size="9" font-family="Space Grotesk, sans-serif" fill="#142033">TEA</text>
      </svg>`,
    tsa: `
      <svg class="cast-face" viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="66" r="32" fill="#e2b08a"/>
        <path d="M30 58c4-20 56-20 60 0v-6c0-15-13-26-30-26S30 37 30 52z" fill="#7c3aed"/>
        <circle cx="48" cy="66" r="8" fill="none" stroke="#142033" stroke-width="2.4"/>
        <circle cx="72" cy="66" r="8" fill="none" stroke="#142033" stroke-width="2.4"/>
        <path d="M56 66h8" stroke="#142033" stroke-width="2.4"/>
        <circle cx="48" cy="66" r="3" fill="#142033"/>
        <circle cx="72" cy="66" r="3" fill="#142033"/>
        <path d="M50 82c6 5 14 5 20 0" fill="none" stroke="#142033" stroke-width="3" stroke-linecap="round"/>
        <path d="M60 28l4 8h8l-6 5 2 8-8-5-8 5 2-8-6-5h8z" fill="#fbbf24"/>
      </svg>`
  };
  return faces[id] || "";
}

function anestRenderChrome() {
  const area = anestCurrentArea();
  const titles = {
    entrada: ["Entrada", "Escolha a sala e entre no estudo"],
    hoje: ["Painel de hoje", "Temas da sala escolhida"],
    questoes: ["Questões", "Banco da sala escolhida"],
    materiais: ["Materiais", "Apoio da sala escolhida"],
    estudo: ["Estudo", "Áreas da residência e das provas"]
  };
  const [title, sub] = titles[anestState.panel] || titles.entrada;
  const titleEl = document.getElementById("workspace-title");
  const subEl = document.getElementById("workspace-sub");
  const areaEl = document.getElementById("workspace-area");
  if (titleEl) titleEl.textContent = title;
  if (subEl) subEl.textContent = sub;
  if (areaEl) areaEl.textContent = anestAreaLabel(area);

  document.querySelectorAll("[data-area]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-area") === area);
  });

  const homeLead = document.getElementById("home-lead");
  if (homeLead) {
    const cast = ANEST_CAST[area];
    homeLead.textContent = cast
      ? `${cast.joke} Os temas abaixo já estão filtrados para esta sala.`
      : "O estudo segue o ritmo da sala: vias aéreas, monitorização e decisão perioperatória.";
  }
}

function anestVisibleTracks() {
  const tracks = anestState.curriculum?.tracks || [];
  return tracks.filter((track) => {
    const isYear = ["r1", "r2", "r3"].includes(track.id);
    const isExam = ["tea", "tsa"].includes(track.id);

    if (isYear) {
      if (anestState.year !== "all" && track.id !== anestState.year) return false;
      if (anestState.exam !== "all" && anestState.year === "all") return false;
      return true;
    }

    if (isExam) {
      if (anestState.exam !== "all" && track.id !== anestState.exam) return false;
      if (anestState.year !== "all" && anestState.exam === "all") return false;
      return true;
    }

    return true;
  });
}

function anestRenderEntry() {
  const root = document.getElementById("entry-grid");
  if (!root) return;
  const tracks = anestState.curriculum?.tracks || [];
  root.innerHTML = tracks.map((track) => {
    const cast = ANEST_CAST[track.id] || { mood: track.title, joke: track.summary, cta: `Entrar no ${track.label}` };
    return `
      <button type="button" class="entry-card entry-card--${track.id}" data-area="${track.id}">
        <span class="entry-card-art">${anestCastSvg(track.id)}</span>
        <em>${track.label}</em>
        <strong>${cast.mood}</strong>
        <span>${cast.joke}</span>
        <b>${cast.cta}</b>
      </button>
    `;
  }).join("");

  root.querySelectorAll("[data-area]").forEach((btn) => {
    btn.addEventListener("click", () => anestSetArea(btn.getAttribute("data-area"), "hoje"));
  });
}

function anestRenderHome() {
  const questions = anestState.questions.items || [];
  const materials = anestState.materials.items || [];
  const progress = AnestQuestions.loadProgress();
  const answered = questions.filter((item) => progress[item.id] != null).length;

  document.getElementById("stat-questions").textContent = String(questions.length);
  document.getElementById("stat-materials").textContent = String(materials.length);
  document.getElementById("stat-answered").textContent = String(answered);
  document.getElementById("stat-tracks").textContent = String(anestVisibleTracks().length);

  const list = document.getElementById("home-topics");
  const tracks = anestVisibleTracks();
  const topics = tracks.flatMap((track) =>
    (track.topics || []).map((topic) => ({ ...topic, track: track.label }))
  );

  list.innerHTML = topics.map((topic) => `
    <article class="topic-item">
      <div>
        <strong>${topic.title}</strong>
        <div class="muted">${topic.detail}</div>
      </div>
      <span class="badge">${topic.track}</span>
    </article>
  `).join("");
}

function anestRenderTracks() {
  const root = document.getElementById("tracks-grid");
  root.innerHTML = anestVisibleTracks().map((track) => `
    <button type="button" class="track-card track-card--pick" data-area="${track.id}">
      <em>${track.label}</em>
      <strong>${track.title}</strong>
      <span>${track.summary}</span>
    </button>
  `).join("");

  root.querySelectorAll("[data-area]").forEach((btn) => {
    btn.addEventListener("click", () => anestSetArea(btn.getAttribute("data-area"), "hoje"));
  });
}

function anestRender() {
  anestRenderChrome();
  anestRenderEntry();
  anestRenderHome();
  anestRenderTracks();
  AnestQuestions.mount(document.getElementById("questions-root"), anestState.questions, anestFilters());
  AnestMaterials.mount(document.getElementById("materials-root"), anestState.materials, anestFilters());
}

async function anestBootApp() {
  anestLoadFilters();

  const [curriculum, questions, materials] = await Promise.all([
    fetch("data/curriculum.json").then((r) => r.json()),
    fetch("data/questions.json").then((r) => r.json()),
    fetch("data/materials.json").then((r) => r.json())
  ]);

  anestState.curriculum = curriculum;
  anestState.questions = questions;
  anestState.materials = materials;

  document.querySelectorAll("[data-panel]").forEach((btn) => {
    btn.addEventListener("click", () => anestSetPanel(btn.getAttribute("data-panel")));
  });

  document.querySelectorAll(".sidebar-nav [data-area]").forEach((btn) => {
    btn.addEventListener("click", () => anestSetArea(btn.getAttribute("data-area"), "hoje"));
  });

  document.getElementById("sidebar-toggle")?.addEventListener("click", () => {
    if (document.body.classList.contains("sidebar-open")) anestCloseSidebar();
    else anestOpenSidebar();
  });
  document.getElementById("sidebar-backdrop")?.addEventListener("click", anestCloseSidebar);

  anestSetPanel("entrada");
}

document.addEventListener("DOMContentLoaded", () => {
  if (document.body.classList.contains("app-body")) {
    anestBootApp().catch(() => {
      document.getElementById("questions-root").innerHTML = `
        <div class="empty-state">
          <h3>Não foi possível carregar o conteúdo</h3>
          <p class="muted">Atualize a página. Se o problema continuar, o banco ainda pode estar vazio.</p>
        </div>
      `;
    });
  }

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }
});
