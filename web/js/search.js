  // ---- 全库搜索 ----
  // Always searches all of DATA, independent of 状态池 / 去掉已划掉. Read-only towards the reading
  // view: it never touches state.list, the masks or state.revealed. Marking from a result is the
  // same act as marking on the page (no reflow). Only 「定位」 moves the reading position.
  // Query: digits = 序号; contains CJK = 释义 + 短语中文; otherwise = 单词 + 短语英文.
  // Order: exact word > word prefix > word contains > phrase / 释义, then by rank.
  var searchEl=document.getElementById("search"), searchQ=document.getElementById("search-q"),
      searchList=document.getElementById("search-list"), searchCount=document.getElementById("search-count");
  var SEARCH_MAX=50;                               // full entries are tall; 50 is plenty to scroll
  function searchWords(q){
    q=q.trim().toLowerCase();
    if(!q) return [];
    if(/^\d+$/.test(q)) return byRank[+q] ? [byRank[+q]] : [];
    var cjk=/[㐀-鿿]/.test(q), hits=[];
    DATA.forEach(function(e){
      var w=e.word.toLowerCase(), phr=e.phr||[], s=-1;
      if(cjk){
        if((e.def||"").indexOf(q)>=0) s=3;
        else if(phr.some(function(p){ return (p.zh||"").indexOf(q)>=0; })) s=4;
      } else if(w===q || (e.display||"").toLowerCase()===q) s=0;
      else if(w.indexOf(q)===0) s=1;
      else if(w.indexOf(q)>=0) s=2;
      else if(phr.some(function(p){ return (p.p||"").toLowerCase().indexOf(q)>=0; })) s=3;
      if(s>=0) hits.push({e:e, s:s});
    });
    hits.sort(function(a,b){ return a.s-b.s || a.e.rank-b.e.rank; });
    return hits.map(function(h){ return h.e; });
  }
  function renderSearch(){
    var q=searchQ.value, hits=searchWords(q);
    if(!q.trim()){
      searchCount.textContent="共 "+DATA.length+" 词";
      searchList.innerHTML='<div class="hintbox">在全部 '+DATA.length+' 个词里查，不受状态池 / 去掉已划掉影响。<br>'
        +'· 英文：单词或短语，如 <b>tak</b>、<b>rather than</b><br>'
        +'· 中文：释义里的字词，如 <b>宁愿</b><br>'
        +'· 数字：序号，如 <b>401</b><br>'
        +'结果里点单词发音、点序号划线、点例句朗读；点<b>「定位 ›」</b>跳到背诵页里它所在的那一页</div>';
      return;
    }
    searchCount.textContent=hits.length ? ("匹配 "+hits.length+" 词"+(hits.length>SEARCH_MAX?" · 显示前 "+SEARCH_MAX:"")) : "没有匹配";
    searchList.innerHTML=hits.length
      ? hits.slice(0,SEARCH_MAX).map(function(e){ return entryHTML(e,true); }).join("")
      : '<div class="hintbox">没有找到「'+esc(q.trim())+'」。试试更短的拼写，或换成中文释义。</div>';
    searchList.scrollTop=0;
  }
  function showSearch(){
    applyLayout();                                 // --fs: results use the reading font size
    renderSearch(); searchEl.style.display="flex";
    searchQ.focus(); searchQ.select();
  }
  function openSearch(){
    nav.close("wheel"); showSearch();
    nav.open("search", function(unwinding){
      searchEl.style.display="none"; searchQ.blur();
      if(!unwinding && menuEl.style.display!=="none") renderMenu(); // marks made in the results -> 已掌握 count
    });
  }
  function jumpTo(rank){
    state.anchor=rank; save();
    if(nav.has("read") && !browseAll){ nav.closeAbove("read"); scrollToPage(pageOfRank(rank), false); updateLabel(); }
    else { nav.closeAll(); enterReading(); }       // 定位永远去背诵词表（复习页里搜的也是）；paginate() -> restoreAnchor() lands on it
    requestAnimationFrame(function(){ requestAnimationFrame(function(){
      var el=pagesEl.querySelector('.entry[data-rank="'+rank+'"]'); if(!el) return;
      el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash");
      setTimeout(function(){ el.classList.remove("flash"); }, 1900);
    }); });
  }
  searchQ.addEventListener("input", renderSearch);
  searchQ.addEventListener("keydown", function(e){ if(e.key==="Enter") searchQ.blur(); });   // 收起键盘看结果
  searchList.addEventListener("click", entryClick);
  document.getElementById("btn-search").addEventListener("click", openSearch);
  document.getElementById("btn-menusearch").addEventListener("click", openSearch);
  document.getElementById("search-close").addEventListener("click", function(){ nav.close("search"); });

  // ---- 全部词表：从搜索页右上角进入，按页浏览全库（不遮罩、不计时，可划线/取消划线）----
  // 不碰 state.list / revealed；位置记在 state.browseAnchor。全部词表是盖在搜索页上的一层（搜索页被它挡住、仍在栈里）：
  // 返回 → 回到搜索页（搜索页再返回 → 原来的菜单或背诵页）。
  var browseFromMenu=false;
  function updateTitle(){
    document.getElementById("top-title").textContent=browseAll ? "全部词表" : reviewing ? "复习" : "四级高频 1250"; }
  function setBrowse(on, repaint){
    browseAll=on; updateTitle();
    document.getElementById("btn-browseback").style.display=on ? "" : "none";
    if(repaint) paginate();
  }
  document.getElementById("btn-browse").addEventListener("click", function(){
    if(browseAll){ nav.close("search"); return; }  // 在全部词表里打开的搜索：直接回到全部词表
    browseFromMenu=menuEl.style.display!=="none";
    searchEl.style.display="none"; searchQ.blur();
    menuEl.style.display="none"; setBrowse(true, true);
    nav.open("browse", function(unwinding){
      setBrowse(false, !unwinding);
      if(browseFromMenu){ renderMenu(); menuEl.style.display="flex"; }
      if(!unwinding) showSearch();                 // 露出下面的搜索页
    });
  });
  document.getElementById("btn-browseback").addEventListener("click", function(){ nav.close("browse"); });
  document.addEventListener("keydown", function(e){
    if(e.key==="Escape" && searchEl.style.display!=="none") nav.close("search"); });
