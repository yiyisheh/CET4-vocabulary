  // ---- interactions ----
  // shared by the reading pages and the search results (same entry markup)
  function entryClick(ev){
    var entry=ev.target.closest(".entry"); if(!entry) return;
    // 拖选文字松手时也可能触发 click，保留选区，避免朗读或切换音节。
    var selection=window.getSelection();
    if(selection && !selection.isCollapsed && selection.containsNode(entry,true)) return;
    var rank=+entry.dataset.rank, word=entry.dataset.word;
    var a=ev.target.closest("[data-act]"), act=a?a.dataset.act:"speak";
    if(act==="none") return;
    if(act==="jump"){ tEntry("定位 % → 背诵页", word, entry); jumpTo(rank); return; }   // search result -> its page in the reading list
    if(act==="ex"){ tEntry("朗读例句：%", word, entry); speakEx(rank); return; }       // tap the example line -> read it
    if(act==="reveal"){                              // self-test: unlock the card -> reveal ALL masked parts together
      var hid=entry.querySelectorAll(".mask");
      if(hid.length){ [].forEach.call(hid,function(x){ x.classList.remove("mask"); x.removeAttribute("data-act"); });
        state.revealed[word]=1; save(); tEntry("解锁 % 的释义", word, entry); return; }   // remember the unlock so no re-render/relaunch re-covers it
      tEntry("点 % → 发音", word, entry); speak(word); return;                           // already revealed -> pronounce
    }
    if(act==="speak" && inMarkStrip(entry, ev)) act="mark";
    if(act==="mark" && revEntry(entry)){               // 复习页：只记本轮复习，不动全库划线
      var on=!revMarked(word), now=Date.now();
      if(on){ state.revMarks[word]=now; state.revLog[word+"|"+dayKey()]={v:1,t:now}; }
      else { state.revLog[word+"|"+dayKey(new Date(state.revMarks[word]))]={v:0,t:now}; delete state.revMarks[word];
        if(isMaster(word)) state.masters[word]={v:0,t:now}; }          // 连熟练一起取消
      entry.classList.toggle("marked", on); entry.classList.remove("master");
      tEntry((on?"复习记住 %":"复习取消划线 %"), word, entry);
      save(); scheduleSync(); return;
    }
    if(act==="mark"){
      var nv = marked(word) ? 0 : 1;
      state.marks[word] = {v:nv, t:Date.now()};
      tEntry((nv?"划掉 %":"取消划线 %"), word, entry);
      // the word may be on screen twice (search result + its reading-page copy): keep both in step
      document.querySelectorAll('.entry[data-rank="'+rank+'"]').forEach(function(el){
        if(!revEntry(el)) el.classList.toggle("marked", nv===1); });   // 复习页那份显示的是本轮复习划线
      save();
      syncPushMark();
      // 划词绝不重排页面（不会在手指底下抖）。状态池触到低水位也**不当场刷新**——
      // 范围推进推迟到下次 buildList()（主菜单点「重置」）；
      // 主菜单的进度区会提示「待推进」（renderMenu）。
      return;
    }
    if(act==="syl"){
      var showing=a.dataset.showing==="syl";
      a.textContent=showing?a.dataset.orig:a.dataset.syl;
      a.dataset.showing=showing?"orig":"syl";
      tEntry("点单词 % → 发音，"+(showing?"切回原词":"显示音节 "+a.dataset.syl), word, entry);
      speak(word); return;
    }
    tEntry("点词条 % → 发音", word, entry);
    speak(word);
  }
  pagesEl.addEventListener("click", entryClick);
  // clicking the blank strip in front of / around the number also marks
  function inMarkStrip(entry, ev){
    var hwEl=entry.querySelector(".hw"), r=hwEl && hwEl.getBoundingClientRect();
    return !!r && ev.clientY<=r.bottom && ev.clientX<r.left;
  }
  // 复习页：长按划线区（序号或它前面的空白）state.longPressMs（0.3–0.75 秒，复习页可调）= 人工标成「熟练」——深一点的横线，
  // 当场记进 masters，从此永远在熟练库。已划的词也可以长按改成熟练；点一下照旧是取消划线（连熟练一起取消）。
  // 长按触发后松手的那次 click 要吞掉，否则会马上又取消。
  var lpTO=null, lpX=0, lpY=0, lpFired=false;
  pagesEl.addEventListener("pointerdown", function(ev){
    lpFired=false; clearTimeout(lpTO); lpTO=null;
    var entry=ev.target.closest(".entry"); if(!entry || !revEntry(entry)) return;
    var a=ev.target.closest("[data-act]");
    if(!(a ? a.dataset.act==="mark" : inMarkStrip(entry, ev))) return;
    lpX=ev.clientX; lpY=ev.clientY;
    lpTO=setTimeout(function(){ lpTO=null; lpFired=true;
      var word=entry.dataset.word, now=Date.now();
      if(!revMarked(word)){ state.revMarks[word]=now; state.revLog[word+"|"+dayKey()]={v:1,t:now}; }
      state.masters[word]={v:1,t:now};
      entry.classList.add("marked","master");
      if(navigator.vibrate) navigator.vibrate(15);
      tEntry("复习长按标为熟练 %", word, entry);
      save(); scheduleSync();
    }, state.longPressMs);
  });
  pagesEl.addEventListener("pointermove", function(ev){
    if(lpTO && (ev.clientX-lpX)*(ev.clientX-lpX)+(ev.clientY-lpY)*(ev.clientY-lpY)>100){ clearTimeout(lpTO); lpTO=null; } });
  ["pointerup","pointercancel","scroll"].forEach(function(t){
    pagesEl.addEventListener(t, function(){ clearTimeout(lpTO); lpTO=null; }, {passive:true}); });
  pagesEl.addEventListener("click", function(ev){
    if(lpFired){ lpFired=false; ev.stopPropagation(); ev.preventDefault(); } }, true);
  pagesEl.addEventListener("contextmenu", function(ev){
    if(lpTO || lpFired) ev.preventDefault(); });

  // ---- 跳页滑块：0..1000 连续刻度，拖动时页面实时跟手；松手按「趋势」定去留 ----
  // 趋势规则：越过原点朝某个方向拖 → 翻过去，至少 1 页、多拖多翻（0.5~1.5 → 1 页，
  // 1.5~2.5 → 2 页，以此类推）；但从最远点「回拉」超过 10% 页宽 → 视为反悔，弹回原点页。
  // 松手后滑块立即落到目标页的刻度上；吸附动画结束后才恢复 scroll-snap（避免先弹回再翻页）。
  var wheelH=document.getElementById("wheelH"), wheelV=document.getElementById("wheelV"),
      rangeH=document.getElementById("rangeH"), rangeV=document.getElementById("rangeV"),
      dragging=false, dragOrigin=0, dragSide=0, dragPeak=0;
  rangeH.min=rangeV.min=0; rangeH.max=rangeV.max=1000;
  var PULLBACK=0.1;                            // 回拉阈值：10% 页宽
  function dragBegin(){ dragging=true; dragOrigin=currentPage(); dragSide=0; dragPeak=0; }
  function dragTrack(r){                       // 跟踪当前侧的最远点（跨过原点则换侧重计）
    var d=(+r.value/1000)*(pages.length-1)-dragOrigin;
    var s=d>0?1:d<0?-1:0;
    if(s!==dragSide){ dragSide=s; dragPeak=0; }
    if(Math.abs(d)>dragPeak) dragPeak=Math.abs(d);
    return d;
  }
  function dragRelease(r){
    var pos=(+r.value/1000)*(pages.length-1);
    var d=pos-dragOrigin, dir=d>0?1:d<0?-1:0, t=dragOrigin;
    // 回拉量 = 最远点 − 松手位置；不超过 10% 页宽就仍按趋势翻页
    if(dir!==0 && dragPeak-Math.abs(d)<=PULLBACK)
      t=dragOrigin + dir*Math.max(1, Math.round(Math.abs(d)));
    t=Math.max(0, Math.min(pages.length-1, t));
    if(pages.length>1) r.value=Math.round(t/(pages.length-1)*1000);   // 滑块跟着落到目标页的点
    scrollToPage(t, true);
    settleSnap();
  }
  function settleSnap(){                       // 平滑动画结束后恢复吸附并同步滑块刻度
    var done=false;
    function fin(){ if(done) return; done=true; pagesEl.style.scrollSnapType=""; dragging=false; updateLabel(); }
    pagesEl.addEventListener("scrollend", fin, {once:true});
    setTimeout(fin, 500);
  }
  rangeH.addEventListener("pointerdown", function(){ dragBegin(); });
  rangeH.addEventListener("input", function(){
    if(!dragging) dragBegin();
    dragTrack(rangeH);
    pagesEl.style.scrollSnapType="none";               // 拖动期间摘掉吸附，否则程序滚动会被弹回
    pagesEl.scrollLeft=(+rangeH.value/1000)*(pagesEl.scrollWidth-pagesEl.clientWidth);
  });
  rangeH.addEventListener("change", function(){ dragRelease(rangeH); });
  rangeV.addEventListener("pointerdown", function(){ dragBegin(); });
  rangeV.addEventListener("input", function(){
    if(!dragging) dragBegin();
    dragTrack(rangeV);
    pagesEl.scrollTop=(+rangeV.value/1000)*(pagesEl.scrollHeight-pagesEl.clientHeight);
  });
  rangeV.addEventListener("change", function(){ dragRelease(rangeV); });
