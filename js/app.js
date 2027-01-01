const ANEST_FILTER_KEY = "medhub-anestesio-filters-v1";

const anestState = {
  panel: "hoje",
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

function anestSetPanel(panel) {
  anestState.panel = panel;
  document.querySelectorAll("[data-panel]").forEach((btn) => {
    btn.setAttribute("aria-selected", String(btn.getAttribute("data-panel") === panel));
  });
  document.querySelectorAll("[data-panel-view]").forEach((view) => {
    view.classList.toggle("hidden", view.getAttribute("data-panel-view") !== panel);
  });
  anestRender();
}

function anestRenderFilters() {
  document.querySelectorAll("[data-year]").forEach((btn) => {
    btn.setAttribute("aria-pressed", String(btn.getAttribute("data-year") === anestState.year));
  });
  document.querySelectorAll("[data-exam]").forEach((btn) => {
    btn.setAttribute("aria-pressed", String(btn.getAttribute("data-exam") === anestState.exam));
  });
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
    <article class="track-card">
      <em>Eixo ${track.label}</em>
      <strong>${track.title}</strong>
      <span>${track.summary}</span>
    </article>
  `).join("");
}

function anestRender() {
  anestRenderFilters();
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

  document.querySelectorAll("[data-year]").forEach((btn) => {
    btn.addEventListener("click", () => {
      anestState.year = btn.getAttribute("data-year");
      anestSaveFilters();
      anestRender();
    });
  });

  document.querySelectorAll("[data-exam]").forEach((btn) => {
    btn.addEventListener("click", () => {
      anestState.exam = btn.getAttribute("data-exam");
      anestSaveFilters();
      anestRender();
    });
  });

  anestSetPanel("hoje");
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
