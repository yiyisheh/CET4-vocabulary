  function paginate(){                              // layout only: re-packs the frozen state.list
    var lay=applyLayout();
    var W=pagesEl.clientWidth, H=pagesEl.clientHeight;
    if(!W||!H) return;
    layW=W; layH=H;
    if(state.cols==="auto"){
      var target=330*state.fontScale;
      colCount=Math.max(1, Math.round((W-2*lay.padh+lay.gap)/(target+lay.gap)));
    } else colCount=+state.cols;
    colCount=Math.max(1, Math.min(6, colCount));
    colW=Math.floor((W-2*lay.padh-(colCount-1)*lay.gap)/colCount);
    var colH=H-14;
    var list=listEntries();
    computeMilestones(list);
    measEl.style.width=colW+"px";
    measEl.innerHTML=list.map(function(e){ return entryHTML(e); }).join("");
    var kids=measEl.children, hs=[];
    for(var i=0;i<kids.length;i++) hs.push(kids[i].offsetHeight);
    measEl.innerHTML="";
    var cols=[], cur=[], curH=0;
    for(var j=0;j<list.length;j++){
      var eh=hs[j]+1;
      if(cur.length && curH+eh>colH){ cols.push(cur); cur=[]; curH=0; }
      cur.push(list[j]); curH+=eh;
    }
    if(cur.length) cols.push(cur);
    pages=[];
    for(var c=0;c<cols.length;c+=colCount) pages.push(cols.slice(c,c+colCount));
    if(!pages.length) pages=[[[]]];
    render();
  }

  function render(){
    var html="";
    for(var p=0;p<pages.length;p++){
      html+='<div class="page" data-page="'+p+'">';
      for(var c=0;c<pages[p].length;c++){
        html+='<div class="col" style="width:'+colW+'px">';
        for(var k=0;k<pages[p][c].length;k++) html+=entryHTML(pages[p][c][k]);
        html+='</div>';
      }
      html+='</div>';
    }
    pagesEl.innerHTML=html;
    pagesEl.className=state.mode+(state.markStyle==="line"?" markline":"")+(state.divider?"":" nodivider");
    restoreAnchor(); prefetchCurrent();
  }

  function pageOfRank(rank){
    for(var p=0;p<pages.length;p++) for(var c=0;c<pages[p].length;c++)
      for(var k=0;k<pages[p][c].length;k++) if(pages[p][c][k].rank===rank) return p;
    return 0;
  }
  function anchorKey(){ return browseAll ? "browseAnchor" : reviewing ? "revAnchor" : "anchor"; }   // 各视图各记各的位置
  function restoreAnchor(){ var p=pageOfRank(state[anchorKey()]||1);
    requestAnimationFrame(function(){ scrollToPage(p,false); updateLabel(); }); }
  function scrollToPage(p,smooth){
    p=Math.max(0,Math.min(pages.length-1,p));
    var el=pagesEl.querySelector('.page[data-page="'+p+'"]'); if(!el) return;
    if(state.mode==="h") pagesEl.scrollTo({left:el.offsetLeft, behavior:smooth?"smooth":"auto"});
    else pagesEl.scrollTo({top:el.offsetTop, behavior:smooth?"smooth":"auto"});
  }
  function currentPage(){
    var ps=pagesEl.querySelectorAll(".page"); if(!ps.length) return 0;
    if(state.mode==="h"){ var x=pagesEl.scrollLeft+pagesEl.clientWidth/2;
      for(var i=0;i<ps.length;i++) if(ps[i].offsetLeft+ps[i].offsetWidth>=x) return i;
    }else{ var y=pagesEl.scrollTop+pagesEl.clientHeight/2;
      for(var j=0;j<ps.length;j++) if(ps[j].offsetTop+ps[j].offsetHeight>=y) return j; }
    return ps.length-1;
  }
  function firstRankOnPage(p){ return (pages[p]&&pages[p][0]&&pages[p][0][0])?pages[p][0][0].rank:state[anchorKey()]; }
  function updateLabel(){
    var cur=currentPage();
    pagenoEl.textContent=(cur+1)+" / "+pages.length;
    // 滑块是 0..1000 连续刻度；拖动中不回写，否则会跟手指打架
    if(!dragging && pages.length>1){
      var f=Math.round(cur/(pages.length-1)*1000);
      rangeH.value=rangeV.value=f;
    }
    return cur;
  }
  var scrollTO;
  pagesEl.addEventListener("scroll", function(){
    var cur=updateLabel(), key=anchorKey(); clearTimeout(scrollTO);   // key 取滚动当时的视图：160ms 内退出复习不该写进别的位置
    scrollTO=setTimeout(function(){ state[key]=firstRankOnPage(cur); save(); prefetchCurrent(); tPage(cur); }, 160);
  }, {passive:true});
