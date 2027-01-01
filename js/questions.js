const AnestQuestions = (() => {
  const KEY = "medhub-anestesio-progress-v1";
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
  const topicKey = item => item.topic||"";
  function studyPoints(items) {
    const groups=new Map();
    for(const item of items) {
      const key=topicKey(item), match=/^ponto-(\d+)$/.exec(key);
      if(!groups.has(key)) {
        const label=match?`Ponto ${Number(match[1])}`:key?(item.theme||key):"Questões sem ponto definido";
        const title=match&&item.theme?`${label} · ${item.theme}`:label;
        groups.set(key,{key,label,title,point:match?Number(match[1]):Infinity,total:0,practice:0});
      }
      const group=groups.get(key);
      group.total++;
      if(isGradable(item)) group.practice++;
    }
    return [...groups.values()].sort((a,b)=>a.point-b.point||a.title.localeCompare(b.title,"pt-BR",{numeric:true}));
  }
  function mountStudy(root,bank,filters,state) {
    const available=(bank.items||[]).filter(item=>matches(item,filters));
    const points=studyPoints(available);
    if(!points.length) {
      root.innerHTML='<div class="empty-state"><h2>Ainda não há questões publicadas nesta sala</h2></div>';
      return;
    }
    const valid=new Set(points.map(point=>point.key));
    state.points=new Set([...state.points].filter(key=>valid.has(key)));
    if(state.active&&state.points.size) {
      const chosen=points.filter(point=>state.points.has(point.key));
      const label=chosen.length===1?chosen[0].title:`${chosen.length} pontos selecionados`;
      const header=document.createElement("div");
      header.className="study-session";
      header.innerHTML='<p class="muted">'+esc(label)+'</p><button type="button" class="btn btn-ghost" data-study-edit>Alterar pontos</button>';
      const quiz=document.createElement("div");
      root.replaceChildren(header,quiz);
      header.querySelector("[data-study-edit]").onclick=()=>{
        state.active=false;
        mountStudy(root,bank,filters,state);
        root.querySelector(".study-picker legend")?.focus();
      };
      mount(quiz,{items:available.filter(item=>state.points.has(topicKey(item)))},filters,{settings:state});
      return;
    }
    state.active=false;
    const form=document.createElement("form");
    form.className="material-card study-picker";
    form.innerHTML='<fieldset><legend tabindex="-1">Quais pontos você quer estudar?</legend><p class="muted">Escolha um ou mais pontos com questões publicadas.</p>'+
      (points.length>1?'<label class="study-all"><input type="checkbox" data-study-all> Selecionar todos os pontos</label>':'')+
      '<div class="study-options">'+points.map((point,i)=>{
        const review=point.total-point.practice;
        const detail=[point.practice?`${point.practice} ${point.practice===1?"questão":"questões"} para praticar`:null,
          review?`${review} para revisão`:null].filter(Boolean).join(" · ");
        return '<label class="study-option"><input type="checkbox" data-study-point value="'+i+'"><span><strong>'+
          esc(point.title)+'</strong><span class="muted">'+esc(detail)+'</span></span></label>';
      }).join("")+'</div></fieldset>'+
      '<div class="study-session"><p class="muted" role="status" data-study-count></p><button type="submit" class="btn btn-primary" disabled>Iniciar estudo</button></div>';
    root.replaceChildren(form);
    const options=[...form.querySelectorAll("[data-study-point]")];
    const all=form.querySelector("[data-study-all]"), start=form.querySelector("button");
    options.forEach((input,i)=>{input.checked=state.points.has(points[i].key);});
    function update() {
      const chosen=points.filter((_,i)=>options[i].checked);
      const total=chosen.reduce((sum,point)=>sum+point.total,0);
      state.points=new Set(chosen.map(point=>point.key));
      start.disabled=!chosen.length;
      form.querySelector("[data-study-count]").textContent=total?`${total} ${total===1?"questão selecionada":"questões selecionadas"}`:"Nenhum ponto selecionado";
      if(all) {
        all.checked=chosen.length===points.length;
        all.indeterminate=chosen.length>0&&chosen.length<points.length;
      }
    }
    options.forEach(input=>input.onchange=update);
    if(all) all.onchange=()=>{options.forEach(input=>{input.checked=all.checked;});update();};
    form.onsubmit=e=>{
      e.preventDefault();
      update();
      if(!state.points.size) return;
      state.active=true;
      state.year="all";
      state.review=false;
      mountStudy(root,bank,filters,state);
      root.querySelector("[data-question-stem]")?.focus();
    };
    update();
  }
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
  function mount(root, bank, filters, {fullExam=false,settings={}}={}) {
    const available = (bank.items || []).filter(item => matches(item, filters));
    const years = [...new Set(available.map(q=>q.examYear).filter(Boolean))].sort((a,b)=>b-a);
    const showYear = !fullExam && years.length>0 && (years.length>1 || available.some(q=>!q.examYear));
    let selectedYear=showYear&&years.map(String).includes(settings.year)?settings.year:"all";
    let review=!!settings.review;
    let items, index=0;
    const progress=loadProgress(), openedReview=new Set();
    const countAnswered=()=>items.filter(q=>isGradable(q)&&progress[q.id]!=null).length;
    const controls = document.createElement("div");
    controls.className="quiz-tools";
    controls.innerHTML=(showYear?'<label>Ano da prova <select data-year><option value="all">Todos</option>'+years.map(y=>'<option value="'+esc(y)+'">'+esc(y)+'</option>').join("")+'</select></label>':'')+
      '<div class="quiz-modes" role="group" aria-label="Modo de estudo" hidden><button type="button" class="chip" data-mode="practice">Praticar</button><button type="button" class="chip" data-mode="review">Revisar sem pontuar</button></div>'+
      (fullExam?'<p class="muted exam-score" data-exam-score aria-live="polite"></p>':'');
    const view=document.createElement("div");
    root.replaceChildren(controls,view);
    const yearSelect=controls.querySelector("[data-year]");
    const modes=controls.querySelector(".quiz-modes");
    const practice=modes.querySelector('[data-mode="practice"]'), revise=modes.querySelector('[data-mode="review"]');
    if(yearSelect) yearSelect.value=selectedYear;
    function filter() {
      if(fullExam) {
        items=available;
        index=0;
        draw();
        return;
      }
      const scoped=available.filter(q=>selectedYear==="all"||String(q.examYear)===selectedYear);
      const practiceItems=scoped.filter(isGradable), reviewItems=scoped.filter(q=>!isGradable(q));
      if(!reviewItems.length) review=false;
      else if(!practiceItems.length) review=true;
      settings.review=review;
      modes.hidden=!(practiceItems.length&&reviewItems.length);
      controls.hidden=!showYear&&modes.hidden;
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
        '<h3 data-question-stem tabindex="-1" style="white-space:pre-wrap">'+esc(item.stem)+'</h3>'+ (item.figures||[]).map(figure).join("")+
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
    if(yearSelect) yearSelect.onchange=e=>{selectedYear=settings.year=e.target.value;filter();};
    practice.onclick=()=>{if(review){review=false;filter();}};
    revise.onclick=()=>{if(!review){review=true;filter();}};
    filter();
    return {total:items.length,answered:countAnswered()};
  }
  return {mount,mountStudy,loadProgress,isGradable};
})();
