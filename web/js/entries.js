  var pagesEl=document.getElementById("pages"),
      measEl=document.getElementById("measure"),
      pagenoEl=document.getElementById("pageno");

  function esc(s){ return (s||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"); }
  // example is "英文（中文）" mixed; split at the first (（ paren into english / translation parts
  function exEnglish(s){ s=s||""; var i=s.search(/[（(]/); return (i<0?s:s.slice(0,i)).trim(); }
  function exTrans(s){ s=s||""; var i=s.search(/[（(]/); return i<0?"":s.slice(i).trim(); }

  // running-total milestones: rank -> count to show on that entry's divider. Recomputed each
  // paginate() from the current visible list; a divider shows if its 1-based position is a
  // multiple of ANY configured interval ("数当前显示的词"). Empty map when no intervals set.
  var milestoneAt={};
  function computeMilestones(list){
    milestoneAt={};
    var ivs=(state.counters||[]).filter(function(n){ return n>0; });
    if(!ivs.length) return;
    for(var i=0;i<list.length;i++){ var pos=i+1;
      if(ivs.some(function(n){ return pos%n===0; })) milestoneAt[list[i].rank]=pos;
    }
  }

  // look = 搜索结果：总显示序号、不遮蔽、总带例句、没有累计小标，右上角多一个「定位」。
  // 「全部词表」(browseAll) 同样显示序号、不遮蔽、无累计小标，例句跟随「显示例句」设置。
  // 复习页 (reviewing)：词表是 state.revList，序号显示复习顺序 revPos，划线显示/写入的是本轮的 revMarks。
  var browseAll=false, reviewing=false, revPos={};
  function revMarked(word){ return own(state.revMarks,word); }
  function revEntry(el){ return reviewing && !browseAll && pagesEl.contains(el); }   // 这条是复习页上的那份
  function entryMarked(el){ return revEntry(el) ? revMarked(el.dataset.word) : marked(el.dataset.word); }
  function entryHTML(e, look){
    var plain=look||browseAll, rv=!plain&&reviewing;
    var h='<div class="entry'+((rv?revMarked(e.word):marked(e.word))?" marked":"")+(rv&&isMaster(e.word)?" master":"")+'" data-rank="'+e.rank+'" data-word="'+esc(e.word)+'">';
    // 乱序词表不显示序号（空的 .num 仍留着：划线横线和左侧空白的划词热区照旧）
    h+='<div class="headline"><span class="num" data-act="mark">'+(rv?revPos[e.rank]+'.</span> ':state.listShuffled&&!plain?'</span>':e.rank+'.</span> ')
      +'<span class="hw" data-act="syl" data-orig="'+esc(e.display||e.word)+'" data-syl="'+esc(e.syl||e.display||e.word)+'">'+esc(e.display||e.word)+'</span>';
    if(look) h+=inList(e.rank) ? '<span class="sjump" data-act="jump">定位 ›</span>'
                               : '<span class="sjump off" data-act="none">不在当前词表</span>';
    h+='</div>';
    // self-test masking; an unlocked card (state.revealed) stays unlocked across re-renders
    // and relaunches — only 重置 re-covers everything.
    var st=!plain && state.selftest && !own(state.revealed,e.word), m=st?' mask':"", ma=st?' data-act="reveal"':"";
    if(e.uk||e.us) h+='<div class="ipa">英[/'+esc(e.uk)+'/]&nbsp; 美[/'+esc(e.us)+'/]</div>';
    if(e.def) h+='<div class="def'+m+'"'+ma+'>'+esc(e.def)+'</div>';
    // 核心意象卡（多义小词：一个画面串起各义项；自测里同样遮蔽）
    if(e.core){
      h+='<div class="core'+m+'"'+ma+'><div class="p">核心 <span class="txt">'+esc(e.core.image)+'</span></div>'
        +'<div class="sum">▸ '+esc(e.core.derive)+'</div></div>';
    }
    // 词根词缀卡（在例句之上；自测里也一起遮蔽）
    if(e.root && e.root.parts && e.root.parts.length){
      h+='<div class="root'+m+'"'+ma+'>';
      e.root.parts.forEach(function(p){
        h+='<div class="p">'+esc(p.type)+' <span class="txt">'+esc(p.text)+'</span> = '+esc(p.meaning)+'</div>';
      });
      if(e.root.summary) h+='<div class="sum">▸ '+esc(e.root.summary)+'</div>';
      h+='</div>';
    }
    // 常见短语行（真题出现 ≥3 次，最多 5 条；在核心卡/词根卡之后；自测里随释义一起遮蔽）
    if(e.phr && e.phr.length){
      h+='<div class="phr'+m+'"'+ma+'>短语 '+e.phr.map(function(p){
        return '<span class="txt">'+esc(p.p)+'</span> '+esc(p.zh);
      }).join("；")+'</div>';
    }
    // 例句放在词根下面；英文常显，中文翻译在自测+子项开时随卡片一起遮蔽/解锁
    if(e.ex && (state.showEx||look)){
      var en=exEnglish(e.ex), tr=exTrans(e.ex), maskTr=st&&state.maskExTrans&&tr;
      h+='<div class="ex" data-act="ex">'+esc(e.ex_label||"例句")+'：'+esc(en);
      if(tr) h+=(en?" ":"")+'<span class="extrans'+(maskTr?" mask":"")+'"'+(maskTr?' data-act="reveal"':"")+'>'+esc(tr)+'</span>';
      h+='</div>';
    }
    if(!plain && milestoneAt[e.rank]) h+='<div class="milestone">累计 '+milestoneAt[e.rank]+' 词</div>';
    return h+'</div>';
  }

  function applyLayout(){
    var gap=Math.round(10+state.spacing*28), padh=Math.round(6+state.spacing*20);
    var r=document.documentElement.style;
    r.setProperty("--fs", state.fontScale);
    r.setProperty("--gap", gap+"px");
    r.setProperty("--padh", padh+"px");
    return {gap:gap, padh:padh};
  }

  // ---- measured pagination (fills a column top-to-bottom like the PDF) ----
  var pages=[], colW=300, colCount=2, layW=0, layH=0;   // layW/layH: the size the current layout was built for
  // marked words are filtered out ONLY here, and visible() is read ONLY by buildList() (重置) —
  // so "去掉已划掉" / 状态池 / 乱序 take effect on the next 重置,
  // and marking a word while reading never makes the page reflow under your finger.
  function visible(){
    if(state.poolMode) return DATA.filter(function(e){ return e.rank<=state.poolMax && !marked(e.word); });
    return state.removeMarked ? DATA.filter(function(e){ return !marked(e.word); }) : DATA;
  }
  // The page content is a frozen snapshot state.list (ranks in display order). Only 重置 calls
  // buildList(); paginate() merely lays that same list out again (font / columns / rotation…),
  // so nothing else can change which words are shown, their order, or re-cover masks.
  // 池内乱序: the ceiling still advances by rank (new words enter in order), then the whole
  // pool is Fisher–Yates shuffled.
  var byRank={};
  DATA.forEach(function(e){ byRank[e.rank]=e; });
  function buildList(){
    ensurePool();
    var r=visible().map(function(e){ return e.rank; });
    var sh=!!(state.poolMode && state.shuffle);
    if(sh)
      for(var i=r.length-1;i>0;i--){ var j=Math.floor(Math.random()*(i+1)), t=r[i]; r[i]=r[j]; r[j]=t; }
    state.list=r; state.listShuffled=sh; save();      // listShuffled: 冻结时是否乱序（乱序不显示序号）
  }
  function listEntries(){
    if(browseAll) return DATA;                        // 全部词表：全库按序号，与冻结的背诵词表无关
    if(reviewing){
      var rl=(state.revList||[]).map(function(r){ return byRank[r]; }).filter(Boolean);
      revPos={}; rl.forEach(function(e,i){ revPos[e.rank]=i+1; });
      return rl;
    }
    return (state.list||[]).map(function(r){ return byRank[r]; }).filter(Boolean);
  }
  function inList(rank){ return (state.list||[]).indexOf(rank)>=0; }
