const AnestMaterials = (() => {
  function matches(item, filters) {
    if (filters.year !== "all" && item.year !== filters.year) return false;
    if (filters.exam !== "all" && item.exam !== filters.exam && item.exam !== "ambos") return false;
    if (filters.topic !== "all" && item.topic !== filters.topic) return false;
    return true;
  }

  function mount(root, bank, filters) {
    const items = (bank.items || []).filter((item) => matches(item, filters));
    if (!items.length) {
      root.innerHTML = `
        <div class="empty-state">
          <h3>Materiais em preparação</h3>
          <p class="muted">Resumos, fichas e textos de apoio para R1, R2, R3, TEA e TSA serão publicados nesta área quando o conteúdo for enviado.</p>
        </div>
      `;
      return { total: 0 };
    }

    root.innerHTML = items.map((item) => `
      <article class="material-card">
        <p class="badge">${item.year || "Geral"} · ${item.exam || "Estudo"}</p>
        <h3>${item.title}</h3>
        <p class="muted">${item.summary || ""}</p>
      </article>
    `).join("");

    return { total: items.length };
  }

  return { mount };
})();
