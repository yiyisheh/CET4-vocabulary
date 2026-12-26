  // ---- 学习时长 ----
  // 只算「在背」：背诵页开着、网页在前台（主菜单 / 设置 / 统计 / 搜索 / 全部词表都不算）；
  // 「只统计状态池 + 自测时的时长」开着（默认）时，还要状态池和自测都开着。
  // 每次操作（按下、滚动、滚轮、按键）都是一次心跳：和上一次心跳的间隔 ≤ 2 分钟就整段计入；
  // 超过 2 分钟当作走开了，这段一秒都不计（不是只算 2 分钟）。2026-11-05 用户把 20 秒放宽到 2 分钟。切后台 / 锁屏直接断开间隔。
  // 计入的那段属于这次心跳所在的页面：在菜单里点「开始背诵」→ 背诵页第一次操作，中间那段算；
  // 菜单里的两次操作之间不算。按本地日期分天，本机存 state.studyMs，多端同步见 reconcile()。
  // 复习词表上计入的那段另外记进 state.revMs（studyMs 仍是总数，旧版设备照常显示总时长）。
  var STUDY_GAP=120000, lastAct=0, studySaveTO=null,
      statsEl=document.getElementById("stats"), statsBody=document.getElementById("stats-body");
  function dayKey(d){ d=d||new Date();
    return d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2)+"-"+("0"+d.getDate()).slice(-2); }
  function studying(){
    if(browseAll || searchEl.style.display==="flex" || menuEl.style.display!=="none" || settingsEl.style.display!=="none") return false;
    return state.studyStrict===false || (state.poolMode && state.selftest);
  }
  // ---- 计时诊断（排查「记少了」用；只记录，不改变计时规则）----
  // 按分钟分桶记下时间都去了哪里，存 localStorage 的 cet4_tlog（保留 3 天）；
  // 「同步与更新」里打开「上传计时诊断」后，已结束的分钟随同步上传（kind "tlog"，见 reconcile）。
  // 每桶字段（毫秒）：c 计入 | g 背诵页里间隔 >2 分钟被丢掉 | s 背诵页但状态池/自测没开 |
  //   o 其他页面（菜单/设置/统计/搜索/全部词表）| t 切后台前最后一次操作之后那段（丢掉）|
  //   f 回前台后第一次操作之前那段（丢掉）| h 在后台 | n 心跳次数 | L 长间隔次数 | x 最长间隔
  var TLOG_KEY="cet4_tlog", tlog={}, hideAt=0, showAt=Date.now();
  try{ tlog=JSON.parse(localStorage.getItem(TLOG_KEY))||{}; }catch(e){ tlog={}; }
  function minKey(t){ var d=new Date(t);
    return dayKey(d).replace(/-/g,"")+("0"+d.getHours()).slice(-2)+("0"+d.getMinutes()).slice(-2); }
  function tAdd(t, f, v){ var k=minKey(t), b=tlog[k]||(tlog[k]={}); b[f]=(b[f]||0)+v; return b; }
  var tlogSaveTO=null;
  function tlogSave(){
    if(tlogSaveTO) return;
    tlogSaveTO=setTimeout(function(){ tlogSaveTO=null;
      var cut=minKey(Date.now()-3*86400000), k;
      for(k in tlog) if(k<cut) delete tlog[k];
      try{ localStorage.setItem(TLOG_KEY, JSON.stringify(tlog)); }catch(e){} }, 3000);
  }
  function readingView(){
    return !(browseAll || searchEl.style.display==="flex" || menuEl.style.display!=="none" || settingsEl.style.display!=="none");
  }
  // ---- 全埋点：操作日志（只在「上传计时诊断」开着时记）----
  // 每条 = 「分钟内秒数(0.1s) 一句中文」，换行分隔，存在分钟桶的 e 里；随同步以 kind "tev" 上传。
  // 两层：词条操作（带单词）/ 翻页 / 界面切换 / 搜索 / 前后台 / 不计时的空档，由各处直接调 tEv() 写成具体句子；
  // 其余所有点击和设置改动由下面的通用记录从界面上读出名称和新值自动生成（加新设置项不用改这里）。
  var lastView="", pdX=0, pdY=0, pdIn=false, lastWheel=0, lastPageLog=-1, pageSrc="", swipeTO=null, searchLogTO=null;
  function tEv(text, at){
    if(!state.tlogUpload) return;
    var now=at||Date.now(), k=minKey(now), b=tlog[k]||(tlog[k]={});
    b.e=(b.e||"")+(new Date(now).getSeconds()+(now%1000)/1000).toFixed(1)+" "+text+"\n";
    tlogSave();
  }
  function secs(ms){ var x=Math.round(ms/1000); return x<60 ? x+" 秒" : Math.floor(x/60)+" 分 "+(x%60)+" 秒"; }
  function txt(el){ return el ? (el.textContent||"").replace(/\s+/g," ").trim() : ""; }
  function rowLabel(el){ var r=el.closest(".row"), b=r&&r.querySelector(".lab b"); return b ? txt(b) : ""; }
  function pageInfo(){ return "第 "+(currentPage()+1)+" / "+pages.length+" 页"; }
  var VIEW_NAME={R:"背诵页", V:"复习词表", W:"复习页", B:"全部词表", Q:"搜索", M:"主菜单", O:"设置", P:"样式与偏好", Y:"同步与更新", A:"学习统计"};
  function viewCode(){
    if(document.hidden) return "H";
    if(statsEl.style.display==="flex") return "A";
    if(prefsEl.style.display==="flex") return "P";
    if(syncPageEl.style.display==="flex") return "Y";
    if(settingsEl.style.display!=="none") return "O";
    if(revMenuEl.style.display==="flex") return "W";
    if(searchEl.style.display==="flex") return "Q";
    if(menuEl.style.display!=="none") return "M";
    return browseAll ? "B" : reviewing ? "V" : "R";
  }
  function tView(){
    var v=viewCode(), at=Date.now();
    if(v===lastView || v==="H") return;               // 前后台由 visibilitychange 单独记
    lastView=v;
    if("RVB".indexOf(v)<0){ tEv("进入"+VIEW_NAME[v], at); return; }
    lastPageLog=-2;                                   // 排版后会自动滚到上次位置：那次滚动不算翻页
    setTimeout(function(){                            // 等滚到位再读页码
      lastPageLog=currentPage();
      tEv("进入"+VIEW_NAME[v]+"（"+pageInfo()+"）"+(v!=="B" && !studying() ? "——状态池或自测没开，不计时" : ""), at);
    }, 400);
  }
  function tPage(p){
    if(lastPageLog===-2) return;
    var v=viewCode(); if("RVB".indexOf(v)<0){ lastPageLog=p; pageSrc=""; return; }   // 菜单/搜索下面重新排版的滚动不算翻页
    if(p===lastPageLog){ if(pageSrc && !swipeTO){ pageSrc=""; } return; }
    lastPageLog=p; clearTimeout(swipeTO); swipeTO=null;
    tEv((pageSrc ? pageSrc+"，" : "")+"翻到"+pageInfo()); pageSrc="";
  }
  // 词条上的操作（entryClick 里调用）：写明是哪个词、在哪
  function tEntry(what, word, entry){
    tEv(what.replace("%", word)+(entry.closest("#search-list") ? "（搜索结果）" : browseAll ? "（全部词表）" : reviewing ? "（复习）" : ""));
  }
  // 滑动：手指在页面上移动 ≥12px 记一次方向；接着翻了页就并进翻页那句，没翻页就单独记
  document.addEventListener("pointerdown", function(e){
    pdX=e.clientX; pdY=e.clientY; pdIn=!!(e.target.closest && e.target.closest("#pages"));
  }, {capture:true, passive:true});
  document.addEventListener("pointerup", function(e){
    if(!pdIn) return; pdIn=false;
    var dx=e.clientX-pdX, dy=e.clientY-pdY;
    if(dx*dx+dy*dy<144) return;
    pageSrc=Math.abs(dx)>Math.abs(dy) ? (dx<0?"左滑":"右滑") : (dy<0?"上滑":"下滑");
    clearTimeout(swipeTO);
    swipeTO=setTimeout(function(){ swipeTO=null; if(pageSrc){ tEv(pageSrc+"（没翻页，仍在"+pageInfo()+"）"); pageSrc=""; } }, 1200);
  }, {capture:true, passive:true});
  // 通用点击记录（捕获阶段，在各按钮自己的处理之前读界面，所以开关写的是「点完之后」的状态）
  document.addEventListener("click", function(ev){
    var el=ev.target, x;
    if(state.tlogUpload && el.closest && !el.closest(".entry")){       // 词条在 entryClick 里记得更具体
      if(x=el.closest(".barnav")) pageSrc="点底栏 "+txt(x);
      else if(x=el.closest("#pageno")) tEv(wheelOpen() ? "收起跳页滑块" : "打开跳页滑块");
      else if(x=el.closest(".switch")) tEv((x.classList.contains("on")?"关闭":"开启")+"「"+rowLabel(x)+"」");
      else if(x=el.closest(".seg button")) tEv("「"+rowLabel(x)+"」选「"+txt(x)+"」");
      else if(x=el.closest(".sw")) tEv("「"+rowLabel(x)+"」选「"+(x.title||x.dataset.c||"默认")+"」");
      else if(x=el.closest(".chip")) tEv("删除累计间隔「"+txt(x)+"」");
      else if(x=el.closest(".stabs button")) tEv("统计「"+txt(x.closest(".scard").previousElementSibling).replace(/\s/g,"")+"」切到「"+txt(x)+"」");
      else if(x=el.closest(".chart .c")) tEv("统计图点「"+(txt(x.querySelector(".x"))||"第 "+(+x.dataset.i+1)+" 列")+"」");
      else if(x=el.closest(".mitem")) tEv("点「"+txt(x.querySelector(".mt"))+"」");
      else if(x=el.closest("button")){
        var inp=x.parentNode.querySelector("input"), lab=rowLabel(x);
        tEv("点「"+txt(x)+"」"+(lab?"（"+lab+(inp&&inp.value?"："+inp.value:"")+"）":""));
      }
      else if(el.closest("input")){}                                    // 输入框：改完再记（change / 搜索）
      else if(el.closest("#pages")) tEv("点页面空白处");
      else if(el.closest("#top,#bar")) tEv("点顶栏 / 底栏空白处");
    }
    setTimeout(tView, 0);                                               // 点完之后界面可能变了
  }, true);
  document.addEventListener("change", function(ev){
    var el=ev.target; if(!state.tlogUpload || !el.closest) return;
    if(el.id==="rangeH" || el.id==="rangeV"){ pageSrc="拖动跳页滑块"; return; }
    if(el.type==="range") setTimeout(function(){ var v=el.closest(".slider").querySelector(".val");
      tEv("「"+rowLabel(el)+"」调到 "+(v?txt(v):el.value)); }, 0);
    else if(el.type==="number" && el.closest(".poolnums"))
      setTimeout(function(){ tEv("「"+txt(el.closest("label")).replace(/\s/g,"")+"」改成 "+el.value); }, 0);
  }, true);
  document.addEventListener("input", function(ev){
    if(!state.tlogUpload || ev.target!==searchQ) return;
    clearTimeout(searchLogTO);
    searchLogTO=setTimeout(function(){ var q=searchQ.value.trim();
      tEv(q ? "搜索「"+q+"」→ "+txt(searchCount) : "清空搜索框"); }, 900);   // 停手 0.9 秒再记，不记每个字
  }, true);
  document.addEventListener("keydown", function(e){
    if(e.target===searchQ) return;                                     // 打字由上面的搜索记录汇总
    tEv("按键 "+e.key);
  }, {capture:true, passive:true});
  document.addEventListener("wheel", function(){
    var n=Date.now(); if(n-lastWheel>2000){ lastWheel=n; tEv("滚轮滚动"); } }, {capture:true, passive:true});

  function tlogTick(now, gap){
    var rv=readingView(), ok=studying();
    if(!lastAct){
      if(showAt && rv){ tAdd(now,"f",now-showAt);
        if(ok && now-showAt>1000) tEv("（回到前台 "+secs(now-showAt)+" 后才第一次操作，这段不计时）", now); }
      showAt=0; tAdd(now,"n",1); tlogSave(); return;
    }
    var b;
    if(ok){ if(gap<=STUDY_GAP) b=tAdd(now,"c",gap);
            else { b=tAdd(now,"g",gap); b.L=(b.L||0)+1; tEv("（之前 "+secs(gap)+"没有操作，这段不计时）", now); }
            if(gap>(b.x||0)) b.x=gap; }
    else b=tAdd(now, rv?"s":"o", gap);
    b.n=(b.n||0)+1; tlogSave();
  }
  document.addEventListener("visibilitychange", function(){
    var now=Date.now();
    if(document.hidden){
      var tail=lastAct && readingView() ? now-lastAct : 0;
      if(tail) tAdd(now,"t",tail);
      tEv("切到后台"+(tail && studying() ? "（最后一次操作后 "+secs(tail)+"，这段不计时）" : ""), now);
      hideAt=now;
    } else {
      tEv("回到前台"+(hideAt ? "（离开 "+secs(now-hideAt)+"）" : ""), now);
      if(hideAt) tAdd(now,"h",now-hideAt); hideAt=0; showAt=now;
    }
    tlogSave();
  });

  function studyTick(){
    if(document.hidden){ lastAct=0; return; }
    var now=Date.now(), gap=now-lastAct;
    if(gap>0 || !lastAct) tlogTick(now, gap);
    if(lastAct && gap>0 && gap<=STUDY_GAP && studying()){
      var k=dayKey(); state.studyMs[k]=(state.studyMs[k]||0)+gap;
      if(reviewing) state.revMs[k]=(state.revMs[k]||0)+gap;      // 复习的那部分另记一份（总数仍在 studyMs 里）
      if(!studySaveTO) studySaveTO=setTimeout(flushStudy, 5000);   // 滚动时心跳很密，攒 5 秒再存盘
    }
    lastAct=now;
  }
  function flushStudy(){ if(!studySaveTO) return; clearTimeout(studySaveTO); studySaveTO=null; save(); }   // 只在有未存的时长时写盘
  ["pointerdown","keydown","wheel","scroll"].forEach(function(t){
    document.addEventListener(t, studyTick, {capture:true, passive:true}); });   // scroll 不冒泡，捕获阶段才收得到
  document.addEventListener("visibilitychange", function(){ if(document.hidden){ lastAct=0; flushStudy(); } });
  window.addEventListener("pagehide", flushStudy);

  function sumDevices(mine, others){                // 所有设备相加：{日期: 毫秒}
    var t={}, k, d;
    for(k in mine) t[k]=(t[k]||0)+mine[k];
    for(d in others) for(k in others[d]) t[k]=(t[k]||0)+others[d][k];
    return t;
  }
  function studyByDay(){ return sumDevices(state.studyMs, state.studyOthers); }   // 总时长（背单词 + 复习）
  function revTimeByDay(){ return sumDevices(state.revMs, state.revOthers); }
  function marksByDay(){                           // 当前是「划掉」、且是在那一天划的（同步来的也算）
    var m={}, w, x, k;
    for(w in state.marks){ x=state.marks[w];
      if(x && x.v===1 && x.t>0){ k=dayKey(new Date(x.t)); m[k]=(m[k]||0)+1; } }
    return m;
  }
  function revMarksByDay(){                        // 复习里划掉的词，按划的那天（取消了的不算）
    var m={}, k, d;
    for(k in state.revLog) if(state.revLog[k].v===1){ d=k.slice(k.lastIndexOf("|")+1); m[d]=(m[d]||0)+1; }
    return m;
  }
  // 分钟保留一位小数（四舍五入到 0.1 分 = 6 秒）；满 60 分进位成小时
  function durParts(ms){ var t=Math.round(ms/6000), h=Math.floor(t/600); return {h:h, m:((t-h*600)/10).toFixed(1)}; }
  function fmtDur(ms){ var d=durParts(ms);
    return d.h ? d.h+" 小时"+(d.m!=="0.0"?" "+d.m+" 分":"") : d.m+" 分钟"; }
  function studyStreak(){                          // 连续学习天数（≥1 分钟算一天）；今天还没背不打断
    var by=studyByDay(), d=new Date(), n=0;
    if(!((by[dayKey(d)]||0)>=60000)) d.setDate(d.getDate()-1);
    while((by[dayKey(d)]||0)>=60000){ n++; d.setDate(d.getDate()-1); }
    return n;
  }
  var WEEKDAY="日一二三四五六";

  // 两张图（学习时长 / 划掉的词），各有 最近一周 / 最近 30 天 / 按月查看 三个标签；点某一列选中它（顶上标数值）。
  // 每根柱分两段：背单词（橙，在下）+ 复习（紫，叠在上面）；图下的图例写选中那一列各占多少。
  var statsView={t:{tab:"w",sel:-1}, m:{tab:"m",sel:-1}};
  function statSeries(tab, A, B){                  // -> [{lab, a, b, val=a+b}]，旧→新，最后一项是今天 / 本月；A 背单词、B 复习
    var now=new Date(), out=[], i, d, k, a, b, dk;
    if(tab==="m"){
      for(i=11;i>=0;i--){ d=new Date(now.getFullYear(), now.getMonth()-i, 1);
        k=d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2); a=b=0;
        for(dk in A) if(dk.slice(0,7)===k) a+=A[dk];
        for(dk in B) if(dk.slice(0,7)===k) b+=B[dk];
        out.push({lab:("0"+(d.getMonth()+1)).slice(-2), a:a, b:b, val:a+b}); }
    } else {
      var n=tab==="w"?7:30;
      for(i=n-1;i>=0;i--){ d=new Date(now); d.setDate(now.getDate()-i); k=dayKey(d);
        var lab = tab==="w" ? (i===0?"今天":WEEKDAY[d.getDay()]) : (i===0?"今天":(i%7===0?(d.getMonth()+1)+"/"+d.getDate():""));
        a=A[k]||0; b=B[k]||0; out.push({lab:lab, a:a, b:b, val:a+b}); }
    }
    return out;
  }
  function chartHTML(key, series, fmt){
    var v=statsView[key], sel=v.sel<0||v.sel>=series.length ? series.length-1 : v.sel;
    var max=Math.max.apply(null, series.map(function(x){ return x.val; }))||1;
    return '<div class="chart" data-k="'+key+'">'+series.map(function(x,i){
      var h=x.val>0 ? Math.max(6, x.val/max*148) : 4;
      var hb=x.b>0 ? (x.a>0 ? Math.min(h-3, Math.max(3, h*x.b/x.val)) : h) : 0;   // 紫段高度：两段都有时各至少 3px
      return '<div class="c'+(i===sel?" on":"")+(x.val>0?"":" zero")+'" data-i="'+i+'"><div class="bar" style="height:'+h+'px">'
        +'<div class="stk"><i class="sb" style="height:'+hb+'px"></i><i class="sa"></i></div>'
        +(i===sel?'<span class="val">'+fmt(x.val)+'</span>':"")+'</div><div class="x">'+x.lab+'</div></div>';
    }).join("")+'</div>'
      +'<div class="slegend"><span><i class="sa"></i>背单词 <b>'+fmt(series[sel].a)+'</b></span>'
      +'<span><i class="sb"></i>复习 <b>'+fmt(series[sel].b)+'</b></span></div>';
  }
  function tabsHTML(key){
    var t=statsView[key].tab;
    return '<div class="stabs" data-k="'+key+'">'+[["w","最近一周"],["d","最近 30 天"],["m","按月查看"]].map(function(x){
      return '<button data-t="'+x[0]+'"'+(x[0]===t?' class="on"':"")+'>'+x[1]+'</button>'; }).join("")+'</div>';
  }
  function bigNum(k, html, sub){ return '<div><div class="k">'+k+'</div><div class="v">'+html+'</div>'+(sub?'<div class="ss">'+sub+'</div>':"")+'</div>'; }
  function splitSub(a, b){ return '背单词 '+a+' · 复习 '+b; }
  function durHTML(ms){ var d=durParts(ms);
    return d.h ? d.h+'<small>小时</small>'+d.m+'<small>分</small>' : d.m+'<small>分钟</small>'; }
  function sumVals(s, f){ f=f||"val"; return s.reduce(function(a,x){ return a+x[f]; }, 0); }
  function tabVal(tab, s, f){ return tab==="m" ? s[s.length-1][f||"val"] : sumVals(s, f); }   // 按月看的是本月，其余是整段
  var TAB_SUM={w:"近 7 天", d:"近 30 天", m:"本月"};
  function renderStats(){
    var by=studyByDay(), rt=revTimeByDay(), lt={}, mk=marksByDay(), rk=revMarksByDay(), today=dayKey();
    var k, tA=0, tB=0;
    for(k in by){ lt[k]=Math.max(0, by[k]-(rt[k]||0)); tA+=lt[k]; }   // 背单词 = 总时长 − 复习
    for(k in rt) tB+=rt[k];
    var h='<div class="scard big">'+bigNum("今天学习", durHTML(by[today]||0))
      +bigNum("今天划掉", ((mk[today]||0)+(rk[today]||0))+'<small>词</small>')
      +bigNum("连续学习", studyStreak()+'<small>天</small>')+'</div>';

    var tf=function(ms){ return fmtDur(ms).replace(/ /g,""); };
    var tv=statsView.t, ts=statSeries(tv.tab, lt, rt);
    h+='<div class="ssec"><i></i>学习时长</div><div class="scard">'+tabsHTML("t")
      +chartHTML("t", ts, tf)
      +'<div class="big foot">'+bigNum(TAB_SUM[tv.tab]+"学习", durHTML(tabVal(tv.tab, ts)), splitSub(tf(tabVal(tv.tab, ts, "a")), tf(tabVal(tv.tab, ts, "b"))))
      +bigNum("总时长", durHTML(tA+tB), splitSub(tf(tA), tf(tB)))+'</div></div>';

    var mv=statsView.m, ms=statSeries(mv.tab, mk, rk);
    // 效率只看「有学习时长记录的日子」：计时上线前的历史划线没有对应的时长，混进来会算出离谱的数。
    // 背单词、复习各算各的：划掉数 ÷ 各自的时长
    function perHour(T, M){ var em=0, en=0;
      for(var d in T) if(T[d]>0){ em+=T[d]; en+=M[d]||0; }
      return em>=600000 ? Math.round(en/(em/3600000)) : -1; }
    var phA=perHour(lt, mk), phB=perHour(rt, rk);
    h+='<div class="ssec"><i></i>划掉的词</div><div class="scard">'+tabsHTML("m")
      +chartHTML("m", ms, function(n){ return n+" 词"; })
      +'<div class="big foot">'+bigNum(TAB_SUM[mv.tab]+"划掉", tabVal(mv.tab, ms)+'<small>词</small>', splitSub(tabVal(mv.tab, ms, "a"), tabVal(mv.tab, ms, "b")))
      +bigNum("每小时划掉", phA>=0 ? phA+'<small>词</small>' : '—', phB>=0 ? "复习 "+phB+" 词" : "")+'</div></div>';

    var devs=Object.keys(state.studyOthers).length;
    h+='<div class="snote">只统计背诵页和复习词表上的时间'+(state.studyStrict===false?"":"（状态池和自测都开着时）")
      +'；两次操作间隔超过 '+secs(STUDY_GAP).replace(" 0 秒","钟")+'的那段不算'+(devs?"；含其他 "+devs+" 台设备":"")+'。</div>';
    statsBody.innerHTML=h;
  }
  statsBody.addEventListener("click", function(ev){
    var tb=ev.target.closest(".stabs button");
    if(tb){ var v=statsView[tb.parentNode.dataset.k]; v.tab=tb.dataset.t; v.sel=-1; renderStats(); return; }
    var c=ev.target.closest(".chart .c");
    if(c){ statsView[c.parentNode.dataset.k].sel=+c.dataset.i; renderStats(); }
  });
  document.getElementById("btn-stats").addEventListener("click", function(){
    flushStudy(); statsView.t.sel=statsView.m.sel=-1; renderStats(); statsEl.style.display="flex"; statsEl.scrollTop=0;
    nav.open("stats", function(){ statsEl.style.display="none"; renderMenu(); }); });
  document.getElementById("stats-back").addEventListener("click", function(){ nav.close("stats"); });
