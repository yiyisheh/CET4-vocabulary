  // ---- 复习：划掉的词隔几天再拿出来过一遍 ----
  // 唯一的事实是 revLog（复习里每次划掉的记录）+ revResets（没记住被清零的时间）+ masters（标熟练）。
  // 通过次数不另存：= 最近一次清零之后、在复习里划掉的记录条数（revInfo）。
  // 一个划掉的词「到期」= 划线时间和最后一条复习记录里较晚的那天，距今满 reviewDays 个自然日；
  // 通过 reviewPass 次、或者标了熟练，就进熟练库，不再复习。复习词表按划线时间先后排，序号就是这个顺序。
  // 和背诵词表同一套刷新纪律：revList 只在复习页的「重置」时重建，所以划完不会当场消失。
  // 「没记住就从 0 重新算」开着时，「重置」把本轮没划掉的词记进 revResets：之前的记录作废，仍然到期。
  function midnight(t){ var d=new Date(t); return new Date(d.getFullYear(),d.getMonth(),d.getDate()).getTime(); }
  function revRecords(){                              // {单词:[复习里划掉的时间,...]}，从 revLog 现算
    var m={}, k, r, w;
    for(k in state.revLog){ r=state.revLog[k]; if(!r || r.v!==1) continue;
      w=k.slice(0,k.lastIndexOf("|")); (m[w]=m[w]||[]).push(r.t||0); }
    return m;
  }
  function revInfo(word, recs){                       // -> {n: 清零后的划掉记录数, t: 最后一条记录（或清零）的时间, f: 清零后还没划过}
    var z=own(state.revResets,word) ? state.revResets[word] : 0, n=0, t=0;
    (own(recs,word) ? recs[word] : []).forEach(function(x){ if(x>z){ n++; if(x>t) t=x; } });
    return {n:n, t:Math.max(t,z), f:z>0 && n===0};
  }
  function isMaster(word){ var m=own(state.masters,word) && state.masters[word]; return !!(m && m.v===1); }
  function revStatus(word, recs){                     // null 没划掉 | "done" 熟练库 | "due" 到期 | "wait" 未到期
    if(!marked(word)) return null;
    if(isMaster(word)) return "done";
    var r=revInfo(word, recs);
    if(r.n>=state.reviewPass) return "done";
    if(r.f) return "due";                             // 上一轮没记住、被清零的词：不等间隔
    var base=Math.max(state.marks[word].t||0, r.t);
    return Math.round((midnight(Date.now())-midnight(base))/86400000)>=state.reviewDays ? "due" : "wait";
  }
  function revCounts(){
    var c={due:0, wait:0, done:0, master:0}, s, recs=revRecords();
    for(var i=0;i<DATA.length;i++){ s=revStatus(DATA[i].word, recs); if(s) c[s]++; if(s==="done" && isMaster(DATA[i].word)) c.master++; }
    return c;
  }
  function buildRevList(){
    var recs=revRecords(), due=DATA.filter(function(e){ return revStatus(e.word, recs)==="due"; });
    due.sort(function(a,b){ return (state.marks[a.word].t||0)-(state.marks[b.word].t||0) || a.rank-b.rank; });
    state.revList=due.map(function(e){ return e.rank; });
    state.revAnchor=state.revList[0]||1; save();
  }
  function commitReview(){                            // -> {pass: 本轮记住的词数, fail: 清零的词数}
    var n=0, f=0, now=Date.now(), recs=revRecords(), w, r;
    for(w in state.revMarks) if(marked(w)) n++;      // 划掉时已记进 revLog，这里只数一下
    if(state.reviewFailReset) (state.revList||[]).forEach(function(rank){
      var e=byRank[rank]; if(!e) return; w=e.word;
      if(own(state.revMarks,w) || !marked(w) || isMaster(w)) return;
      r=revInfo(w, recs); if(!r.f){ state.revResets[w]=now; f++; } });   // 已经是清零状态的不再写，免得白同步一次
    state.revMarks={};
    if(f) scheduleSync();
    return {pass:n, fail:f};
  }
