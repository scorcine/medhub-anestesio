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
  anestState.topic = "all";
  anestSaveFilters();
  anestSetPanel(panel || "hoje");
}

function anestOpenFolder(topicId) {
  anestState.topic = topicId || "all";
  anestSetPanel("materiais");
}

function anestVisibleTopics() {
  return anestVisibleTracks().flatMap((track) =>
    (track.topics || []).map((topic) => ({ ...topic, track: track.label, year: track.id }))
  );
}

function anestCastPortrait(id) {
  const labels = {
    r1: "Caricatura do R1 no primeiro plantão",
    r2: "Caricatura do R2 na sala especial",
    r3: "Caricatura do R3 quase na chefia",
    tea: "Caricatura do TEA na hora do crachá",
    tsa: "Caricatura do TSA em modo chefão"
  };
  return `<img class="cast-face" src="/assets/cast-${id}.jpg?v=c5" alt="${labels[id] || "Caricatura MedHub-Anestesio"}" width="320" height="320">`;
}

function anestRenderChrome() {
  const area = anestCurrentArea();
  const titles = {
    entrada: ["Entrada", "Escolha a sala e entre no estudo"],
    hoje: ["Painel de hoje", "Pontos da sala escolhida"],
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
      ? `${cast.joke} Os pontos abaixo já estão nas pastinhas desta sala.`
      : "O estudo segue o programa teórico: pontos 1 a 19 no R1, 20 a 36 no R2 e 37 a 54 no R3.";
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
        <span class="entry-card-art">${anestCastPortrait(track.id)}</span>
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
  const topics = anestVisibleTopics();
  document.getElementById("stat-tracks").textContent = String(topics.length);
  const statLabel = document.querySelector("#stat-tracks")?.previousElementSibling;
  if (statLabel) statLabel.textContent = "Pontos";

  const list = document.getElementById("home-topics");
  list.innerHTML = topics.map((topic) => `
    <button type="button" class="topic-item topic-folder" data-topic="${topic.id}">
      <div>
        <strong>${topic.point ? `Ponto ${topic.point} · ` : ""}${topic.title}</strong>
        <div class="muted">${topic.detail || "Pastinha pronta para o material deste ponto."}</div>
      </div>
      <span class="badge">${topic.track}</span>
    </button>
  `).join("");

  list.querySelectorAll("[data-topic]").forEach((btn) => {
    btn.addEventListener("click", () => anestOpenFolder(btn.getAttribute("data-topic")));
  });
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
  AnestMaterials.mount(
    document.getElementById("materials-root"),
    anestState.materials,
    anestFilters(),
    anestVisibleTopics(),
    anestOpenFolder
  );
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
