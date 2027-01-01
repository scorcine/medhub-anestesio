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
    const heading=hasKey(item)?(isGradable(item)?"Gabarito comentado · ":"Gabarito informado, em revisão · ")+letter(item.answer):"Sem resposta única";
    return '<div class="material-card" data-feedback tabindex="-1"><h3>'+heading+'</h3>'+
      (item.hint?'<p><strong>Como pensar:</strong> '+esc(item.hint)+'</p>':'')+
      '<p style="white-space:pre-wrap">'+esc(item.comment||"Sem comentário.")+'</p>'+
      (item.choiceComments||[]).map((c,i)=>c?'<p><strong>'+letter(i)+'. </strong>'+esc(c)+'</p>':'').join("")+
      (links?'<p><strong>Referências</strong></p><ul>'+links+'</ul>':'')+
      '<p class="muted">'+(item.source?esc(item.source)+' · ':'')+
      (item.hint?'Revisão educacional; não é gabarito oficial.':'Comentários educacionais, pendentes de revisão médica.')+'</p></div>';
  }
  function mount(root, bank, filters, {fullExam=false}={}) {
    const available = (bank.items || []).filter(item => matches(item, filters));
    const years = [...new Set(available.map(q=>q.examYear).filter(Boolean))].sort((a,b)=>b-a);
    const topics = [...new Map(available.filter(q=>q.topic).map(q=>[q.topic,q.theme||q.topic])).entries()].sort((a,b)=>a[0].localeCompare(b[0]));
    const showYear = !fullExam && years.length>0 && (years.length>1 || available.some(q=>!q.examYear));
    const showPoint = !fullExam && topics.length>0 && (topics.length>1 || available.some(q=>!q.topic));
    if (!fullExam && selectedYear !== "all" && !years.map(String).includes(selectedYear)) selectedYear="all";
    if (!fullExam && selectedPoint !== "all" && !topics.some(([id])=>id===selectedPoint)) selectedPoint="all";
    let items, index=0;
    const progress=loadProgress(), openedReview=new Set();
    const countAnswered=()=>items.filter(q=>isGradable(q)&&progress[q.id]!=null).length;
    const controls = document.createElement("div");
    controls.className="quiz-tools";
    controls.innerHTML=(showYear?'<label>Ano da prova <select data-year><option value="all">Todos</option>'+years.map(y=>'<option value="'+esc(y)+'">'+esc(y)+'</option>').join("")+'</select></label>':'')+
      (showPoint?'<label>Ponto <select data-point><option value="all">Todos</option>'+topics.map(([id,title])=>'<option value="'+esc(id)+'">'+esc(id.replace("ponto-","Ponto "))+' · '+esc(title)+'</option>').join("")+'</select></label>':'')+
      '<div class="quiz-modes" role="group" aria-label="Modo de estudo" hidden><button type="button" class="chip" data-mode="practice">Praticar</button><button type="button" class="chip" data-mode="review">Revisar sem pontuar</button></div>'+
      (fullExam?'<p class="muted exam-score" data-exam-score aria-live="polite"></p>':'');
    const view=document.createElement("div");
    root.replaceChildren(controls,view);
    const yearSelect=controls.querySelector("[data-year]"), pointSelect=controls.querySelector("[data-point]");
    const modes=controls.querySelector(".quiz-modes");
    const practice=modes.querySelector('[data-mode="practice"]'), revise=modes.querySelector('[data-mode="review"]');
    if(yearSelect) yearSelect.value=selectedYear;
    if(pointSelect) pointSelect.value=selectedPoint;
    function filter() {
      if(fullExam) {
        items=available;
        index=0;
        draw();
        return;
      }
      const scoped=available.filter(q=>(selectedYear==="all"||String(q.examYear)===selectedYear) && (selectedPoint==="all"||q.topic===selectedPoint));
      const practiceItems=scoped.filter(isGradable), reviewItems=scoped.filter(q=>!isGradable(q));
      if(!reviewItems.length) review=false;
      else if(!practiceItems.length) review=true;
      modes.hidden=!(practiceItems.length&&reviewItems.length);
      controls.hidden=!showYear&&!showPoint&&modes.hidden;
      practice.textContent=`Praticar (${practiceItems.length})`;
      revise.textContent=`Revisar sem pontuar (${reviewItems.length})`;
      practice.setAttribute("aria-pressed",String(!review));
      revise.setAttribute("aria-pressed",String(review));
      items=review?reviewItems:practiceItems;
      index=0; draw();
    }
    function draw() {
      if(fullExam) {
        const graded=items.filter(isGradable);
        const answered=graded.filter(q=>progress[q.id]!=null);
        const correct=answered.filter(q=>progress[q.id]===q.answer).length;
        controls.querySelector("[data-exam-score]").textContent=`${answered.length}/${graded.length} respondidas · ${correct} ${correct===1?"acerto":"acertos"}`;
      }
      if (!items.length) {
        view.innerHTML=available.length?'<div class="empty-state"><h3>Nenhuma questão neste filtro</h3><p class="muted">Selecione outro ponto ou ano para estudar.</p></div>':
          '<div class="empty-state"><h3>Ainda não há questões publicadas nesta sala</h3></div>';
        return;
      }
      const item=items[index], flagged=!isGradable(item), answered=flagged?null:progress[item.id];
      const revealed=answered!=null || (flagged&&openedReview.has(item.id));
      const badge=fullExam?`Questão ${item.number} · ${index+1}/${items.length}`:
        `${item.year?.toUpperCase()||""} · ${item.label||item.examYear||"Geral"} · ${index+1}/${items.length}`;
      view.innerHTML='<article class="question-card"><p class="badge">'+esc(badge)+'</p><p class="muted">'+esc(item.theme||"")+'</p>'+
        (flagged?'<p><strong>Questão sinalizada para revisão · sem pontuação.</strong></p>'+(item.reviewNote?'<p class="muted">'+esc(item.reviewNote)+'</p>':''):'')+
        '<h3 style="white-space:pre-wrap">'+esc(item.stem)+'</h3>'+ (item.figures||[]).map(figure).join("")+
        '<div class="choice-list">'+(item.choices||[]).map((choice,i)=>{
          const correct=!flagged&&revealed&&i===item.answer,wrong=answered===i&&i!==item.answer;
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
    if(yearSelect) yearSelect.onchange=e=>{selectedYear=e.target.value;filter();};
    if(pointSelect) pointSelect.onchange=e=>{selectedPoint=e.target.value;filter();};
    practice.onclick=()=>{if(review){review=false;filter();}};
    revise.onclick=()=>{if(!review){review=true;filter();}};
    filter();
    return {total:items.length,answered:countAnswered()};
  }
  function selectPoint(point) {
    selectedPoint=point;
    review=false;
    if(point!=="all") selectedYear="all";
  }
  return {mount,loadProgress,isGradable,selectPoint};
})();
