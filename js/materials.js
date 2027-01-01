const AnestMaterials = (() => {
  function matches(item, filters) {
    if (filters.year !== "all" && item.year !== filters.year) return false;
    if (filters.exam !== "all" && item.exam !== filters.exam && item.exam !== "ambos") return false;
    if (filters.topic !== "all" && item.topic !== filters.topic) return false;
    return true;
  }

  function folderCard(topic) {
    const point = topic.point ? `Ponto ${topic.point}` : topic.track;
    return `
      <button type="button" class="material-card material-folder" data-topic="${topic.id}">
        <p class="badge">${topic.track} · ${point}</p>
        <h3>${topic.title}</h3>
        <p class="muted">${topic.detail || "Pastinha pronta. O material entra aqui quando for enviado."}</p>
      </button>
    `;
  }

  function mount(root, bank, filters, topics, openFolder) {
    const folders = (topics || []).filter((topic) => filters.topic === "all" || topic.id === filters.topic);
    const items = (bank.items || []).filter((item) => matches(item, filters));
    const selected = folders.find((topic) => topic.id === filters.topic);

    if (selected) {
      const files = items.filter((item) => item.topic === selected.id);
      root.innerHTML = `
        <div class="folder-head">
          <button type="button" class="btn btn-ghost" data-back-folders>Todas as pastinhas</button>
          <p class="badge">${selected.track} · ${selected.point ? `Ponto ${selected.point}` : selected.title}</p>
          <h3>${selected.title}</h3>
          <p class="muted">${selected.folder || ""}</p>
        </div>
        ${files.length ? files.map((item) => `
          <article class="material-card">
            <p class="badge">${item.year || selected.track}</p>
            <h3>${item.title}</h3>
            <p class="muted">${item.summary || ""}</p>
          </article>
        `).join("") : `
          <div class="empty-state">
            <h3>Pastinha vazia</h3>
            <p class="muted">O material deste ponto entra aqui quando for enviado.</p>
          </div>
        `}
      `;
      root.querySelector("[data-back-folders]")?.addEventListener("click", () => openFolder("all"));
      return { total: files.length };
    }

    if (!folders.length && !items.length) {
      root.innerHTML = `
        <div class="empty-state">
          <h3>Materiais em preparação</h3>
          <p class="muted">As pastinhas de R1, R2, R3, TEA e TSA já estão separadas. O material entra em cada uma quando for enviado.</p>
        </div>
      `;
      return { total: 0 };
    }

    root.innerHTML = `
      <div class="folder-grid">
        ${folders.map(folderCard).join("")}
      </div>
      ${items.length ? items.map((item) => `
        <article class="material-card">
          <p class="badge">${item.year || "Geral"} · ${item.exam || "Estudo"}</p>
          <h3>${item.title}</h3>
          <p class="muted">${item.summary || ""}</p>
        </article>
      `).join("") : ""}
    `;

    root.querySelectorAll("[data-topic]").forEach((btn) => {
      btn.addEventListener("click", () => openFolder(btn.getAttribute("data-topic")));
    });

    return { total: items.length };
  }

  return { mount };
})();
