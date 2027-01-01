const AnestExams = (() => {
  const LABELS = {
    me1: "ME1",
    me2: "ME2",
    me3: "ME3",
    tea: "TEA",
    tsa: "TSA"
  };

  function matches(item, area) {
    if (!area || area === "all") return true;
    return item.area === area;
  }

  function mount(root, bank, area) {
    if (!root) return { total: 0 };
    const items = (bank.items || []).filter((item) => matches(item, area));

    if (!items.length) {
      const label = LABELS[area] || "ME1, ME2, ME3, TEA e TSA";
      root.innerHTML = `
        <div class="empty-state">
          <h3>Provas na íntegra em preparação</h3>
          <p class="muted">As provas de ${label} entram aqui quando o conteúdo autorizado for enviado.</p>
        </div>
      `;
      return { total: 0 };
    }

    root.innerHTML = items.map((item) => `
      <article class="exam-card">
        <p class="badge">${LABELS[item.area] || item.area || "Prova"}${item.year ? ` · ${item.year}` : ""}</p>
        <h3>${item.title}</h3>
        <p class="muted">${item.summary || ""}</p>
      </article>
    `).join("");

    return { total: items.length };
  }

  return { mount };
})();
