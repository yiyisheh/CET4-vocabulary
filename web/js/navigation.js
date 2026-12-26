  // ---- 层叠导航：每打开一层就压栈；返回（「‹ 返回」按钮 / 安卓返回键 / 返回手势）= 收起最上面那层 ----
  // 主菜单是底（栈空）。每层只管「收起自己」，收起后露出哪一层由栈决定，不用写死谁是谁的上一级
  // （同一个搜索页可能盖在主菜单上，也可能盖在背诵页上）。新加的页用 nav.open 打开，返回键就自动管到它。
  // close(unwinding)：unwinding=true 表示下面的层也在同一次操作里一起收（如顶栏「菜单」一路退到底），可省掉重排。
  // 浏览器历史只垫一条：栈不空就垫着，按返回键弹掉它 → popstate → 收起一层，栈还不空就再垫；
  // 栈退空时把垫着的那条悄悄退掉（ignore 吞掉这次 popstate），所以在主菜单按返回才是真的离开网页。
  var nav=(function(){
    var stack=[], pushed=!!(history.state && history.state.cet4), ignore=0, syncTO=null;
    function find(id){ for(var i=stack.length-1;i>=0;i--) if(stack[i].id===id) return i; return -1; }
    function closeFrom(i){ while(stack.length>i){ var L=stack.pop(); L.close(stack.length>i); } }
    function sync(){                                   // 同一次操作里先退空再打开（如「定位」）不该动历史，所以推迟到操作结束
      clearTimeout(syncTO); syncTO=setTimeout(function(){
        if(ignore) return;                             // 上一次 history.back() 还没落地，等它的 popstate
        if(stack.length && !pushed){ history.pushState({cet4:1}, ""); pushed=true; }
        else if(!stack.length && pushed){ pushed=false; ignore++; history.back(); }
      }, 0);
    }
    window.addEventListener("popstate", function(){
      if(ignore){ ignore--; sync(); return; }
      pushed=false;
      if(stack.length){ tEv("按返回键"); closeFrom(stack.length-1); setTimeout(tView, 0); }
      sync();
    });
    return {
      open:function(id, close){                         // 同一种页可以叠两层（全部词表上再开搜索），只跳过和栈顶重复的
        if(!stack.length || stack[stack.length-1].id!==id) stack.push({id:id, close:close}); sync(); },
      has:function(id){ return find(id)>=0; },
      close:function(id){ var i=find(id); if(i>=0){ closeFrom(i); sync(); } },        // 连同它上面的层
      closeAbove:function(id){ closeFrom(find(id)+1); sync(); },
      closeAll:function(){ closeFrom(0); sync(); },
      sync:sync
    };
  })();
  window.cet4Nav=nav;                                  // 更新提示弹窗在另一个 <script> 里
  function wheelOpen(){ return wheelH.style.display==="block" || wheelV.style.display==="flex"; }
  function closeWheel(){ wheelH.style.display="none"; wheelV.style.display="none"; }
  pagenoEl.addEventListener("click", function(){
    if(nav.has("wheel")) nav.close("wheel");
    else{ if(state.mode==="h") wheelH.style.display="block"; else wheelV.style.display="flex"; nav.open("wheel", closeWheel); }
    updateLabel();
  });
  // tap anywhere outside the wheel dismisses it; that first tap is swallowed so it
  // can't also mark/pronounce a word behind the popup (capture phase = before any
  // other handler, incl. the #pages click delegate and #barnav-l/r).
  document.addEventListener("click", function(e){
    if(!wheelOpen()) return;
    if(wheelH.contains(e.target) || wheelV.contains(e.target) || pagenoEl.contains(e.target)) return;
    nav.close("wheel");
    e.stopPropagation(); e.preventDefault();
  }, true);
  // bottom-bar side tap = turn one page (works in both h paging and v seamless scroll)
  function turnPage(d){ scrollToPage(currentPage()+d, true); }
  document.getElementById("barnav-l").addEventListener("click", function(){ turnPage(-1); });
  document.getElementById("barnav-r").addEventListener("click", function(){ turnPage(1); });
