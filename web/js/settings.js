  // ---- theme ----
  function lum(hex){ hex=hex.replace("#",""); if(hex.length===3) hex=hex.split("").map(function(c){return c+c;}).join("");
    var r=parseInt(hex.substr(0,2),16)/255,g=parseInt(hex.substr(2,2),16)/255,b=parseInt(hex.substr(4,2),16)/255;
    return 0.2126*r+0.7152*g+0.0722*b; }
  function applyTheme(bg){
    var dark=lum(bg)<0.42, r=document.documentElement.style;
    r.setProperty("--bg",bg); r.setProperty("--card",bg);
    r.setProperty("--ink",dark?"#e9e9e9":"#1a1a1a");
    r.setProperty("--sub",dark?"#aab0b6":"#555555");
    r.setProperty("--gray",dark?"#9aa0a6":"#8a8a8a");
    r.setProperty("--blue", state.themeColor || (dark?"#e9e9e9":"#1a1a1a"));
    // --fill 是大面积实底控件（开关/按钮/大按钮）的颜色：默认用柔和深灰，白底下不刺眼；
    // 用户自选了主题色则文字与控件都用它
    r.setProperty("--fill", state.themeColor || (dark?"#e9e9e9":"#3d3d3d"));
    r.setProperty("--mark",dark?"#8b9096":"#8a8a8a");
    r.setProperty("--mark2",dark?"#6b7076":"#666666");
    r.setProperty("--hair",dark?"rgba(255,255,255,.10)":"rgba(0,0,0,.08)");
    r.setProperty("--panel",dark?"rgba(255,255,255,.05)":"#f4f6f9");
    // 学习统计页：浅色 = 底色压暗一点 + 卡片用底色；深色 = 底色 + 卡片提亮一点
    r.setProperty("--sshade",dark?"transparent":"rgba(0,0,0,.035)");
    r.setProperty("--scard",dark?"rgba(255,255,255,.06)":bg);
    r.setProperty("--st-a",dark?"#f5a052":"#f08a24");
    r.setProperty("--st-b",dark?"#a78bfa":"#8b5cf6");
  }

  // ---- settings UI ----
  var menuEl=document.getElementById("menu"),
      menuProgEl=document.getElementById("menu-progress"),
      settingsEl=document.getElementById("settings"),
      swRemove=document.getElementById("sw-removemarked"),
      swPoolMode=document.getElementById("sw-poolmode"),
      swShuffle=document.getElementById("sw-shuffle"),
      poolSizeIn=document.getElementById("pool-size"),
      poolLowIn=document.getElementById("pool-low"),
      poolStatEl=document.getElementById("pool-stat"),
      poolResetBtn=document.getElementById("pool-reset"),
      revDaysIn=document.getElementById("rev-days"),
      revPassIn=document.getElementById("rev-pass"),
      revStatEl=document.getElementById("rev-stat"),
      reviewBtn=document.getElementById("review"),
      revMenuEl=document.getElementById("revmenu"),
      revProgEl=document.getElementById("rev-progress"),
      swRevFail=document.getElementById("sw-revfail"),
      rgLp=document.getElementById("rg-lp"), vLp=document.getElementById("v-lp"),
      swSelftest=document.getElementById("sw-selftest"),
      swShowEx=document.getElementById("sw-showex"),
      swMaskTrans=document.getElementById("sw-masktrans"),
      counterInput=document.getElementById("counter-input"),
      counterAdd=document.getElementById("counter-add"),
      counterChips=document.getElementById("counter-chips"),
      swDivider=document.getElementById("sw-divider"),
      segMark=document.getElementById("seg-markstyle"),
      segMode=document.getElementById("seg-mode"),
      segCols=document.getElementById("seg-cols"),
      rgFs=document.getElementById("rg-fs"), vFs=document.getElementById("v-fs"),
      rgSp=document.getElementById("rg-sp"), vSp=document.getElementById("v-sp"),
      rgSkip=document.getElementById("rg-skip"), vSkip=document.getElementById("v-skip"),
      rgExDelay=document.getElementById("rg-exdelay"), vExDelay=document.getElementById("v-exdelay"),
      swDev=document.getElementById("sw-dev"),
      swatchesEl=document.getElementById("swatches"),
      hexInput=document.getElementById("hexinput"), hexAdd=document.getElementById("hexadd"),
      accentsEl=document.getElementById("accents"),
      acHexInput=document.getElementById("achexinput"), acHexAdd=document.getElementById("achexadd");

  var ACCENTS = [
    {n:"默认", c:""}, {n:"黑", c:"#1a1a1a"}, {n:"蓝", c:"#1f5fa8"},
    {n:"绿", c:"#2e7d32"}, {n:"红", c:"#b03a2e"}, {n:"紫", c:"#6b4fa1"}
  ];
  // 主题色（--blue 强调色）：空串 = 默认黑（深色背景自动变浅灰）；自定义色号只存本地，不同步
  function renderAccents(){
    var all=ACCENTS.concat(state.customAccents.map(function(c){ return {n:c,c:c}; }));
    accentsEl.innerHTML=all.map(function(o){
      var on = o.c.toLowerCase()===(state.themeColor||"").toLowerCase();
      var bg = o.c || "linear-gradient(135deg,#1a1a1a 50%,#e9e9e9 50%)";
      return '<div class="sw'+(on?" on":"")+'" title="'+o.n+'" data-c="'+o.c+'" style="background:'+bg+'"></div>';
    }).join("");
  }
  accentsEl.addEventListener("click", function(ev){ var el=ev.target.closest(".sw"); if(!el) return;
    state.themeColor=el.dataset.c; applyTheme(state.bg); renderAccents(); save(); });
  acHexAdd.addEventListener("click", function(){
    var v=(acHexInput.value||"").trim();
    if(!/^#?[0-9a-fA-F]{6}$/.test(v)){ acHexInput.value=""; acHexInput.placeholder="色号无效，如 #1f5fa8"; return; }
    if(v[0]!=="#") v="#"+v; v=v.toLowerCase();
    if(state.customAccents.indexOf(v)<0 && !ACCENTS.some(function(p){return p.c===v;})) state.customAccents.push(v);
    state.themeColor=v; applyTheme(state.bg); renderAccents(); acHexInput.value=""; save();
  });

  function renderSwatches(){
    var all=PRESETS.concat(state.customColors.map(function(c){ return {n:c,c:c}; }));
    swatchesEl.innerHTML=all.map(function(o){
      return '<div class="sw'+(o.c.toLowerCase()===state.bg.toLowerCase()?" on":"")+'" title="'+o.n+'" data-c="'+o.c+'" style="background:'+o.c+'"></div>';
    }).join("");
  }
  swatchesEl.addEventListener("click", function(ev){ var el=ev.target.closest(".sw"); if(!el) return;
    state.bg=el.dataset.c; applyTheme(state.bg); renderSwatches(); save(); });
  hexAdd.addEventListener("click", function(){
    var v=(hexInput.value||"").trim();
    if(!/^#?[0-9a-fA-F]{6}$/.test(v)){ hexInput.value=""; hexInput.placeholder="色号无效，如 #f0e8d0"; return; }
    if(v[0]!=="#") v="#"+v; v=v.toLowerCase();
    if(state.customColors.indexOf(v)<0 && !PRESETS.some(function(p){return p.c===v;})){ state.customColors.push(v); syncPushColor(v); }
    state.bg=v; applyTheme(v); renderSwatches(); hexInput.value=""; save();
  });

  function seg(el,key,after){ el.addEventListener("click", function(ev){ var b=ev.target.closest("button"); if(!b) return;
    state[key]=b.dataset.v; syncSettings(); save(); if(after) after(); }); }
  function renderPool(){
    poolSizeIn.value=state.poolSize; poolLowIn.value=state.poolLow;
    swPoolMode.classList.toggle("on",state.poolMode);
    swShuffle.classList.toggle("on",!!state.shuffle);
    if(!state.poolMode){ poolStatEl.textContent="未开启——开启后从第 1 号起，始终保持「池大小」那么多没划掉的词"; return; }
    var all=0; for(var i=0;i<DATA.length;i++) if(marked(DATA[i].word)) all++;
    var win=Math.min(state.poolMax, DATA.length), rem=poolRemain(), next=Math.min(DATA.length, win+(state.poolSize-state.poolLow));
    poolStatEl.innerHTML =
      "范围 第 1–"+win+" 号 · 已掌握 "+(win-rem)+" · 剩余 <b>"+rem+"</b><br>"
      +(win>=DATA.length ? "（已到全书末尾）"
                         : "（剩余 ≤ "+state.poolLow+" 时，下次点「重置」推进到 "+next+" 号）")
      +"<br>全库已掌握 "+all+" / "+DATA.length;
  }
  function renderReview(){
    revDaysIn.value=state.reviewDays; revPassIn.value=state.reviewPass;
    var c=revCounts();
    revStatEl.innerHTML="划掉（或上次复习）满 "+state.reviewDays+" 天进复习；通过 "+state.reviewPass+" 次归入熟练库。改了点「重置」生效";
    swRevFail.classList.toggle("on", state.reviewFailReset);
    rgLp.value=state.longPressMs; vLp.textContent=(state.longPressMs/1000)+" 秒";
    var rn=(state.revList||[]).length, rk=0, rm=0, w;
    for(w in state.revMarks) if(marked(w)){ rk++; if(isMaster(w)) rm++; }
    reviewBtn.textContent=rn ? "开始复习 · "+rn+" 词" : "开始复习（暂无到期）";
    revProgEl.innerHTML="本轮 <b>"+rn+"</b> 词"+(rk?" · 已记住 <b>"+rk+"</b>"+(rm?"（其中标熟练 "+rm+"）":""):"")
      +"<br>现在到期 <b>"+c.due+"</b> · 未到期 "+c.wait+" · 熟练库 <b>"+c.done+"</b>"+(c.master?"（其中标熟练 "+c.master+"）":"");
  }
  function syncSettings(){
    renderPool();
    swRemove.classList.toggle("on",state.removeMarked);
    swSelftest.classList.toggle("on",state.selftest);
    swShowEx.classList.toggle("on",state.showEx);
    swMaskTrans.classList.toggle("on",state.maskExTrans);
    renderCounters();
    swDivider.classList.toggle("on",state.divider);
    [[segMark,"markStyle"],[segMode,"mode"],[segCols,"cols"]].forEach(function(x){
      [].forEach.call(x[0].children,function(b){ b.classList.toggle("on",b.dataset.v===String(state[x[1]])); });
    });
    rgFs.value=state.fontScale; vFs.textContent=Math.round(state.fontScale*100)+"%";
    rgSp.value=state.spacing; vSp.textContent=Math.round(state.spacing*100)+"%";
    rgSkip.value=state.skipMs; vSkip.textContent=state.skipMs+"ms";
    rgExDelay.value=state.exDelay; vExDelay.textContent=state.exDelay+"ms";
    swDev.classList.toggle("on",!!state.dev);
    swStrict.classList.toggle("on",state.studyStrict!==false);
    swTlog.classList.toggle("on",!!state.tlogUpload);
    renderSwatches(); renderAccents();
  }
  var swStrict=document.getElementById("sw-studystrict"), swTlog=document.getElementById("sw-tlog");
  swTlog.addEventListener("click", function(){ state.tlogUpload=!state.tlogUpload; syncSettings(); save(); if(state.tlogUpload) scheduleSync(); });
  swStrict.addEventListener("click", function(){ state.studyStrict=state.studyStrict===false; syncSettings(); save(); });
  // 设置的两个子页：盖在设置页上，返回回设置页（设置页一直开着，所以「设置打开」的判断照旧成立）
  var prefsEl=document.getElementById("prefs"), syncPageEl=document.getElementById("syncpage");
  document.getElementById("btn-openprefs").addEventListener("click", function(){
    prefsEl.style.display="flex"; prefsEl.scrollTop=0; nav.open("prefs", function(){ prefsEl.style.display="none"; }); });
  document.getElementById("btn-opensync").addEventListener("click", function(){
    updateCacheUI(); syncPageEl.style.display="flex"; syncPageEl.scrollTop=0; nav.open("sync", function(){ syncPageEl.style.display="none"; }); });
  document.getElementById("prefs-back").addEventListener("click", function(){ nav.close("prefs"); });
  document.getElementById("syncpage-back").addEventListener("click", function(){ nav.close("sync"); });
  swRemove.addEventListener("click", function(){ state.removeMarked=!state.removeMarked; syncSettings(); save(); });
  // active pool. The ceiling only ever moves FORWARD, so editing 容量/阈值 can never lose
  // progress: 容量 is just the starting range, 阈值 is both the low-water mark and the step.
  // These only change state; the page itself follows on the next 重置 (buildList).
  function poolApply(){ syncSettings(); save(); }
  swShuffle.addEventListener("click", function(){ state.shuffle=!state.shuffle; syncSettings(); save(); });
  swPoolMode.addEventListener("click", function(){ state.poolMode=!state.poolMode; ensurePool(); poolApply(); });
  poolSizeIn.addEventListener("change", function(){
    var n=parseInt(poolSizeIn.value,10);
    state.poolSize=(n>=1)?Math.min(n,DATA.length||1250):100;
    if(state.poolLow>=state.poolSize) state.poolLow=state.poolSize-1;
    if(state.poolMode) ensurePool();               // 只会把范围往前推，不会倒退
    poolApply();
  });
  poolLowIn.addEventListener("change", function(){
    var n=parseInt(poolLowIn.value,10);
    state.poolLow=(n>=0)?Math.min(n,state.poolSize-1):Math.min(45,state.poolSize-1);
    if(state.poolMode) ensurePool();               // 阈值调高到当前剩余之上 → 当场推进
    poolApply();
  });
  poolResetBtn.addEventListener("click", function(){ state.poolMax=0; ensurePool(); poolApply(); });
  // 复习参数：只改 state，复习词表照刷新纪律等下次「重置」
  revDaysIn.addEventListener("change", function(){
    var n=parseInt(revDaysIn.value,10); state.reviewDays=(n>=0)?Math.min(n,365):7; renderReview(); save(); });
  revPassIn.addEventListener("change", function(){
    var n=parseInt(revPassIn.value,10); state.reviewPass=(n>=1)?Math.min(n,99):2; renderReview(); save(); });
  swRevFail.addEventListener("click", function(){ state.reviewFailReset=!state.reviewFailReset; renderReview(); save(); });
  rgLp.addEventListener("input", function(){ state.longPressMs=+rgLp.value; vLp.textContent=(state.longPressMs/1000)+" 秒"; save(); });
  // selftest/showEx change what entryHTML renders -> re-paginate so it takes effect (and heights recompute for showEx)
  swSelftest.addEventListener("click", function(){ state.selftest=!state.selftest; syncSettings(); paginate(); save(); });
  swShowEx.addEventListener("click", function(){ state.showEx=!state.showEx; syncSettings(); paginate(); save(); });
  swMaskTrans.addEventListener("click", function(){ state.maskExTrans=!state.maskExTrans; syncSettings(); paginate(); save(); });
  // running-total intervals: chip list you add to / remove from (like custom colors)
  function renderCounters(){
    var ivs=state.counters.slice().sort(function(a,b){ return a-b; });
    counterChips.innerHTML = ivs.length
      ? ivs.map(function(n){ return '<div class="chip" data-n="'+n+'">每 '+n+' 词</div>'; }).join("")
      : '<div class="chip empty">未添加——不显示累计</div>';
  }
  counterAdd.addEventListener("click", function(){
    var n=parseInt(counterInput.value,10);
    if(!(n>0)){ counterInput.value=""; counterInput.placeholder="请输入正整数，如 100"; return; }
    if(state.counters.indexOf(n)<0){ state.counters.push(n); renderCounters(); paginate(); save(); }
    counterInput.value="";
  });
  counterChips.addEventListener("click", function(ev){
    var c=ev.target.closest(".chip"); if(!c||!c.dataset.n) return;
    var n=+c.dataset.n; state.counters=state.counters.filter(function(x){ return x!==n; });
    renderCounters(); paginate(); save();
  });
  swDivider.addEventListener("click", function(){ state.divider=!state.divider; syncSettings(); pagesEl.classList.toggle("nodivider", !state.divider); save(); });
  swDev.addEventListener("click", function(){ state.dev=!state.dev; syncSettings(); devApply(); paginate(); save(); });
  seg(segMark,"markStyle"); seg(segMode,"mode"); seg(segCols,"cols");
  rgFs.addEventListener("input", function(){ state.fontScale=+rgFs.value; vFs.textContent=Math.round(state.fontScale*100)+"%"; applyLayout(); save(); });
  rgSp.addEventListener("input", function(){ state.spacing=+rgSp.value; vSp.textContent=Math.round(state.spacing*100)+"%"; applyLayout(); save(); });
  rgSkip.addEventListener("input", function(){ state.skipMs=+rgSkip.value; vSkip.textContent=state.skipMs+"ms"; save(); });
  rgExDelay.addEventListener("input", function(){ state.exDelay=+rgExDelay.value; vExDelay.textContent=state.exDelay+"ms"; save(); });

  // 主菜单进度区：全库已掌握 + 状态池账目；池已触低水位但尚未推进时提示「待推进」
  //（推进只发生在点「重置」时——划词当场不再刷新）。
  function renderMenu(){
    var all=0; for(var i=0;i<DATA.length;i++) if(marked(DATA[i].word)) all++;
    var h="全库已掌握 <b>"+all+"</b> / "+DATA.length;
    if(state.poolMode){
      var win=Math.min(state.poolMax,DATA.length), rem=poolRemain();
      h+="<br>状态池：范围 第 1–"+win+" 号 · 剩余 <b>"+rem+"</b>";
      if(poolNeedsRefill())
        h+="<br>剩余已到阈值——点「重置」将推进到 "+Math.min(DATA.length, win+(state.poolSize-state.poolLow))+" 号";
      else if(win>=DATA.length) h+="（已到全书末尾）";
    }
    var rn=(state.revList||[]).length;
    document.getElementById("revmenu-md").textContent=(rn ? "本轮 "+rn+" 词" : "暂无到期")+" · 熟练库 "+revCounts().done+" 词";
    var today=dayKey(), tms=studyByDay()[today]||0, streak=studyStreak();
    h+="<br>今天学习 <b>"+fmtDur(tms)+"</b> · 划掉 <b>"+((marksByDay()[today]||0)+(revMarksByDay()[today]||0))+"</b> 词"
      +(streak>=2?" · 连续 <b>"+streak+"</b> 天":"");
    menuProgEl.innerHTML=h;
  }

  // 重置 = the ONE deliberate refresh: re-cover every self-test mask, re-apply 去掉已划掉 /
  // 状态池 filtering (ensurePool advances the ceiling here), reshuffle if 池内乱序, re-paginate.
  // Nothing else (开始背诵, settings, backgrounding, relaunch, resize, sync pull, marking a
  // word) is allowed to do this. 开始背诵 just re-enters the same list where you left off
  // (paginate() only re-lays it out, in case layout settings changed while in the menu).
  // 背诵页是盖在主菜单上的一层：收起 = 回主菜单（下面若是全部词表，先回到背诵词表；开始背诵会重新排版）
  function enterReading(){
    menuEl.style.display="none"; paginate();
    nav.open("read", function(){ if(browseAll) setBrowse(false, false); renderMenu(); menuEl.style.display="flex"; });
  }
  // 复习：主菜单最下面进复习页（revmenu），复习页上再压一层复习词表（review）。
  // 复习词表和背诵页同一套排版、自测、发音设置，只是词表换成 revList（复习页的「重置」才变）
  function openRevMenu(){
    renderReview(); revMenuEl.style.display="flex"; revMenuEl.scrollTop=0;
    nav.open("revmenu", function(){ revMenuEl.style.display="none"; renderMenu(); });
  }
  function enterReview(){
    revMenuEl.style.display="none"; menuEl.style.display="none"; reviewing=true; updateTitle(); paginate();
    nav.open("review", function(){ if(browseAll) setBrowse(false, false); reviewing=false; updateTitle();
      menuEl.style.display="flex"; renderReview(); revMenuEl.style.display="flex"; });
  }
  document.getElementById("btn-revmenu").addEventListener("click", openRevMenu);
  document.getElementById("revmenu-back").addEventListener("click", function(){ nav.close("revmenu"); });
  reviewBtn.addEventListener("click", enterReview);
  // 复习的「重置」：结算本轮（开了「没记住就从 0 重新算」则没划掉的清零），重盖复习词的遮蔽，按到期重建复习词表
  document.getElementById("revreset").addEventListener("click", function(){
    var old=state.revList||[], c=commitReview();
    buildRevList();
    old.concat(state.revList).forEach(function(r){ var e=byRank[r]; if(e) delete state.revealed[e.word]; });
    tEv("复习重置：本轮记住 "+c.pass+" 词"+(c.fail ? "，清零 "+c.fail+" 词" : "")+"，新一轮复习 "+state.revList.length+" 词");
    save(); enterReview(); });
  document.getElementById("start").addEventListener("click", enterReading);
  document.getElementById("reset").addEventListener("click", function(){
    state.revealed={}; buildList();
    tEv("重置：词表 "+state.list.length+" 词"+(state.poolMode ? "，状态池范围 1–"+state.poolMax : "")+(state.listShuffled ? "，已乱序" : ""));
    if(state.poolMode && state.shuffle && state.list.length) state.anchor=state.list[0];   // 洗牌后从第一页开始
    save(); enterReading(); });
  // 顶栏「设置」-> 回主菜单；菜单里的「设置」-> 设置子页；子页「返回」回菜单（不刷新）。
  document.getElementById("btn-settings").addEventListener("click", function(){ nav.closeAll(); });   // 一路退到主菜单
  document.getElementById("btn-opensettings").addEventListener("click", function(){
    syncSettings(); updateCacheUI(); settingsEl.style.display="flex";
    nav.open("settings", function(){ settingsEl.style.display="none"; renderMenu(); }); });
  document.getElementById("btn-back").addEventListener("click", function(){ nav.close("settings"); });
  // 同义词辨析书：托管版在 docs/synbook.html（SW 预缓存，离线可读）；
  // 单文件版指向同目录的 synbook.html（AirDrop 时两个文件一起发）。
  document.getElementById("btn-synbook").addEventListener("click", function(){ location.href="synbook.html"; });
