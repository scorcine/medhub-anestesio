const AnestExams = (() => {
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const LABELS = {
    me1: "ME1",
    me2: "ME2",
    me3: "ME3",
    tea: "TEA",
    tsa: "TSA"
  };
  let active=null;
  let online=[], catalogState="idle", startCatalog;

  function matches(item, area) {
    if (!area || area === "all") return true;
    return item.area === area;
  }

  function exit() {
    active?.quiz.replaceChildren();
    active=null;
    AnestSimulations.close();
  }

  function install(root, bank, area) {
    const form=document.getElementById("exam-import");
    const input=form.querySelector("input"), button=form.querySelector("button"), status=form.querySelector("[role=status]");
    const render=()=>mount(root,bank(),area());
    startCatalog=()=>{
      if(catalogState==="loading") return;
      catalogState="loading";
      AnestSimulations.catalog().then(items=>{
        online=items;
        catalogState="ready";
      }).catch(()=>{
        catalogState="error";
      }).finally(render);
    };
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
    const overview=document.getElementById("exam-performance");
    const showOnline=area==="all"||area==="me1";
    if(showOnline&&catalogState==="idle"&&!root.closest("[data-panel-view]")?.classList.contains("hidden")) startCatalog?.();
    const currentOnline=online.filter(item=>matches(item,area));
    const onlineIds=new Set(currentOnline.map(item=>item.id));
    const simulations=[...currentOnline,...AnestSimulations.list().filter(item=>matches(item,area)&&!onlineIds.has(item.id))];
    const items=[...simulations,...(bank.items||[]).filter(item=>matches(item,area))];
    if(active) {
      if(active.area===area&&root.querySelector("[data-simulation-quiz]")) return {total:items.length};
      exit();
    }
    overview.hidden=false;
    if(importTools) importTools.hidden=showOnline&&(currentOnline.length>0||catalogState==="loading");
    const catalogNote=showOnline&&catalogState==="error"?
      '<p class="muted" role="status">Não foi possível carregar os simulados online.</p><button type="button" class="btn btn-ghost" data-exam-catalog-retry>Tentar novamente</button>':
      showOnline&&catalogState==="loading"?'<p class="muted" role="status">Carregando simulados…</p>':"";

    if (!items.length) {
      const label = LABELS[area] || "ME1, ME2, ME3, TEA e TSA";
      root.innerHTML = catalogNote || `
        <div class="empty-state">
          <h3>Nenhum simulado disponível em ${label}</h3>
        </div>
      `;
      const retry=root.querySelector("[data-exam-catalog-retry]");
      if(retry) retry.onclick=()=>{startCatalog();mount(root,bank,area);};
      return { total: 0 };
    }

    root.innerHTML = catalogNote + items.map((item) => {
      const interactive=Array.isArray(item.items)||Array.isArray(item.parts);
      const gradable=item.gradable??item.items?.filter(AnestQuestions.isGradable).length;
      const questions=item.questions??item.items?.length;
      const attempt=interactive?AnestQuestions.examAttemptState(item.id):null;
      const openLabel=attempt==="result"?"Ver resultado":attempt==="pending"?"Retomar simulado":"Escolher modo";
      return `
      <article class="exam-card">
        <p class="badge">${esc(LABELS[item.area] || item.area || "Prova")}${item.year ? ` · ${esc(item.year)}` : ""}</p>
        <h3>${esc(item.title)}</h3>
        <p class="muted">${interactive?`${questions} questões · ${gradable} pontuáveis` : esc(item.summary || "")}</p>
        ${interactive ? '<button type="button" class="btn btn-primary" data-simulation="'+esc(item.id)+'">'+openLabel+'</button>' :
          item.remote ? '<button class="btn btn-primary" data-exam-file="'+esc(item.id)+'">Abrir prova</button>' : ''}
      </article>
    `;}).join("");
    const retry=root.querySelector("[data-exam-catalog-retry]");
    if(retry) retry.onclick=()=>{startCatalog();mount(root,bank,area);};

    root.querySelectorAll("[data-simulation]").forEach(btn=>btn.onclick=()=>{
      const item=items.find(i=>i.id===btn.dataset.simulation);
      if(!item) return;
      if(importTools) importTools.hidden=true;
      overview.hidden=true;
      root.innerHTML='<header class="exam-session"><button type="button" class="btn btn-ghost" data-exam-back>Voltar às provas</button><h3 tabindex="-1">'+esc(item.title)+'</h3></header><div data-simulation-quiz></div>';
      root.querySelector("[data-exam-back]").onclick=()=>{
        exit();
        mount(root,bank,area);
        [...root.querySelectorAll("[data-simulation]")].find(button=>button.dataset.simulation===item.id)?.focus();
      };
      const quiz=root.querySelector("[data-simulation-quiz]");
      const session={area,quiz};
      active=session;
      root.querySelector(".exam-session h3").focus();
      const load=async()=>{
        quiz.innerHTML='<p class="muted" role="status">Carregando questões e figuras…</p>';
        try {
          const data=await AnestSimulations.loadExam(item);
          if(active!==session) return;
          const questions=AnestSimulations.open(data);
          AnestQuestions.restoreScores(questions);
          anestRenderHome();
          const showTimed=(ask=false)=>AnestQuestions.mountExamTimed(quiz,item.id,questions,showModes,{ask});
          function showModes() {
            AnestQuestions.mountModes(quiz,questions,(mode,minutes)=>{
              if(mode==="timed") {
                if(AnestQuestions.startExamTimed(item.id,questions,minutes)) showTimed();
                else showTimed(true);
              } else {
                quiz.innerHTML='<div class="study-session"><p class="muted">Modo treino</p><button type="button" class="btn btn-ghost" data-exam-modes>Voltar aos modos</button></div><div data-exam-training></div>';
                quiz.querySelector("[data-exam-modes]").onclick=showModes;
                AnestQuestions.mount(quiz.querySelector("[data-exam-training]"),{items:questions},{year:"all",exam:"all",topic:"all"},{fullExam:true});
              }
              quiz.querySelector("[data-question-stem]")?.focus();
            });
            quiz.querySelector("[data-start-training]")?.focus();
          }
          if(!showTimed(true)) showModes();
        } catch(_) {
          if(active!==session) return;
          quiz.innerHTML='<p class="muted" role="status">Não foi possível abrir o simulado.</p><button type="button" class="btn btn-ghost">Tentar novamente</button>';
          quiz.querySelector("button").onclick=load;
        }
      };
      load();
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
