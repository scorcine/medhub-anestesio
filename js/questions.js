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
  const letter = i => String.fromCharCode(65+i);
  const hasKey = item => Number.isInteger(item.answer) && item.answer>=0 && item.answer<(item.choices||[]).length;
  const isGradable = item => item.enabled!==false && hasKey(item);
  function feedback(item) {
    const links=(item.references||[]).flatMap(ref=>{
      if(typeof ref?.url!=="string"||!/^https:\/\//i.test(ref.url)||typeof ref.title!=="string") return [];
      try {
        const url=new URL(ref.url);
        return ['<li><a href="'+esc(url.href)+'" target="_blank" rel="noopener noreferrer">'+esc(ref.title)+'</a></li>'];
      } catch (_) { return []; }
    }).join("");
    const heading=hasKey(item)?"Gabarito comentado · "+letter(item.answer):"Sem resposta única";
    return '<div class="material-card" data-feedback tabindex="-1"><h3>'+heading+'</h3>'+
      (item.hint?'<p><strong>Como pensar:</strong> '+esc(item.hint)+'</p>':'')+
      '<p style="white-space:pre-wrap">'+esc(item.comment||"Sem comentário.")+'</p>'+
      (item.choiceComments||[]).map((c,i)=>c?'<p><strong>'+letter(i)+'. </strong>'+esc(c)+'</p>':'').join("")+
      (links?'<p><strong>Referências</strong></p><ul>'+links+'</ul>':'')+
      '<p class="muted">'+(item.source?esc(item.source)+' · ':'')+
      (item.hint?'Revisão educacional; não é gabarito oficial.':'Comentários educacionais, pendentes de revisão médica.')+'</p></div>';
  }
  function mount(root, bank, filters) {
    const available = (bank.items || []).filter(item => matches(item, filters));
    const years = [...new Set(available.map(q=>q.examYear).filter(Boolean))].sort((a,b)=>b-a);
    const topics = [...new Map(available.filter(q=>q.topic).map(q=>[q.topic,q.theme||q.topic])).entries()].sort((a,b)=>a[0].localeCompare(b[0]));
    if (selectedYear !== "all" && !years.map(String).includes(selectedYear)) selectedYear="all";
    if (selectedPoint !== "all" && !topics.some(([id])=>id===selectedPoint)) selectedPoint="all";
    let items, index=0;
    const progress=loadProgress(), openedReview=new Set();
    const countAnswered=()=>items.filter(q=>isGradable(q)&&progress[q.id]!=null).length;
    const controls = document.createElement("div");
    controls.className="material-card";
    controls.innerHTML='<label> Ano da prova <select data-year><option value="all">Todos</option>'+years.map(y=>'<option value="'+esc(y)+'">'+esc(y)+'</option>').join("")+'</select></label> <label> Ponto <select data-point><option value="all">Todos</option>'+topics.map(([id,title])=>'<option value="'+esc(id)+'">'+esc(id.replace("ponto-","Ponto "))+' · '+esc(title)+'</option>').join("")+'</select></label> <label><input type="checkbox" data-review> Mostrar questões sinalizadas para revisão</label><p class="muted" data-count></p>';
    const view=document.createElement("div");
    root.replaceChildren(controls,view);
    controls.querySelector("[data-year]").value=selectedYear;
    controls.querySelector("[data-point]").value=selectedPoint;
    controls.querySelector("[data-review]").checked=review;
    function filter() {
      items=available.filter(q=>(selectedYear==="all"||String(q.examYear)===selectedYear) && (selectedPoint==="all"||q.topic===selectedPoint) && (review||isGradable(q)));
      index=0; draw();
    }
    function draw() {
      controls.querySelector("[data-count]").textContent=items.length+" questões disponíveis · "+countAnswered()+" respondidas"+(!review?" · sinalizadas excluídas":"");
      if (!items.length) {
        view.innerHTML='<div class="empty-state"><h3>Nenhuma questão neste filtro</h3><p class="muted">Importe um banco de questões ou altere os filtros.</p></div>';
        return;
      }
      const item=items[index], flagged=!isGradable(item), answered=flagged?null:progress[item.id];
      const revealed=answered!=null || (flagged&&openedReview.has(item.id));
      view.innerHTML='<article class="question-card"><p class="badge">'+esc(item.year?.toUpperCase())+' · '+esc(item.label||item.examYear||"Geral")+' · '+(index+1)+'/'+items.length+'</p><p class="muted">'+esc(item.theme||"")+'</p>'+
        (flagged?'<p><strong>Questão sinalizada para revisão · sem pontuação.</strong></p>':'')+
        '<h3 style="white-space:pre-wrap">'+esc(item.stem)+'</h3>'+ (item.figures||[]).map(figure).join("")+
        '<div class="choice-list">'+(item.choices||[]).map((choice,i)=>{
          const correct=revealed&&i===item.answer,wrong=answered===i&&i!==item.answer;
          return '<button class="choice'+(correct?' is-correct':wrong?' is-wrong':'')+'" data-choice="'+i+'" '+(revealed||flagged?'disabled':'')+'><strong>'+letter(i)+'. </strong>'+esc(choice)+figure(item.choiceFigures?.[i])+'</button>';
        }).join("")+'</div>'+
        (revealed?feedback(item):flagged?'<div class="section-cta"><button class="btn btn-ghost" data-explain>Ver comentário</button></div>':'')+
        '<div class="section-cta"><button class="btn btn-ghost" data-prev '+(index===0?'disabled':'')+'>Anterior</button><button class="btn btn-primary" data-next '+(index===items.length-1?'disabled':'')+'>Próxima</button></div></article>';
      view.querySelectorAll("[data-choice]").forEach(btn=>btn.addEventListener("click",()=>{
        if (flagged || progress[item.id]!=null) return;
        progress[item.id]=Number(btn.dataset.choice); saveProgress(progress);
        if(typeof anestRenderHome==="function") anestRenderHome();
        draw();
        view.querySelector("[data-feedback]").focus({preventScroll:true});
      }));
      const explain=view.querySelector("[data-explain]");
      if(explain) explain.onclick=()=>{
        openedReview.add(item.id);
        draw();
        view.querySelector("[data-feedback]").focus({preventScroll:true});
      };
      view.querySelector("[data-prev]").onclick=()=>{if(index>0){index--;draw();}};
      view.querySelector("[data-next]").onclick=()=>{if(index<items.length-1){index++;draw();}};
    }
    controls.querySelector("[data-year]").onchange=e=>{selectedYear=e.target.value;filter();};
    controls.querySelector("[data-point]").onchange=e=>{selectedPoint=e.target.value;filter();};
    controls.querySelector("[data-review]").onchange=e=>{review=e.target.checked;filter();};
    filter();
    return {total:items.length,answered:countAnswered()};
  }
  function selectPoint(point) {
    selectedPoint=point;
    if(point!=="all") selectedYear="all";
  }
  return {mount,loadProgress,isGradable,selectPoint};
})();
