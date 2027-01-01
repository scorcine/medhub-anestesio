const ANEST_MASCOT_SEEN_KEY = "medhub-anestesio-mascot-welcome-v1";

const ANEST_MOCK_FRAMES = [
  {
    title: "Painel de hoje · R1",
    steps: ["Vias aéreas · avaliação e dispositivos", "Farmacologia · hipnóticos e BNM", "Monitorização · capnografia e SpO₂"],
    nav: 0
  },
  {
    title: "Banco · TEA",
    steps: ["Questão objetiva · via aérea difícil", "Conduta · laringoespasmo", "Revisão · algoritmo de resgate"],
    nav: 1
  },
  {
    title: "Materiais · R2",
    steps: ["Obstetrícia · cesárea e hipotensão", "Pediatria · jejum e via aérea", "Regional · toxicidade de AL"],
    nav: 2
  },
  {
    title: "Trilha · TSA",
    steps: ["Temas avançados · fisiologia", "Evidência · diretrizes perioperatórias", "Discussão · casos de alta complexidade"],
    nav: 3
  }
];

function anestPrefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function anestRevealOnScroll() {
  const items = document.querySelectorAll(".reveal");
  if (!items.length) return;

  if (anestPrefersReducedMotion() || !("IntersectionObserver" in window)) {
    items.forEach((el) => el.classList.add("is-visible"));
    return;
  }

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.16 });

  items.forEach((el) => observer.observe(el));
}

function anestCycleMock() {
  const title = document.getElementById("mock-title");
  if (!title || anestPrefersReducedMotion()) return;

  let index = 0;
  const nav = document.querySelectorAll("[data-mock-nav]");
  const steps = [
    document.getElementById("mock-step-1"),
    document.getElementById("mock-step-2"),
    document.getElementById("mock-step-3")
  ];

  setInterval(() => {
    index = (index + 1) % ANEST_MOCK_FRAMES.length;
    const frame = ANEST_MOCK_FRAMES[index];
    title.textContent = frame.title;
    steps.forEach((el, i) => {
      if (el) el.textContent = frame.steps[i];
    });
    nav.forEach((el, i) => el.classList.toggle("on", i === frame.nav));
  }, 3200);
}

function anestPulseVitals() {
  const nodes = document.querySelectorAll("[data-vital]");
  if (!nodes.length || anestPrefersReducedMotion()) return;

  setInterval(() => {
    nodes.forEach((node) => {
      const key = node.getAttribute("data-vital");
      if (key === "fc") node.textContent = String(70 + Math.round(Math.random() * 6));
      if (key === "spo2") node.textContent = String(98 + Math.round(Math.random() * 2));
      if (key === "etco2") node.textContent = String(34 + Math.round(Math.random() * 4));
    });
  }, 1800);
}

function anestOpenMascot() {
  const modal = document.getElementById("mascot-modal");
  const video = document.getElementById("mascot-video");
  if (!modal) return;
  modal.hidden = false;
  if (video) {
    video.currentTime = 0;
    video.play().catch(() => {});
  }
}

function anestCloseMascot() {
  const modal = document.getElementById("mascot-modal");
  const video = document.getElementById("mascot-video");
  if (!modal) return;
  modal.hidden = true;
  if (video) video.pause();
  try {
    localStorage.setItem(ANEST_MASCOT_SEEN_KEY, "1");
  } catch (e) {}
}

function anestBootMascot() {
  const dock = document.getElementById("mascot-dock");
  const modal = document.getElementById("mascot-modal");
  if (!modal) return;

  if (dock) dock.addEventListener("click", anestOpenMascot);
  modal.querySelectorAll("[data-mascot-close]").forEach((el) => {
    el.addEventListener("click", anestCloseMascot);
  });

  let seen = false;
  try {
    seen = localStorage.getItem(ANEST_MASCOT_SEEN_KEY) === "1";
  } catch (e) {}

  if (!seen && document.body.classList.contains("landing-body")) {
    window.setTimeout(anestOpenMascot, 900);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  anestRevealOnScroll();
  anestCycleMock();
  anestPulseVitals();
  anestBootMascot();
});
