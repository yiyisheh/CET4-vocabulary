  // init — 每次启动（无论新老用户）都先落主菜单；「开始背诵」原样继续，
  // 「重置」是唯一的页面内容刷新点（重盖遮蔽 / 过滤划词 / 状态池推进 / 乱序都在那一刻发生）。
  // 老存档没有 state.list：首次按当前设置建一份（不清遮蔽），之后只有「重置」会改它。
  if(!Array.isArray(state.revList)) buildRevList();   // 复习词表同理：首次按现有划线建一份
  if(!Array.isArray(state.list)) buildList();
  else if(typeof state.listShuffled!=="boolean") state.listShuffled=!!(state.poolMode && state.shuffle);
  applyTheme(state.bg); applyLayout(); syncSettings(); devApply(); paginate(); updateCacheUI();
  settingsEl.style.display="none"; menuEl.style.display="flex"; renderMenu();
  tEv("打开网页（版本 "+((window.BUILD_INFO||{}).v||"?")+"）");
  tView();                                       // 计时诊断：记下启动时所在界面
  nav.sync();                                    // 启动在主菜单：重载前垫着的那条历史记录退掉
  loadPacks();                                   // hosted build: stream the audio in behind the shell
  if(state.syncCode) startSync();
