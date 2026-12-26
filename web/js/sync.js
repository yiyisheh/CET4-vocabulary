  // ---- multi-device sync (Supabase REST, last-write-wins per word) ----
  // Syncs ONLY: per-word marks (LWW by timestamp) + per-word review records (LWW) + the custom-color LIST (union)
  // + study time (+ timing diagnostics when enabled).
  // NOT synced: any other setting, nor which bg color is selected.
  var SYNC={cfg:window.SYNC_CONFIG||null, code:"", status:"off", timer:null, busy:false};
  var syncStatusEl=null;
  function setSyncStatus(s){ SYNC.status=s; if(syncStatusEl){
    syncStatusEl.textContent={off:"未开启同步",connecting:"连接中…",on:"已同步 ✓",err:"连接失败（检查同步码/网络）",noconf:"未配置云端"}[s]||s; } }

  function api(path, opts){
    opts=opts||{};
    opts.headers=Object.assign({ "apikey":SYNC.cfg.key, "Authorization":"Bearer "+SYNC.cfg.key,
      "Content-Type":"application/json" }, opts.headers||{});
    return fetch(SYNC.cfg.url+"/rest/v1/"+path, opts);
  }
  function startSync(){
    if(SYNC.timer){ clearInterval(SYNC.timer); SYNC.timer=null; }
    SYNC.code=(state.syncCode||"").trim();
    if(!SYNC.code){ setSyncStatus("off"); return; }
    if(!SYNC.cfg || !SYNC.cfg.url){ setSyncStatus("noconf"); return; }
    setSyncStatus("connecting");
    reconcile();
    SYNC.timer=setInterval(reconcile, 25000);   // periodic pull while open
  }
  // 分页拉取:云端(PostgREST db-max-rows)一次最多回 N 行(本项目默认 1000),
  // 且不会提示"还有更多"。这里按“实际返回行数”翻页、直到某页为空,
  // 因此不写死 1000/500,换任何服务器都能拉全(见 dev/sync.md)。
  // 读写都走 RPC(sync_pull/sync_push),不直接碰表:anon 无表权限,列不出别人的同步码(dev/sync.md)。
  function pullAll(code, off, acc){
    return api("rpc/sync_pull", {method:"POST", body:JSON.stringify({p_code:code, p_offset:off})})
      .then(function(r){ if(!r.ok) throw new Error(r.status); return r.json(); })
      .then(function(rows){
        acc=acc.concat(rows);
        if(rows.length===0 || off>200000) return acc;   // 空页=已拉完;20万行上限防死循环
        return pullAll(code, off+rows.length, acc);      // ★按实际行数前进,不假设页大小
      });
  }
  function reconcile(){
    if(!SYNC.code || !SYNC.cfg || SYNC.busy) return;
    SYNC.busy=true;
    pullAll(SYNC.code, 0, [])
      .then(function(rows){
        // 划线两种行（dev/sync.md）：kind "w" = 按单词（新）；kind "mark" = 按旧序号（旧版设备写的，经 LEGACY_V1 翻译）。
        // 两者按单词合并取最新；本地较新时两种都写回——旧版设备只认 "mark"，双写让它们照常同步。旧行只覆盖、不删除。
        var rW={}, rL={}, rColors={}, rTime={}, rRtime={}, rLog={}, rReset={}, rMaster={}, k, w;
        function keep(map,key,row){ var t=Number(row.t); if(!own(map,key) || t>map[key].t) map[key]={v:row.v?1:0,t:t}; }
        rows.forEach(function(row){
          if(row.kind==="w") keep(rW,row.item,row);
          else if(row.kind==="mark"){ w=legacyWord(row.item); if(w) keep(rL,w,row); }
          else if(row.kind==="color") rColors[row.item]=true;
          else if(row.kind==="time") rTime[row.item]=Number(row.t);
          else if(row.kind==="rtime") rRtime[row.item]=Number(row.t);
          else if(row.kind==="rlog") keep(rLog,row.item,row);
          else if(row.kind==="master") keep(rMaster,row.item,row);
          else if(row.kind==="rreset"){ var zt=Number(row.t); if(!(rReset[row.item]>=zt)) rReset[row.item]=zt; } });
          // 旧版的 kind "rev"（存通过次数）不再读：通过次数从 rlog 数（dev/review.md）
        var changed=false, push=[], rm;
        [rW,rL].forEach(function(map){ for(k in map){ rm=map[k];
          if(!own(state.marks,k) || rm.t>state.marks[k].t){ state.marks[k]={v:rm.v,t:rm.t}; changed=true; } } });
        var legacyRank={}; LEGACY_V1.forEach(function(x,i){ legacyRank[x]=i+1; });
        for(k in state.marks){ var lm=state.marks[k];
          if(!own(rW,k) || lm.t>rW[k].t) push.push({code:SYNC.code,kind:"w",item:k,v:lm.v,t:lm.t});
          if(own(legacyRank,k) && (!own(rL,k) || lm.t>rL[k].t)) push.push({code:SYNC.code,kind:"mark",item:String(legacyRank[k]),v:lm.v,t:lm.t}); }
        // 没记住被清零：kind "rreset"，item = 单词，t = 清零时间，取最晚的
        for(k in rReset) if(!(state.revResets[k]>=rReset[k])){ state.revResets[k]=rReset[k]; changed=true; }
        for(k in state.revResets) if(!(rReset[k]>=state.revResets[k])) push.push({code:SYNC.code,kind:"rreset",item:k,v:1,t:state.revResets[k]});
        // 标熟练：kind "master"，item = 单词，v = 1 标 / 0 取消，按 t 取最新（同划线）
        for(k in rMaster) if(!own(state.masters,k) || rMaster[k].t>state.masters[k].t){ state.masters[k]=rMaster[k]; changed=true; }
        for(k in state.masters){ var lmst=state.masters[k];
          if(!own(rMaster,k) || lmst.t>rMaster[k].t) push.push({code:SYNC.code,kind:"master",item:k,v:lmst.v,t:lmst.t}); }
        for(k in rColors){ var hex="#"+k;
          if(state.customColors.indexOf(hex)<0 && !PRESETS.some(function(p){return p.c===hex;})){ state.customColors.push(hex); changed=true; } }
        state.customColors.forEach(function(hex){ var ck=hex.replace("#",""); if(!(ck in rColors)) push.push({code:SYNC.code,kind:"color",item:ck,v:1,t:Date.now()}); });
        // 复习里划掉的记录：kind "rlog"，item = "单词|日期"，v = 1 划掉 / 0 取消，按 t 取最新（同划线）
        for(k in rLog) if(!own(state.revLog,k) || rLog[k].t>state.revLog[k].t){ state.revLog[k]=rLog[k]; changed=true; }
        for(k in state.revLog){ var rl=state.revLog[k];
          if(!own(rLog,k) || rl.t>rLog[k].t) push.push({code:SYNC.code,kind:"rlog",item:k,v:rl.v,t:rl.t}); }
        // 学习时长：kind "time"，item = "设备id|日期"，t = 当天毫秒数（借用 t 列存时长，不是时间戳）。
        // 其中复习的那部分另有 kind "rtime"，格式相同。
        // 每台设备只写自己的行，所以不会互相覆盖；本机行取 max（只增不减），别的设备整份替换成云端的。
        var me=state.deviceId;
        function syncDaily(remote, kind, mineKey, othersKey){
          var others={}, tk, tp, mine=state[mineKey];
          for(tk in remote){ tp=tk.split("|"); if(tp.length!==2) continue;
            if(tp[0]===me){ if(remote[tk]>(mine[tp[1]]||0)){ mine[tp[1]]=remote[tk]; changed=true; } }
            else (others[tp[0]]=others[tp[0]]||{})[tp[1]]=remote[tk]; }
          if(JSON.stringify(others)!==JSON.stringify(state[othersKey])){ state[othersKey]=others; changed=true; }
          for(tk in mine){ var ms=Math.round(mine[tk]), ti=me+"|"+tk;
            if(!own(remote,ti) || ms>remote[ti]) push.push({code:SYNC.code,kind:kind,item:ti,v:1,t:ms}); }
        }
        syncDaily(rTime, "time", "studyMs", "studyOthers");
        syncDaily(rRtime, "rtime", "revMs", "revOthers");
        // 计时诊断：只上传已结束、还没上传过的分钟；内容写在 item 里（每分钟一行、写一次）
        var tlogSent=[];
        if(state.tlogUpload){ var curMin=minKey(Date.now()), tb;
          for(k in tlog){ tb=tlog[k]; if(k>=curMin || tb.p) continue;
            push.push({code:SYNC.code, kind:"tlog", v:1, t:Date.now(), item:me+"|"+k+"|"+
              ["c","g","s","o","t","f","h","n","L","x"].map(function(f){ var v=tb[f]||0; return f==="n"||f==="L"?v:Math.round(v/100)/10; }).join(",")});
            // 逐条操作：内容也写在 item 里，太长就切成几行（主键索引有长度上限）
            var ev=(tb.e||"").trim(), seq=0, cut;
            while(ev.length){ cut=ev.length<=600 ? ev.length : ev.lastIndexOf("\n",600); if(cut<=0) cut=Math.min(600, ev.length);
              push.push({code:SYNC.code, kind:"tev", v:1, t:Date.now(), item:me+"|"+k+"|"+(seq++)+"|"+ev.slice(0,cut)});
              ev=ev.slice(cut).trim(); }
            tlogSent.push(k); } }
        if(changed){
          save(); renderSwatches();
          if(menuEl.style.display!=="none") renderMenu();   // 菜单开着时，同步拉回的划线要反映到「已掌握」计数
          if(revMenuEl.style.display==="flex") renderReview();
          if(statsEl.style.display==="flex") renderStats();
          if(settingsEl.style.display==="none"){
            document.querySelectorAll(".entry[data-rank]").forEach(function(el){   // pages + open search results
              el.classList.toggle("marked", entryMarked(el));
            });
          }
        }
        if(push.length) return api("rpc/sync_push",
          {method:"POST", body:JSON.stringify({p_code:SYNC.code, p_rows:push})})
          .then(function(r){ if(r.ok && tlogSent.length){ tlogSent.forEach(function(k){ if(tlog[k]) tlog[k].p=1; }); tlogSave(); } });
      })
      .then(function(){ setSyncStatus("on"); })
      .catch(function(){ setSyncStatus("err"); })
      .then(function(){ SYNC.busy=false; });
  }
  var pushTO;
  function scheduleSync(){ if(!SYNC.code || !SYNC.cfg) return; clearTimeout(pushTO); pushTO=setTimeout(reconcile, 800); }
  function syncPushMark(){ scheduleSync(); }
  function syncPushColor(){ scheduleSync(); }
  document.addEventListener("visibilitychange", function(){ reconcile(); });   // 回前台拉取；切后台把刚背的时长推上去
  window.addEventListener("focus", function(){ reconcile(); });

  // sync settings UI
  var syncInput=document.getElementById("syncinput"), syncBtn=document.getElementById("syncbtn");
  syncStatusEl=document.getElementById("syncstatus");
  syncInput.value=state.syncCode||"";
  syncBtn.addEventListener("click", function(){
    var code=(syncInput.value||"").trim();
    if(code!==state.syncCode){ state.studyOthers={}; state.revOthers={}; }   // 别的设备的时长属于旧同步码，换码就清掉，等新码拉回
    state.syncCode=code; save(); startSync(); });
  setSyncStatus(state.syncCode ? "connecting" : "off");
