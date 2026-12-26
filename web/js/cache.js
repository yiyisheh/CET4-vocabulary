  // ---- offline-cache progress ----
  // The bar tracks the audio packs, because that IS the download: the shell is ~560KB (the SW
  // precaches it during install, effectively instantly) and the packs are the other ~36MB.
  // We read them with a streaming reader and count bytes ourselves, so the percentage and the
  // ETA are real. Nothing here re-downloads anything: it's the same fetch the app needs anyway,
  // and the result is written into the Cache API so the next launch is offline and instant.
  var cacheRow=document.getElementById("cache-row"),
      cacheSub=document.getElementById("cache-sub"),
      cacheFill=document.getElementById("cache-fill"), cacheTO=null;
  function mb(b){ return (b/1048576).toFixed(0); }
  function eta(sec){
    if(!isFinite(sec) || sec<0) return "";
    if(sec<5) return "即将完成";                    // below this the number just flickers
    if(sec<60) return "剩余约 "+Math.round(sec)+" 秒";
    var m=Math.floor(sec/60), s=Math.round(sec%60);
    return "剩余约 "+m+" 分"+(s?" "+s+" 秒":"");
  }
  function setCache(pct, txt, done){
    if(cacheFill) cacheFill.style.width=Math.max(0,Math.min(100,pct))+"%";
    if(cacheSub) cacheSub.textContent=txt;
    if(cacheRow) cacheRow.classList.toggle("done", !!done);
  }
  function updateCacheUI(){
    clearTimeout(cacheTO);
    if(!AIDX){                                       // single-file build: everything is already inside
      setCache(100, "单文件离线版，音频已内嵌 ✓", true); return;
    }
    if(packState.failed){
      setCache(0, "音频下载失败，重新联网后会自动重试", false); return;
    }
    if(packState.done){
      setCache(100, "已缓存，可离线使用 ✓（约 "+mb(packState.total)+" MB 音频）", true); return;
    }
    var got=packState.got, tot=packState.total, ms=Date.now()-packState.t0;
    var rest = (ms>400 && got>0 && tot>got) ? eta((tot-got)/(got/ms)/1000) : "";
    var pct = tot ? Math.min(99, Math.round(got/tot*100)) : 0;
    setCache(pct, "音频下载中… "+pct+"%（"+mb(got)+" / "+mb(tot)+" MB"+(rest?" · "+rest:"")+"）"
                  + (packState.offline?"　离线中，稍后重试":""), false);
    if(settingsEl && settingsEl.style.display!=="none") cacheTO=setTimeout(updateCacheUI, 500);
  }

  // ---- audio packs: stream, count, cache (hosted build only) ----
  // Reading the body through a reader is what makes the progress real; the assembled bytes go
  // straight into the same Cache API bucket the service worker uses, so a relaunch is offline.
  var packState={total:0, got:0, t0:Date.now(), done:false, failed:false, offline:false};
  function paint(){ if(settingsEl && settingsEl.style.display!=="none") updateCacheUI(); }
  function fetchPack(which){
    var meta=AIDX[which], url=meta.file;
    var cached = ("caches" in window) ? caches.match(url).catch(function(){ return null; })
                                      : Promise.resolve(null);
    // A pack is only itself if it is exactly the length the index says. Offline, the service
    // worker used to answer an uncached pack with the HTML shell (200 text/html); accepting that
    // would cache HTML under the pack URL and mute the app for good. Length is the cheap guard:
    // wrong or truncated bodies throw, which lands in the retry path instead of the cache.
    function check(buf){
      if(!buf || buf.byteLength !== meta.bytes) throw new Error("pack "+which+" bad body");
      return buf;
    }
    return cached.then(function(hit){
      if(hit) return hit.arrayBuffer().then(function(b){
        if(b.byteLength !== meta.bytes){                 // poisoned/partial entry: drop and refetch
          if("caches" in window) caches.open(window.CACHE_NAME).then(function(c){ c.delete(url); }).catch(function(){});
          return null;
        }
        packState.got+=meta.bytes; paint(); return b;
      });
      return null;
    }).then(function(b){
      if(b) return b;
      return fetch(url).then(function(res){
        if(!res.ok) throw new Error("pack "+res.status);
        if(!res.body) return res.arrayBuffer();      // no streams (old Safari): works, just no bar
        var reader=res.body.getReader(), chunks=[], n=0, last=0;
        return (function pump(){
          return reader.read().then(function(r){
            if(r.done){
              var out=new Uint8Array(n), p=0;
              for(var i=0;i<chunks.length;i++){ out.set(chunks[i], p); p+=chunks[i].length; }
              return out.buffer;
            }
            chunks.push(r.value); n+=r.value.length; packState.got+=r.value.length;
            var now=Date.now(); if(now-last>150){ last=now; paint(); }   // throttle: chunks >> frames
            return pump();
          });
        })();
      }).then(check).then(function(buf){
        if("caches" in window){                       // best-effort: a full quota shouldn't break playback
          caches.open(window.CACHE_NAME).then(function(c){ return c.put(url, new Response(buf)); })
            .catch(function(){});
        }
        return buf;
      });
    });
  }
  function loadPacks(){
    if(!AIDX) return;
    packState.total = AIDX.us.bytes + AIDX.ex.bytes;
    packState.t0 = Date.now();
    // us first: tapping a word is the common case, example sentences can land a moment later.
    fetchPack("us").then(function(b){ packs.us=b; return fetchPack("ex"); })
      .then(function(b){ packs.ex=b; packState.done=true; paint(); })
      .catch(function(){
        packState.failed=true; packState.offline=!navigator.onLine; paint();
        window.addEventListener("online", function once(){    // retry when the network comes back
          window.removeEventListener("online", once);
          packState.failed=false; packState.got=0; loadPacks();
        });
      });
  }

  var rzTO;
  window.addEventListener("resize", function(){ clearTimeout(rzTO); rzTO=setTimeout(function(){
    if(settingsEl.style.display!=="none" || menuEl.style.display!=="none") return;
    // iOS/iPadOS fires resize on every background→foreground switch WITHOUT any real size change
    // (app-switcher snapshots etc.); re-paginating there re-covered masks and dropped marked words.
    // Only a real size change (rotation, split-view) justifies a rebuild.
    if(pagesEl.clientWidth===layW && pagesEl.clientHeight===layH) return;
    paginate();
  }, 200); });
