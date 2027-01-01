const AnestExams = (() => {
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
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
        <p class="badge">${LABELS[item.area] || item.area || "Prova"}${item.year ? ` · ${esc(item.year)}` : ""}</p>
        <h3>${esc(item.title)}</h3>
        <p class="muted">${esc(item.summary || "")}</p>
        ${item.remote ? '<button class="btn btn-primary" data-exam-file="'+esc(item.id)+'">Abrir prova</button>' : ''}
      </article>
    `).join("");

    root.querySelectorAll("[data-exam-file]").forEach(btn=>btn.onclick=async()=>{
      const item=items.find(i=>i.id===btn.dataset.examFile);if(!item)return;
      const popup=window.open("about:blank","_blank");if(popup)popup.opener=null;
      const label=btn.textContent;btn.disabled=true;btn.textContent="Abrindo…";
      try{const blob=await AnestPrivate.openDocument(item);const url=URL.createObjectURL(blob);
        if(popup)popup.location.href=url;else{const a=document.createElement("a");a.href=url;a.download=item.title+".pdf";a.click();}
        setTimeout(()=>URL.revokeObjectURL(url),120000);
      }catch(e){popup?.close();alert("Não foi possível abrir a prova: "+e.message);}
      finally{btn.disabled=false;btn.textContent=label;}
    });
    return { total: items.length };
  }

  return { mount };
})();
