  // PWA: register service worker (offline + durable storage once added to home screen).
  // Silently ignored when opened as a local file:// (no origin).
  if("serviceWorker" in navigator && location.protocol.indexOf("http")===0){
    window.addEventListener("load", function(){ navigator.serviceWorker.register("sw.js").catch(function(){}); });
    // Reload once when a new SW takes control. A waiting SW now only takes control after the USER
    // confirms the update (we postMessage SKIP_WAITING; the SW no longer skipWaiting()s on its own —
    // see sw.js), so this reload is the user-initiated update applying, never an automatic one.
    // hadController MUST be sampled here, at load: by the time controllerchange fires the controller
    // has ALREADY been swapped in, so testing it inside the handler always passes. No prior
    // controller = first install, where the page already IS the version just cached — don't reload.
    var hadController = !!navigator.serviceWorker.controller, reloaded=false;
    navigator.serviceWorker.addEventListener("controllerchange", function(){
      if(!hadController || reloaded) return; reloaded=true; location.reload();
    });
  }

  // ---- version readout + MANUAL update (never automatic) ----
  // Version = the content hash baked into BUILD_INFO (same value as the sw cache name), so what's
  // shown here is exactly what determines whether an update exists. Timestamp = build time.
  //
  // The app does NOT auto-update. A new build installs as a WAITING service worker and sits there;
  // the running page keeps its old version until the user says so. When a waiting SW is detected we:
  //   - flip the button to "检测到新版本" (amber), and
  //   - pop the confirm dialog once — its 「不再提示」 checkbox is CHECKED by default, so simply
  //     closing it means "stop nagging" (the button stays as the manual entry point).
  // Applying the update first runs a connectivity check; if the network is unreachable we show an
  // error and abort (no reload). Only on success do we postMessage SKIP_WAITING → the SW takes
  // control → the controllerchange handler above reloads into the new version.
  (function(){
    var verSub=document.getElementById("ver-sub"), updBtn=document.getElementById("btn-update");
    var modal=document.getElementById("umodal"), umStatus=document.getElementById("um-status"),
        umNo=document.getElementById("um-noremind"), umNow=document.getElementById("um-now"),
        umLater=document.getElementById("um-later");
    if(!verSub||!updBtn) return;
    var BI=window.BUILD_INFO||{};
    var SNOOZE_KEY="cet4_upd_snooze";   // set when the user dismisses the dialog with 「不再提示」 ticked
    function snoozed(){ try{ return localStorage.getItem(SNOOZE_KEY)==="1"; }catch(e){ return false; } }
    function setSnooze(v){ try{ v?localStorage.setItem(SNOOZE_KEY,"1"):localStorage.removeItem(SNOOZE_KEY); }catch(e){} }
    function setVer(extra){
      // BI.v / BI.t are build-injected (hex hash + timestamp), safe to drop into innerHTML.
      // extra (状态提示) goes on its OWN line — no trailing "·" dangling at the end of the version line.
      var s="当前 "+(BI.v||"—")+(BI.t?" · "+BI.t:"");
      verSub.innerHTML = extra ? s+"<br>"+extra : s;
    }
    setVer();
    var swSupported=("serviceWorker" in navigator) && location.protocol.indexOf("http")===0;
    if(!swSupported){ updBtn.disabled=true; updBtn.textContent="离线单文件"; return; }

    var waitingSW=null;   // the installed-but-waiting worker, once we find one

    // Reachability probe: ask the network (never the cache) for sw.js. cache:"no-store" + a cache-
    // busting query means the SW's fetch handler falls through to a real fetch() (§sw.js), so this
    // resolves only when the origin is actually reachable and rejects when offline.
    function reachable(){
      return fetch("sw.js?ping="+Date.now(), {cache:"no-store"})
        .then(function(){ return true; }).catch(function(){ return false; });
    }

    // Called when a waiting SW appears (new version downloaded, ready but not applied).
    function onUpdateReady(sw){
      waitingSW=sw;
      updBtn.disabled=false;
      updBtn.textContent="检测到新版本";
      updBtn.classList.add("hasupd");
      setVer("已就绪，点按钮更新");
      if(!snoozed()) openModal();     // pop once unless the user asked us not to
    }
    function hideModal(){ modal.classList.remove("show"); }
    function openModal(){ if(modal){ umNo.checked=true; umStatus.textContent=""; umStatus.classList.remove("err"); modal.classList.add("show");
      if(window.cet4Nav) cet4Nav.open("modal", hideModal); } }          // 返回键也能关掉它
    function closeModal(){ if(!modal) return; if(window.cet4Nav) cet4Nav.close("modal"); hideModal(); }

    // Apply the pending update: connectivity check → tell the waiting SW to take over → reload
    // (via controllerchange). Aborts with an error if the network is unreachable.
    function applyUpdate(){
      if(!waitingSW){ closeModal(); return; }
      umStatus.classList.remove("err"); umStatus.textContent="正在检查连接…";
      umNow.disabled=true; umLater.disabled=true;
      reachable().then(function(ok){
        if(!ok){
          umStatus.classList.add("err");
          umStatus.textContent="连接失败，已中止更新。请检查网络后重试。";
          umNow.disabled=false; umLater.disabled=false;
          return;
        }
        umStatus.textContent="正在更新，即将重新加载…";
        setSnooze(false);                       // updating clears the snooze so future versions prompt again
        waitingSW.postMessage({type:"SKIP_WAITING"});   // → activate → controllerchange → reload
      });
    }

    if(umNow) umNow.addEventListener("click", applyUpdate);
    if(umLater) umLater.addEventListener("click", function(){ setSnooze(umNo.checked); closeModal(); });

    // Button: if an update is already waiting it re-opens the confirm dialog; otherwise it does a
    // manual check (re-fetch sw.js). Detection needs the network too, so a failed check reports it.
    updBtn.addEventListener("click", function(){
      if(waitingSW){ openModal(); return; }
      updBtn.disabled=true; updBtn.textContent="检查中…"; setVer("正在检查更新…");
      function reset(){ updBtn.disabled=false; updBtn.textContent="检查更新"; }
      navigator.serviceWorker.getRegistration().then(function(reg){
        if(!reg){ setVer("尚未注册离线更新（请稍后重试）"); reset(); return; }
        watch(reg);
        reg.update().then(function(){
          // Give updatefound/statechange a beat to surface a waiting worker; if none, we're current.
          setTimeout(function(){ if(!waitingSW){ setVer("已是最新版本 ✓"); reset(); } }, 1600);
        }).catch(function(){ setVer("检查失败，请检查网络后重试"); reset(); });
      }).catch(function(){ setVer("检查失败，请检查网络后重试"); reset(); });
    });

    // Watch a registration for a worker reaching the "installed while a controller exists" state —
    // that is precisely "new version downloaded, waiting to be applied". Covers both the already-
    // waiting case (page opened after the SW installed) and a fresh install found later.
    function watch(reg){
      if(reg.waiting && navigator.serviceWorker.controller){ onUpdateReady(reg.waiting); return; }
      reg.addEventListener("updatefound", function(){
        var sw=reg.installing; if(!sw) return;
        sw.addEventListener("statechange", function(){
          if(sw.state==="installed" && navigator.serviceWorker.controller) onUpdateReady(sw);
        });
      });
    }
    navigator.serviceWorker.getRegistration().then(function(reg){ if(reg) watch(reg); });
  })();
