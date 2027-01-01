const AnestExams = (() => {
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const LABELS = {
    me1: "ME1",
    me2: "ME2",
    me3: "ME3",
    tea: "TEA",
    tsa: "TSA"
  };
  let active=null, activeArea=null;

  function matches(item, area) {
    if (!area || area === "all") return true;
    return item.area === area;
  }

  function exit() {
    active=null;
    activeArea=null;
    AnestSimulations.close();
  }

  function install(root, bank, area) {
    const form=document.getElementById("exam-import");
    const input=form.querySelector("input"), button=form.querySelector("button"), status=form.querySelector("[role=status]");
    const render=()=>mount(root,bank(),area());
    const imported=info=>{
      if(!info) return;
      status.textContent=`${info.exams} simulados · ${info.questions} questões neste navegador`;
      button.textContent="Trocar ZIP de simulados";
      render();
    };
    button.disabled=true;
    AnestSimulations.restore().then(imported).catch(()=>{
      status.textContent="Não foi possível restaurar o ZIP salvo. Selecione o arquivo novamente.";
    }).finally(()=>{button.disabled=false;});
    button.onclick=()=>input.click();
    input.onchange=async()=>{
      const file=input.files[0];
      if(!file) return;
      button.disabled=true;
      status.textContent="Conferindo questões, comentários e figuras…";
      try {
        const info=await AnestSimulations.importArchive(file);
        exit();
        imported(info);
      } catch(err) {
        status.textContent="Não foi possível importar: "+(err.message||"arquivo inválido.");
      } finally {
        input.value="";
        button.disabled=false;
      }
    };
  }

  function mount(root, bank, area) {
    if (!root) return { total: 0 };
    const importTools=document.getElementById("exam-import");
    const simulations=AnestSimulations.list().filter(item=>matches(item,area));
    const items=[...simulations,...(bank.items||[]).filter(item=>matches(item,area))];
    if(active) {
      if(activeArea===area&&root.querySelector("[data-simulation-quiz]")) return {total:items.length};
      exit();
    }
    if(importTools) importTools.hidden=false;

    if (!items.length) {
      const label = LABELS[area] || "ME1, ME2, ME3, TEA e TSA";
      root.innerHTML = `
        <div class="empty-state">
          <h3>Nenhum simulado disponível em ${label}</h3>
        </div>
      `;
      return { total: 0 };
    }

    root.innerHTML = items.map((item) => {
      const interactive=Array.isArray(item.items);
      const gradable=interactive?item.items.filter(AnestQuestions.isGradable).length:0;
      return `
      <article class="exam-card">
        <p class="badge">${esc(LABELS[item.area] || item.area || "Prova")}${item.year ? ` · ${esc(item.year)}` : ""}</p>
        <h3>${esc(item.title)}</h3>
        <p class="muted">${interactive?`${item.items.length} questões · ${gradable} pontuáveis` : esc(item.summary || "")}</p>
        ${interactive ? '<button type="button" class="btn btn-primary" data-simulation="'+esc(item.id)+'">Abrir simulado</button>' :
          item.remote ? '<button class="btn btn-primary" data-exam-file="'+esc(item.id)+'">Abrir prova</button>' : ''}
      </article>
    `;}).join("");

    root.querySelectorAll("[data-simulation]").forEach(btn=>btn.onclick=()=>{
      const item=simulations.find(i=>i.id===btn.dataset.simulation);
      if(!item) return;
      active=item.id;
      activeArea=area;
      if(importTools) importTools.hidden=true;
      root.innerHTML='<header class="exam-session"><button type="button" class="btn btn-ghost" data-exam-back>Voltar aos simulados</button><h3 tabindex="-1">'+esc(item.title)+'</h3></header><div data-simulation-quiz></div>';
      root.querySelector("[data-exam-back]").onclick=()=>{exit();mount(root,bank,area);};
      AnestQuestions.mount(root.querySelector("[data-simulation-quiz]"),{items:AnestSimulations.open(item)},{year:"all",exam:"all",topic:"all"},{fullExam:true});
      root.querySelector(".exam-session h3").focus();
    });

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

  return { install, mount, exit };
})();
