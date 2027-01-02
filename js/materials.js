const AnestMaterials = (() => {
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  function matches(item, filters) {
    return (filters.year === "all" || item.year === filters.year || (item.year === "all" && item.exam === "ambos")) &&
      (filters.exam === "all" || item.exam === filters.exam || item.exam === "ambos") &&
      (filters.topic === "all" || item.topic === filters.topic);
  }
  function folderCard(topic,count) {
    return '<button type="button" class="material-card material-folder" data-topic="'+esc(topic.id)+'"><p class="badge">'+esc(topic.track)+' · '+esc(topic.point?"Ponto "+topic.point:"")+'</p><h3>'+esc(topic.title)+'</h3><p class="muted">'+count+' arquivo(s)</p></button>';
  }
  function fileCard(item) {
    return '<article class="material-card"><p class="badge">'+esc((item.exam==="tea"||item.exam==="tsa"?item.exam:item.year||"Geral").toUpperCase())+' · '+esc(item.kind||"Estudo")+'</p><h3>'+esc(item.title)+'</h3><p class="muted">'+esc(item.summary||"")+'</p>'+((item.remote||item.blob||item.handle)?'<button type="button" class="btn btn-primary" data-file="'+esc(item.id)+'">'+(item.kind==="PDF"?"Abrir PDF":"Baixar arquivo")+'</button>':'')+'</article>';
  }
  function mount(root, bank, filters, topics, openFolder, {inline=false}={}) {
    const folders=(topics||[]).filter(t=>filters.topic==="all"||t.id===filters.topic);
    const items=(bank.items||[]).filter(i=>matches(i,filters));
    const selected=folders.find(t=>t.id===filters.topic);
    root.innerHTML=inline?(items.length?items.map(fileCard).join(""):'<p class="muted">Ainda não há material de estudo publicado para este ponto.</p>'):
      selected ? '<div class="folder-head"><button type="button" class="btn btn-ghost" data-back-folders>Todas as pastinhas</button><h3>'+esc(selected.title)+'</h3></div>'+ (items.length?items.map(fileCard).join(""):'<div class="empty-state"><h3>Pastinha vazia</h3></div>') :
      '<div class="folder-grid">'+folders.map(t=>folderCard(t,items.filter(i=>i.topic===t.id).length)).join("")+'</div>'+(items.length?'<h3>Arquivos da seleção</h3>'+items.map(fileCard).join(""):'<div class="empty-state"><h3>Nenhum material disponível nesta área</h3></div>');
    root.querySelector("[data-back-folders]")?.addEventListener("click",()=>openFolder("all"));
    root.querySelectorAll("[data-topic]").forEach(btn=>btn.onclick=()=>openFolder(btn.dataset.topic));
    root.querySelectorAll("[data-file]").forEach(btn=>btn.onclick=async()=>{
      const item=items.find(i=>i.id===btn.dataset.file); if(!item) return;
      const original=btn.textContent;
      const popup=item.kind==="PDF"?window.open("about:blank","_blank"):null;
      if(popup) popup.opener=null;
      btn.disabled=true;btn.textContent="Abrindo…";
      try{
        const blob=await AnestPrivate.openDocument(item);
        const url=URL.createObjectURL(blob);
        if(popup)popup.location.href=url;
        else{const a=document.createElement("a");a.href=url;a.download=item.title;a.click();}
        setTimeout(()=>URL.revokeObjectURL(url),60000);
      }catch(e){if(popup)popup.close();alert("Não foi possível abrir: "+(e.message||e.name||"arquivo indisponível"));}
      finally{btn.disabled=false;btn.textContent=original;}
    });
    return {total:items.length};
  }
  return {mount};
})();
