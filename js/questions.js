const AnestQuestions = (() => {
  const KEY = "medhub-anestesio-progress-v1";

  function loadProgress() {
    try {
      return JSON.parse(localStorage.getItem(KEY) || "{}");
    } catch (e) {
      return {};
    }
  }

  function saveProgress(progress) {
    localStorage.setItem(KEY, JSON.stringify(progress));
  }

  function matches(item, filters) {
    if (filters.year !== "all" && item.year !== filters.year) return false;
    if (filters.exam !== "all" && item.exam !== filters.exam && item.exam !== "ambos") return false;
    if (filters.topic !== "all" && item.topic !== filters.topic) return false;
    return true;
  }

  function renderEmpty(root) {
    root.innerHTML = `
      <div class="empty-state">
        <h3>Banco de questões em preparação</h3>
        <p class="muted">As questões de R1, R2, R3, TEA e TSA entram aqui assim que o conteúdo for enviado. Os filtros e o progresso já estão prontos.</p>
      </div>
    `;
  }

  function renderQuestion(root, items, index, progress) {
    const item = items[index];
    const answered = progress[item.id];
    root.innerHTML = `
      <article class="question-card">
        <p class="badge">${item.year || "Geral"} · ${item.exam || "TEA/TSA"} · ${index + 1}/${items.length}</p>
        <h3>${item.stem}</h3>
        <div class="choice-list">
          ${(item.choices || []).map((choice, i) => {
            let cls = "choice";
            if (answered != null) {
              if (i === item.answer) cls += " is-correct";
              else if (i === answered) cls += " is-wrong";
            }
            return `<button type="button" class="${cls}" data-choice="${i}" ${answered != null ? "disabled" : ""}>${choice}</button>`;
          }).join("")}
        </div>
        ${answered != null && item.comment ? `<p class="muted">${item.comment}</p>` : ""}
        <div class="section-cta">
          <button type="button" class="btn btn-ghost" data-prev ${index === 0 ? "disabled" : ""}>Anterior</button>
          <button type="button" class="btn btn-primary" data-next ${index === items.length - 1 ? "disabled" : ""}>Próxima</button>
        </div>
      </article>
    `;
  }

  function mount(root, bank, filters) {
    const items = (bank.items || []).filter((item) => matches(item, filters));
    if (!items.length) {
      renderEmpty(root);
      return { total: 0, answered: 0 };
    }

    let index = 0;
    const progress = loadProgress();

    const draw = () => {
      renderQuestion(root, items, index, progress);
      root.querySelectorAll("[data-choice]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const item = items[index];
          progress[item.id] = Number(btn.getAttribute("data-choice"));
          saveProgress(progress);
          draw();
        });
      });
      const prev = root.querySelector("[data-prev]");
      const next = root.querySelector("[data-next]");
      if (prev) prev.addEventListener("click", () => { index = Math.max(0, index - 1); draw(); });
      if (next) next.addEventListener("click", () => { index = Math.min(items.length - 1, index + 1); draw(); });
    };

    draw();
    return {
      total: items.length,
      answered: items.filter((item) => progress[item.id] != null).length
    };
  }

  return { mount, loadProgress };
})();
