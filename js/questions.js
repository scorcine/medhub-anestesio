const AnestQuestions = (() => {
  const KEY = "medhub-anestesio-progress-v1";
  let selectedYear = "all", selectedPoint = "all", review = false;
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  function loadProgress() {
    try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (_) { return {}; }
  }
  function saveProgress(progress) { localStorage.setItem(KEY, JSON.stringify(progress)); }
  function matches(item, filters) {
    return (filters.year === "all" || item.year === filters.year) &&
      (filters.exam === "all" || item.exam === filters.exam || item.exam === "ambos") &&
      (filters.topic === "all" || item.topic === filters.topic);
  }
  const figure = (image) => image && /^blob:/.test(image.url || "") ?
    '<img loading="lazy" style="max-width:100%;max-height:420px;object-fit:contain;margin:8px 0" src="'+esc(image.url)+'" alt="'+esc(image.description || "Figura da questão")+'">' : "";
  function mount(root, bank, filters) {
    const available = (bank.items || []).filter(item => matches(item, filters));
    const years = [...new Set(available.map(q=>q.examYear).filter(Boolean))].sort((a,b)=>b-a);
    const topics = [...new Map(available.filter(q=>q.topic).map(q=>[q.topic,q.theme||q.topic])).entries()].sort((a,b)=>a[0].localeCompare(b[0]));
    if (selectedYear !== "all" && !years.map(String).includes(selectedYear)) selectedYear="all";
    if (selectedPoint !== "all" && !topics.some(([id])=>id===selectedPoint)) selectedPoint="all";
    let items, index=0;
    const progress=loadProgress();
    const controls = document.createElement("div");
    controls.className="material-card";
    controls.innerHTML='<label> Ano da prova <select data-year><option value="all">Todos</option>'+years.map(y=>'<option value="'+esc(y)+'">'+esc(y)+'</option>').join("")+'</select></label> <label> Ponto <select data-point><option value="all">Todos</option>'+topics.map(([id,title])=>'<option value="'+esc(id)+'">'+esc(id.replace("ponto-","Ponto "))+' · '+esc(title)+'</option>').join("")+'</select></label> <label><input type="checkbox" data-review> Mostrar questões sinalizadas para revisão</label><p class="muted" data-count></p>';
    const view=document.createElement("div");
    root.replaceChildren(controls,view);
    controls.querySelector("[data-year]").value=selectedYear;
    controls.querySelector("[data-point]").value=selectedPoint;
    controls.querySelector("[data-review]").checked=review;
    function filter() {
      items=available.filter(q=>(selectedYear==="all"||String(q.examYear)===selectedYear) && (selectedPoint==="all"||q.topic===selectedPoint) && (review||q.enabled!==false));
      index=0; draw();
    }
    function draw() {
      controls.querySelector("[data-count]").textContent=items.length+" questões disponíveis · "+items.filter(q=>progress[q.id]!=null).length+" respondidas"+(!review?" · sinalizadas excluídas":"");
      if (!items.length) {
        view.innerHTML='<div class="empty-state"><h3>Nenhuma questão neste filtro</h3><p class="muted">Importe um banco de questões ou altere os filtros.</p></div>';
        return;
      }
      const item=items[index], answered=progress[item.id], flagged=item.enabled===false, revealed=answered!=null || flagged;
      view.innerHTML='<article class="question-card"><p class="badge">'+esc(item.year?.toUpperCase())+' · '+esc(item.label||item.examYear||"Geral")+' · '+(index+1)+'/'+items.length+'</p><p class="muted">'+esc(item.theme||"")+'</p>'+(flagged?'<p><strong>Revisão necessária — não contabilizada no desempenho.</strong></p>':'')+'<h3 style="white-space:pre-wrap">'+esc(item.stem)+'</h3>'+ (item.figures||[]).map(figure).join("")+'<div class="choice-list">'+(item.choices||[]).map((choice,i)=>{
        const correct=revealed&&i===item.answer,wrong=answered===i&&i!==item.answer;
        return '<button class="choice'+(correct?' is-correct':wrong?' is-wrong':'')+'" data-choice="'+i+'" '+(revealed?'disabled':'')+'><strong>'+String.fromCharCode(65+i)+'. </strong>'+esc(choice)+figure(item.choiceFigures?.[i])+'</button>';
      }).join("")+'</div>'+(revealed?'<div class="material-card"><h3>Gabarito informado: '+String.fromCharCode(65+item.answer)+'</h3><p style="white-space:pre-wrap">'+esc(item.comment||"Sem comentário.")+'</p>'+ (item.choiceComments||[]).map((c,i)=>'<p><strong>'+String.fromCharCode(65+i)+'. </strong>'+esc(c)+'</p>').join("")+'<p class="muted">'+esc(item.source||"")+' · Comentários educacionais, pendentes de revisão médica.</p></div>':'')+'<div class="section-cta"><button class="btn btn-ghost" data-prev '+(index===0?'disabled':'')+'>Anterior</button><button class="btn btn-primary" data-next '+(index===items.length-1?'disabled':'')+'>Próxima</button></div></article>';
      view.querySelectorAll("[data-choice]").forEach(btn=>btn.addEventListener("click",()=>{
        if (flagged || progress[item.id]!=null) return;
        progress[item.id]=Number(btn.dataset.choice); saveProgress(progress);
        if(typeof anestRenderHome==="function") anestRenderHome();
        draw();
      }));
      view.querySelector("[data-prev]").onclick=()=>{if(index>0){index--;draw();}};
      view.querySelector("[data-next]").onclick=()=>{if(index<items.length-1){index++;draw();}};
    }
    controls.querySelector("[data-year]").onchange=e=>{selectedYear=e.target.value;filter();};
    controls.querySelector("[data-point]").onchange=e=>{selectedPoint=e.target.value;filter();};
    controls.querySelector("[data-review]").onchange=e=>{review=e.target.checked;filter();};
    filter();
    return {total:items.length,answered:items.filter(q=>progress[q.id]!=null).length};
  }
  return {mount,loadProgress};
})();
