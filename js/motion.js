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
    title: "Estudo · TSA",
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

  const mock = document.querySelector(".app-mock");

  setInterval(() => {
    mock?.classList.add("is-switching");
    window.setTimeout(() => {
      index = (index + 1) % ANEST_MOCK_FRAMES.length;
      const frame = ANEST_MOCK_FRAMES[index];
      title.textContent = frame.title;
      steps.forEach((el, i) => {
        if (el) el.textContent = frame.steps[i];
      });
      nav.forEach((el, i) => el.classList.toggle("on", i === frame.nav));
      mock?.classList.remove("is-switching");
    }, 220);
  }, 3800);
}

function anestPulseVitals() {
  const nodes = document.querySelectorAll("[data-vital]");
  if (!nodes.length || anestPrefersReducedMotion()) return;

  setInterval(() => {
    nodes.forEach((node) => {
      const key = node.getAttribute("data-vital");
      const current = Number(node.textContent) || 0;
      if (key === "fc") node.textContent = String(Math.min(76, Math.max(70, current + (Math.random() > 0.5 ? 1 : -1))));
      if (key === "spo2") node.textContent = String(Math.min(100, Math.max(98, current + (Math.random() > 0.5 ? 1 : -1))));
      if (key === "etco2") node.textContent = String(Math.min(38, Math.max(34, current + (Math.random() > 0.5 ? 1 : -1))));
      if (key === "fr") node.textContent = String(Math.min(14, Math.max(11, current + (Math.random() > 0.5 ? 1 : -1))));
      if (key === "pa") {
        const sys = 116 + Math.round(Math.random() * 4);
        node.textContent = sys + "/74";
      }
    });
  }, 2400);
}

document.addEventListener("DOMContentLoaded", () => {
  anestRevealOnScroll();
  anestCycleMock();
  anestPulseVitals();
});
