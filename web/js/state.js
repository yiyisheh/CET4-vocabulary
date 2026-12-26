  var DATA = window.CET4 || [];
  var LS = "cet4_reader_v3";
  var PRESETS = [
    {n:"白", c:"#ffffff"}, {n:"米黄", c:"#f6efdd"}, {n:"护眼绿", c:"#c9e6cc"},
    {n:"淡青", c:"#dde9e7"}, {n:"浅灰", c:"#e9ebee"}, {n:"夜间", c:"#15181b"}
  ];

  var state = {
    removeMarked:false, markStyle:"dim", divider:true, mode:"v", accent:"us",
    fontScale:1.0, cols:"auto", spacing:0.35, skipMs:40, exDelay:0, longPressMs:300,   // longPressMs：复习里长按标熟练的时长。【本地】
    bg:"#ffffff", customColors:[], themeColor:"", customAccents:[], marks:{}, anchor:1, syncCode:"", dev:false, devH:170,
    selftest:false, showEx:true,  // selftest: blank the definition until tapped; showEx: render example lines
    maskExTrans:true,             // self-test sub-option: also mask the example's 中文 translation, revealed together with the card
    counters:[],                  // running-total milestone intervals, e.g. [100,25]; empty = off. 【local】
    poolMode:true, poolSize:100, poolLow:45, poolMax:0,   // Leitner rank ceiling (see ensurePool). 【local】
    shuffle:true,                 // 池内乱序：pool mode only; the pool is shuffled at 重置, new words still enter by rank. 【local】
    list:null,                    // the frozen page content: ranks in display order, rebuilt ONLY by 重置 (buildList). 【local】
    listShuffled:false,           // whether that frozen list was shuffled -> hide rank numbers. 【local】
    revealed:{},                  // self-test: words already unlocked; survives re-render/relaunch, cleared only by 重置. 【local】
    studyMs:{},                   // 学习时长（本机）：{"YYYY-MM-DD": 毫秒}。【同步】kind "time"，见 studyTick
    studyOthers:{},               // 其他设备的学习时长 {设备id:{日期:毫秒}}：云端拉来的缓存，只读
    revMs:{},                     // 其中复习词表的那部分（本机）：{"YYYY-MM-DD": 毫秒}，已含在 studyMs 里。【同步】kind "rtime"
    revOthers:{},                 // 其他设备的复习时长，同 studyOthers
    studyStrict:true,             // 只统计状态池 + 自测都开着时的时长（默认开）。【本地】
    browseAnchor:1,               // 「全部词表」的阅读位置（与背诵页的 anchor 分开）。【本地】
    reviewDays:7,                 // 划线（或上次复习）满几天才进复习。【本地】
    reviewPass:2,                 // 复习通过几次归入熟练库（不再复习）。【本地】
    reviewFailReset:true,         // 复习「重置」时本轮没划掉的词通过次数清零（记进 revResets，仍到期）。【本地】
    revList:null,                 // 冻结的复习词表（rank，按划线时间先后），和 list 一样只有「重置」改。【本地】
    revMarks:{},                  // 本轮复习里划掉的词 {单词:划线时间戳}（显示用、「重置」时找出没划的词），「重置」后清空。【本地】
    revLog:null,                  // 复习里划掉的记录 {"单词|YYYY-MM-DD":{v:1/0,t}}：通过次数就是数它（见 revInfo），统计也用它。【同步】kind "rlog"
    revResets:null,               // 没记住被清零的时间 {单词:时间戳}：这之前的划掉记录不算。【同步】kind "rreset"
    masters:null,                 // 标熟练的词 {单词:{v:1/0,t}}：独立于通过次数，永远算熟练库。【同步】kind "master"
    revAnchor:1,                  // 复习页的阅读位置。【本地】
    deviceId:"",                  // 本机随机 id，用来区分各设备的时长行。【本地】
    keysV:1                       // 1 = marks/revealed keyed by rank (old); 2 = keyed by word (see migrateKeys)
  };
  try{ var s=JSON.parse(localStorage.getItem(LS)); if(s) Object.assign(state,s); }catch(e){}
  // migrate old marks {rank:1} -> {rank:{v,t}} (t=0 so any later change wins)
  if(state.marked){ for(var _r in state.marked){ if(!state.marks[_r]) state.marks[_r]={v:1,t:0}; } delete state.marked; }
  // migrate showMarked(显示) -> removeMarked(去掉): inverse meaning
  if(state.showMarked!==undefined){ state.removeMarked=!state.showMarked; delete state.showMarked; }
  if(!state.marks) state.marks={};
  if(!state.revealed) state.revealed={};
  if(!state.studyMs || typeof state.studyMs!=="object") state.studyMs={};
  if(!state.studyOthers || typeof state.studyOthers!=="object") state.studyOthers={};
  if(!state.revMarks || typeof state.revMarks!=="object") state.revMarks={};
  if(!state.revMs || typeof state.revMs!=="object") state.revMs={};
  if(!state.revOthers || typeof state.revOthers!=="object") state.revOthers={};
  // 旧版存档的 reviews {单词:{n:通过次数, t, f?}}、revMaster {单词:1}：迁移成 revLog / revResets / masters 后删掉，
  // 以后通过次数只从 revLog 数（dev/review.md）。
  var _oldRev=(state.reviews && typeof state.reviews==="object") ? state.reviews : {}, _w2, _rr;
  if(!state.revLog || typeof state.revLog!=="object"){   // 更老的存档没有 revLog：按 reviews 补一份（键是确定的，多台设备各补一份也不会重复计数）
    state.revLog={};
    for(_w2 in _oldRev){ _rr=_oldRev[_w2];
      if(_rr && _rr.n>0 && !_rr.f && _rr.t>0) state.revLog[_w2+"|"+dayKey(new Date(_rr.t))]={v:1,t:_rr.t}; }
    for(_w2 in state.revMarks) state.revLog[_w2+"|"+dayKey(new Date(state.revMarks[_w2]))]={v:1,t:state.revMarks[_w2]};
  }
  if(!state.revResets || typeof state.revResets!=="object"){
    state.revResets={};
    for(_w2 in _oldRev){ _rr=_oldRev[_w2]; if(_rr && _rr.f && _rr.t>0) state.revResets[_w2]=_rr.t; }   // 旧的 f=1：t 就是清零时间
  }
  if(!state.masters || typeof state.masters!=="object"){
    // 以前标熟练是把 n 直接写成 reviewPass。正常通过一次 n+1、也记一天 revLog；
    // n 比 revLog 里划掉过的天数还多 = 当时是标熟练一步跳上去的。不看 t：先点划、后长按的词，t 是更早的点划时间。
    state.masters={};
    var _days={};
    for(var _k in state.revLog) if(state.revLog[_k] && state.revLog[_k].v===1){
      _w2=_k.slice(0,_k.lastIndexOf("|")); _days[_w2]=(_days[_w2]||0)+1; }
    for(_w2 in _oldRev){ _rr=_oldRev[_w2];
      if(_rr && !_rr.f && _rr.n>(_days[_w2]||0)) state.masters[_w2]={v:1,t:_rr.t}; }
    for(_w2 in (state.revMaster||{})) if(own(state.revMarks,_w2)) state.masters[_w2]={v:1,t:state.revMarks[_w2]};   // 本轮已长按、还没「重置」的
  }
  delete state.reviews; delete state.revMaster;
  if(!(state.reviewDays>=0)) state.reviewDays=7;
  if(!(state.reviewPass>=1)) state.reviewPass=2;
  if(typeof state.reviewFailReset!=="boolean") state.reviewFailReset=true;
  var _newDevice=!state.deviceId;
  if(_newDevice) state.deviceId=Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4);
  // 身份键 rank -> 单词（dev/sync.md）：划线/解锁跟着词走，词表重排或换六级都不会对错词。
  // 翻译只用冻结的 LEGACY_V1，不用当前 DATA。迁移前把原始存档整份另存一份，永不覆盖。
  var LEGACY_V1 = window.LEGACY_V1 || [];
  function legacyWord(rank){ return /^\d+$/.test(String(rank)) ? LEGACY_V1[+rank-1] : undefined; }
  var _keysMigrated=state.keysV!==2;
  if(_keysMigrated){
    try{ if(!localStorage.getItem(LS+"_backup_rankkeys")) localStorage.setItem(LS+"_backup_rankkeys", localStorage.getItem(LS)||"{}"); }catch(e){}
    var _m={}, _rv={}, _k, _w;
    for(_k in state.marks){ _w=legacyWord(_k)||_k;
      if(!_m[_w] || state.marks[_k].t>_m[_w].t) _m[_w]=state.marks[_k]; }
    for(_k in state.revealed){ _w=legacyWord(_k)||_k; _rv[_w]=1; }
    state.marks=_m; state.revealed=_rv; state.keysV=2;
  }
  function own(o,k){ return Object.prototype.hasOwnProperty.call(o,k); }
  if(typeof state.themeColor!=="string") state.themeColor="";
  if(!Array.isArray(state.customAccents)) state.customAccents=[];
  if(!Array.isArray(state.counters)) state.counters=[];
  // skip slider reference changed 314 -> 100ms; clamp old out-of-range values
  if(!(state.skipMs>=0 && state.skipMs<=100)) state.skipMs=40;
  if(!(state.longPressMs>=300 && state.longPressMs<=750)) state.longPressMs=300;
  // active-pool defaults / sanity (threshold must leave room for at least one advance)
  // migrate the old per-round roster {pool:[ranks]} -> a single rank ceiling
  var _poolMigrated=false;
  if(Array.isArray(state.pool)){
    if(state.pool.length) state.poolMax=Math.max(state.poolMax||0, Math.max.apply(null,state.pool));
    delete state.pool; _poolMigrated=true;         // 存盘一次，否则旧数组会一直留在 localStorage 里
  }
  if(!(state.poolMax>=0)) state.poolMax=0;
  if(!(state.poolSize>=1)) state.poolSize=100;
  if(!(state.poolLow>=1)) state.poolLow=45;       // 0 would advance by 0 forever
  if(state.poolLow>=state.poolSize) state.poolLow=state.poolSize-1;
  // 旧词表的序号仅用于找回单词。按新排序重建背诵范围，保留本轮复习顺序。
  var bookOrder=DATA.map(function(e){ return e.word; });
  var orderChanged=JSON.stringify(state.bookOrder||LEGACY_V1)!==JSON.stringify(bookOrder);
  if(orderChanged){
    var oldOrder=state.bookOrder||LEGACY_V1;
    var newRanks=new Map(DATA.map(function(e){ return [e.word,e.rank]; }));
    function remap(r){ return newRanks.get(oldOrder[r-1]); }
    ["anchor","browseAnchor","revAnchor"].forEach(function(k){ state[k]=remap(state[k])||1; });
    if(Array.isArray(state.revList)) state.revList=state.revList.map(remap).filter(Boolean);
    state.list=null;
    state.bookOrder=bookOrder;
  }
  if(orderChanged || _poolMigrated || _keysMigrated || _newDevice) save();
  function save(){ localStorage.setItem(LS, JSON.stringify(state)); }
  function marked(word){ var m=own(state.marks,word)&&state.marks[word]; return !!(m && m.v===1); }
