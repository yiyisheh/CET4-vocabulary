  // ---- audio source: inline base64 (single-file build) OR binary packs (hosted build) ----
  // Both end at the same place: an ArrayBuffer of raw mp3 bytes handed to decodeAudioData.
  // Single-file: everything is inline, available immediately, no network ever.
  // Hosted: the shell (~560KB incl. all text) loads first so you can read at once, and the two
  // audio packs stream in behind it. base64 is dropped there — it only existed to fit inside
  // HTML and cost a flat +33% (it is a lossless byte<->text mapping, never a quality question).
  var AIDX = window.AUDIO_INDEX || null;           // null => single-file build
  var packs = {};                                  // "us"/"ex" -> ArrayBuffer once downloaded
  var audioMaps={};                                // single-file only: accent -> {word: base64}
  function audioMap(acc){
    if(!audioMaps[acc]){
      var el=document.getElementById("audio-"+acc);
      try{ audioMaps[acc]= el && el.textContent.trim() ? JSON.parse(el.textContent) : {}; }
      catch(e){ audioMaps[acc]={}; }
    }
    return audioMaps[acc];
  }
  function b64ToBytes(b64){                       // base64 -> ArrayBuffer (offline, no fetch)
    var s=atob(b64), n=s.length, u=new Uint8Array(n);
    for(var i=0;i<n;i++) u[i]=s.charCodeAt(i);
    return u.buffer;
  }
  // The ONE place that answers "give me the mp3 bytes for this clip" (null = not available yet).
  function clipBytes(which, key){
    if(AIDX){
      var meta=AIDX[which], buf=packs[which];
      var ent = meta && meta.index[key];
      return (buf && ent) ? buf.slice(ent[0], ent[0]+ent[1]) : null;   // pack still downloading
    }
    var b = (which==="us") ? audioMap(state.accent)[key] : exMap()[key];
    return b ? b64ToBytes(b) : null;
  }
  function youdaoUrl(w){ return "https://dict.youdao.com/dictvoice?type="+(state.accent==="uk"?1:2)+"&audio="+encodeURIComponent(w); }

  // ---- audio: Web Audio DECODE + <audio> element OUTPUT, sample-accurate vs each clip's onset ----
  // Why not <audio>.currentTime on the MP3: seeking mid-way into an MP3 is unreliable — the seek
  // snaps to ~24ms frame boundaries (imprecise) AND the frame right after the seek decodes wrong
  // (MP3's bit-reservoir needs prior-frame context). Either eats soft onsets. So we decode the
  // WHOLE clip to PCM once (full context, no seek) and cut at an exact sample.
  //
  // Why not AudioBufferSourceNode for OUTPUT: on iOS/iPadOS, Web Audio output obeys the silent
  // switch / audio-session policy and can be muted while the graph keeps "playing" (context
  // running, playhead moving, no sound — exactly what iPad showed). <audio> elements are exempt.
  // So: decodeAudioData (silent, always allowed) -> detectOnset on the PCM -> slice at the exact
  // sample -> re-encode that slice as a WAV blob -> play it via a shared <audio>. WAV needs no
  // seek at all (the file starts where playback should), so the no-clipping property holds.
  //
  // The Youdao source has wildly uneven leading silence (~314ms up to ~1000ms), so a FIXED skip
  // leaves a long dead gap before the word on many clips. Instead we DETECT each clip's true
  // onset on the decoded PCM (sustained-RMS above the per-clip noise floor — ignores lone blips,
  // catches quiet fricatives) and start `lead` ms before it, where lead = 100 - skipMs (default
  // skip 40 => uniform 60ms lead). This normalizes every word to the same snappy lead-in.
  // (UK accent removed — US-only now to keep the page light enough for iPad WebKit.)
  var actx=null, abufCache={}, abufOrder=[];        // cache: key -> {buf, onset(sec), url, urlKey}
  var ABUF_MAX=48;                                 // cap decoded-buffer cache (~5MB)
  function audioCtx(){
    if(!actx){ var C=window.AudioContext||window.webkitAudioContext; if(C){ try{ actx=new C(); }catch(e){} } }
    if(actx && actx.state==="suspended"){ try{ actx.resume(); }catch(e){} }   // iOS: unlock within the tap gesture
    return actx;
  }
  function detectOnset(buf){                        // first sustained audible sample (sec)
    var a=buf.getChannelData(0), sr=buf.sampleRate;
    var win=Math.max(1,(sr*0.012)|0), hop=Math.max(1,(sr*0.002)|0);
    if(a.length<=win) return 0;
    var ps=new Float64Array(a.length+1), i, st;
    for(i=0;i<a.length;i++) ps[i+1]=ps[i]+a[i]*a[i];
    var n=((a.length-win)/hop)|0; if(n<=0) return 0;
    var rms=new Float64Array(n);
    for(i=0;i<n;i++){ st=i*hop; rms[i]=Math.sqrt((ps[st+win]-ps[st])/win); }
    var sorted=Float64Array.prototype.slice.call(rms).sort();
    var floor=sorted[(n*0.15)|0]||0, thr=Math.max(floor*2.5, 0.0009);
    var need=5, run=0;                              // 5 windows x 2ms hop = 10ms sustained -> rejects blips
    for(i=0;i<n;i++){
      if(rms[i]>thr){ if(++run>=need) return Math.max(0, (i-need+1)*hop - sr*0.004)/sr; }
      else run=0;
    }
    return 0;
  }
  // loudness normalization: linear factor for one clip (1 = as is; no table / no entry -> as is)
  var AGAIN=window.AUDIO_GAIN||null;
  function clipGain(which, key){
    var db=AGAIN && AGAIN[which] ? AGAIN[which][key] : undefined;
    return typeof db==="number" ? Math.pow(10, db/20) : 1;
  }
  function pcmToWav(a, sr, s0, preSec, gain){        // Float32 channel from sample s0 -> 16-bit mono WAV blob, `preSec` of silence prepended, samples × gain
    var n=a.length-s0; if(n<0) n=0;
    var preN=Math.round((preSec||0)*sr), N=preN+n;
    var dv=new DataView(new ArrayBuffer(44+N*2));
    function wstr(o,s){ for(var i=0;i<s.length;i++) dv.setUint8(o+i, s.charCodeAt(i)); }
    wstr(0,"RIFF"); dv.setUint32(4,36+N*2,true); wstr(8,"WAVEfmt ");
    dv.setUint32(16,16,true); dv.setUint16(20,1,true); dv.setUint16(22,1,true);
    dv.setUint32(24,sr,true); dv.setUint32(28,sr*2,true); dv.setUint16(32,2,true); dv.setUint16(34,16,true);
    wstr(36,"data"); dv.setUint32(40,N*2,true);
    var g=gain||1;
    for(var i=0,o=44+preN*2,v;i<n;i++){ v=a[s0+i]*g; v=v<-1?-1:v>1?1:v; dv.setInt16(o+i*2, v<0?v*0x8000:v*0x7FFF, true); }
    return new Blob([dv.buffer],{type:"audio/wav"});
  }
  var player=null, mediaUnlocked=false;
  function mediaEl(){ if(!player){ player=new Audio(); player.preload="auto"; } return player; }
  function mediaUnlock(){                            // call synchronously inside the tap: a play() within the
    if(mediaUnlocked) return; mediaUnlocked=true;    // gesture unlocks the element, so the play() after the
    var p=mediaEl();                                 // async decode is allowed too (iOS gesture requirement)
    p.src=URL.createObjectURL(pcmToWav(new Float32Array(220),22050,0,0));
    p.play().catch(function(){});
  }
  function dropUrl(en){ if(en&&en.url){ try{ URL.revokeObjectURL(en.url); }catch(e){} en.url=null; } }
  function playClip(en, off, preSec, label){         // shared output path for words & sentences
    var p=mediaEl(); try{ p.pause(); }catch(e){}     // cut off anything still playing
    var sr=en.buf.sampleRate, s0=Math.round(off*sr), key=s0+"|"+Math.round((preSec||0)*1000);
    if(en.url && en.urlKey!==key) dropUrl(en);       // cut point moved (skipMs/exDelay changed) -> re-slice
    if(!en.url){ en.url=URL.createObjectURL(pcmToWav(en.buf.getChannelData(0), sr, s0, preSec, en.gain)); en.urlKey=key; }
    p.src=en.url;
    p.play().catch(function(){});
    if(state.dev) devShow(en.buf, off, preSec||0, label, en.onset);
  }
  function playEntry(en, w){
    var lead=(100-(state.skipMs||0))/1000; if(lead<0) lead=0;   // lead-in normalized to 100ms; skipMs(0..100) read live; higher = less lead
    var off=en.onset-lead; if(off<0) off=0;
    if(!(off < en.buf.duration-0.05)) off=0;        // guard: never start past (near) the end
    playClip(en, off, 0, w);
  }
  var htmlFallback=null;
  function speakHtml(w){                             // fallback: non-embedded word, or no Web Audio
    if(!htmlFallback){ htmlFallback=new Audio(); }
    htmlFallback.src = youdaoUrl(w);
    htmlFallback.play().catch(function(){});
  }
  function prefetchCurrent(){}                       // no-op: decode happens lazily on first tap
  function speak(w){
    var key=state.accent+"|"+w, hit=abufCache[key];
    if(hit){ mediaUnlock(); playEntry(hit, w); return; }
    var b=clipBytes("us", w), ctx=b?audioCtx():null;
    // No bytes yet (pack still streaming) or no Web Audio: fall back to the Youdao URL, which
    // needs network — that's the honest behaviour before the offline pack has landed.
    if(!ctx || !b){ speakHtml(w); return; }
    mediaUnlock();                                   // still inside the tap gesture here
    ctx.decodeAudioData(b,
      function(buf){
        var en={buf:buf, onset:detectOnset(buf), gain:clipGain("us", w)};
        abufCache[key]=en; abufOrder.push(key);
        if(abufOrder.length>ABUF_MAX){ var old=abufOrder.shift(); dropUrl(abufCache[old]); delete abufCache[old]; }
        playEntry(en, w);
      },
      function(){ speakHtml(w); });                  // decode failed -> fallback
  }

  // ---- example-sentence audio: edge-tts clips (Andrew/Brian, one voice per sentence),
  // trimmed of leading silence, keyed by rank. Reuses the decode+cache engine. No Youdao
  // fallback (a sentence isn't a dictionary lookup). `exDelay` (0..50ms) inserts a short
  // pre-play gap before sound, since the clips carry no leading silence of their own.
  var exData=null, exCache={}, exOrder=[];
  function exMap(){
    if(exData===null){
      var el=document.getElementById("audio-ex");
      try{ exData = el && el.textContent.trim() ? JSON.parse(el.textContent) : {}; }
      catch(e){ exData={}; }
    }
    return exData;
  }
  function playEx(en){
    var delay=(state.exDelay||0)/1000;               // pre-play gap, read live: baked into the WAV as leading silence
    var off=en.onset; if(off<0) off=0;               // clips pre-trimmed => onset ~0
    if(!(off < en.buf.duration-0.05)) off=0;
    playClip(en, off, delay, "(例句)");
  }
  function speakEx(rank){
    var key="ex|"+rank, hit=exCache[key];
    if(hit){ mediaUnlock(); playEx(hit); return; }
    var b=clipBytes("ex", rank), ctx=b?audioCtx():null;
    if(!ctx || !b){ return; }                        // no clip / pack not in yet -> silent
    mediaUnlock();                                   // still inside the tap gesture here
    ctx.decodeAudioData(b,
      function(buf){
        var en={buf:buf, onset:detectOnset(buf), gain:clipGain("ex", String(rank))};
        exCache[key]=en; exOrder.push(key);
        if(exOrder.length>ABUF_MAX){ var old=exOrder.shift(); dropUrl(exCache[old]); delete exCache[old]; }
        playEx(en);
      },
      function(){});                                 // decode failed -> silent
  }

  // ---- developer mode: live decode waveform + skip line + playhead ----
  // Docked at the bottom as a real flex child of <body>, so #pages shrinks above it
  // (no overlay). Drag the top handle to resize; height persists in state.devH.
  var dev={ cv:null, g:null, info:null, cols:null, buf:null, off:0, onset:0, pre:0, raf:0, W:0, H:0, word:"" };
  function devEl(){ if(!dev.cv){ dev.cv=document.getElementById("dev-canvas"); if(dev.cv){ dev.g=dev.cv.getContext("2d"); dev.info=document.getElementById("dev-info"); } } }
  function setDevH(h){                              // clamp + apply dock height
    h=Math.max(80, Math.min(h, Math.round(window.innerHeight*0.7)));
    state.devH=Math.round(h);
    document.documentElement.style.setProperty("--devH", state.devH+"px");
  }
  function devApply(){                              // reflect state.dev: show/hide + (re)draw
    devEl(); var wrap=document.getElementById("dev"); if(!wrap) return;
    setDevH(state.devH||170);
    wrap.classList.toggle("on", !!state.dev);
    if(state.dev){ devResize(); if(dev.buf) devStatic(); }
    else { cancelAnimationFrame(dev.raf); }
  }
  (function(){                                      // drag the handle to resize the dock
    var hnd=document.getElementById("dev-handle"); if(!hnd) return;
    var y0=0, h0=0, drag=false, wrap=document.getElementById("dev");
    hnd.addEventListener("pointerdown", function(e){ drag=true; y0=e.clientY; h0=wrap.offsetHeight;
      try{ hnd.setPointerCapture(e.pointerId); }catch(_){} e.preventDefault(); });
    hnd.addEventListener("pointermove", function(e){ if(!drag) return;
      setDevH(h0 + (y0 - e.clientY));              // drag up => taller
      devResize(); if(dev.buf) devStatic(); });
    hnd.addEventListener("pointerup", function(){ if(!drag) return; drag=false; save(); paginate(); });
  })();
  function devResize(){
    devEl(); if(!dev.cv) return;
    var dpr=window.devicePixelRatio||1, r=dev.cv.getBoundingClientRect();
    dev.W=dev.cv.width=Math.max(1,(r.width*dpr)|0); dev.H=dev.cv.height=Math.max(1,(r.height*dpr)|0);
    dev.cols=null;                                  // width changed -> recompute columns
  }
  function devCols(){                               // downsample buffer -> per-pixel [min,max]
    var a=dev.buf.getChannelData(0), N=a.length, W=dev.W, step=N/W, c=new Float32Array(W*2), x, i, s0, s1, mn, mx, v;
    for(x=0;x<W;x++){ s0=(x*step)|0; s1=((x+1)*step)|0; if(s1<=s0) s1=s0+1; mn=1; mx=-1;
      for(i=s0;i<s1 && i<N;i++){ v=a[i]; if(v<mn)mn=v; if(v>mx)mx=v; }
      c[x*2]=mn; c[x*2+1]=mx; }
    dev.cols=c;
  }
  function devStatic(){
    if(!dev.g||!dev.buf) return;
    var g=dev.g, W=dev.W, H=dev.H, mid=H/2, x;
    g.clearRect(0,0,W,H);
    g.strokeStyle="#1b2732"; g.lineWidth=1; g.beginPath(); g.moveTo(0,mid); g.lineTo(W,mid); g.stroke();
    if(!dev.cols) devCols();
    g.strokeStyle="#3aa0ff"; g.beginPath();
    for(x=0;x<W;x++){ g.moveTo(x+0.5, mid-dev.cols[x*2+1]*mid); g.lineTo(x+0.5, mid-dev.cols[x*2]*mid); }
    g.stroke();
    var dur=dev.buf.duration;
    var ox=(dev.onset/dur)*W;                       // detected onset line (orange)
    g.strokeStyle="#ffb02e"; g.lineWidth=2; g.beginPath(); g.moveTo(ox,0); g.lineTo(ox,H); g.stroke();
    var sx=(dev.off/dur)*W;                          // playback start line (green) = onset - lead
    g.strokeStyle="#2ee66a"; g.lineWidth=2; g.beginPath(); g.moveTo(sx,0); g.lineTo(sx,H); g.stroke();
  }
  function devShow(buf, off, pre, w, onset){         // pre = leading silence baked into the playing WAV (sec)
    devEl(); if(!dev.g) return; if(!dev.W) devResize();
    dev.buf=buf; dev.off=off; dev.onset=onset||0; dev.pre=pre||0; dev.word=w; dev.cols=null;
    cancelAnimationFrame(dev.raf); dev.raf=requestAnimationFrame(devTick);
  }
  function devTick(){
    if(!state.dev||!dev.buf||!dev.g) return;
    devStatic();
    // player.currentTime is position inside the sliced WAV; map back into the original buffer
    var pos=dev.off+Math.max(0,(player?player.currentTime:0)-dev.pre), dur=dev.buf.duration;
    var g=dev.g, W=dev.W, H=dev.H, px=(Math.min(Math.max(pos,0),dur)/dur)*W;
    g.strokeStyle="#ff4444"; g.lineWidth=2; g.beginPath(); g.moveTo(px,0); g.lineTo(px,H); g.stroke();
    dev.info.textContent=dev.word+"   dur "+(dur*1000|0)+"ms   onset(橙) "+(dev.onset*1000|0)+"ms   start(绿) "+(dev.off*1000|0)+"ms   lead "+((dev.onset-dev.off)*1000|0)+"ms   pos(红) "+(pos*1000|0)+"ms   sr "+dev.buf.sampleRate+"Hz";
    if(pos<dur+0.03 && player && !player.ended) dev.raf=requestAnimationFrame(devTick);
  }
  window.addEventListener("resize", function(){ if(state.dev){ devResize(); devStatic(); } });
