  // ---- Leitner active pool: a RANK CEILING, counted against the whole book ----
  // The pool is simply "ranks 1..poolMax that aren't crossed off yet". One number, `poolMax`,
  // is the whole state — so 已掌握 is always the real total (54 means 54), never a per-round
  // tally that resets. Stubborn words need no special handling: they stay in range because they
  // are still unmarked, which is exactly the Leitner behaviour.
  //
  // Advance rule: while 剩余 (unmarked words within range) <= poolLow, push the ceiling forward
  // by (poolSize - poolLow) — the amount that refills 剩余 back up to the full 池大小 poolSize.
  // With 池大小 100 / 阈值 40: at 已掌握 60 the range 1..100 has 40 left (== 阈值) -> ceiling moves
  // to 160 (+60), so 剩余 returns to exactly 100. The active window is a steady 100 the whole time,
  // not just at the start. (Step used to be poolLow itself, which only refilled 剩余 to 80 — the
  // 池大小 was honoured on round 1 only. That was the bug.)
  //
  // ⚠️ NOT «ceiling = 100 + 40*floor(已掌握/60)». That formula advances every 60 mastered but
  // only by 40, so 剩余 drifts down (21 at m=119, 1 at m=179) and hits 0 at m=220 with the next
  // advance not due until 240 — the pool starves. The loop below keys off 剩余 instead, which
  // cannot starve. step = poolSize - poolLow ≥ 1 (poolLow < poolSize is enforced), never 0.
  //
  // Earlier designs (per-round roster of poolSize words) are gone: they made 已掌握 reset every
  // round, which is precisely what the user rejected.
  function poolRemain(){                              // unmarked words at or below the ceiling
    var n=0;
    for(var i=0;i<DATA.length;i++){
      var r=DATA[i].rank;
      if(r>state.poolMax) break;
      if(!marked(DATA[i].word)) n++;
    }
    return n;
  }
  function poolNeedsRefill(){
    return state.poolMode && state.poolMax<DATA.length && poolRemain()<=state.poolLow;
  }
  function ensurePool(){                              // idempotent; true if the ceiling moved
    if(!state.poolMode) return false;
    var before=state.poolMax, step=Math.max(1, state.poolSize-state.poolLow);   // refill 剩余 back to 池大小
    if(state.poolMax<state.poolSize) state.poolMax=Math.min(DATA.length, state.poolSize);
    while(state.poolMax<DATA.length && poolRemain()<=state.poolLow)
      state.poolMax=Math.min(DATA.length, state.poolMax+step);
    if(state.poolMax===before) return false;
    save();
    return true;
  }
