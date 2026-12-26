# 本地验证（`scripts/devtest/`）

测试页读取已发布网页中的词卡，使用当前源码预览界面。工具输出写入 `tmp/`。无头浏览器脚本需要 Node.js 21 或更新版本和 Chromium。

```bash
# 秒开的测试页：真实词条 + 空音频
python scripts/devtest/make_testpage.py            # 前 120 词
python scripts/devtest/make_testpage.py 60 400     # 60 词，跳过前 400 词
#   → tmp/devtest/testpage.html

# 驱动无头浏览器：依次求值 JS 表达式，可选截图
node scripts/devtest/cdp.mjs "file://$PWD/tmp/devtest/testpage.html" \
  '["document.getElementById(\"start\").click()","document.querySelectorAll(\".entry\").length"]' \
  tmp/devtest/shot.png
```

- 每个表达式的返回值按 JSON 打印（promise 会 await），异常会抛出——同时也是控制台报错检查。
- 表达式列表里可混入指令：`"__OFFLINE__"` / `"__ONLINE__"` 断网与恢复，`"__RELOAD__"` 重载并等页面稳定。
- 验托管版必须起 http：`cd docs && python3 -m http.server 8123`，打开 `http://127.0.0.1:8123/index.html`。`file://` 下 SW 不注册，缓存、更新、音频包都验不了。

`cdp.mjs` 里已修掉的坑，别退回去：
1. 必须带 `--autoplay-policy=no-user-gesture-required`，否则合成点击不算手势，`play()` 一律 `NotAllowedError`（另加 `--mute-audio`）。
2. 断网要同时下发给 service worker 的 target，只设页面 target 没用。
3. 页面自己重载后要换到新的 execution context 再求值；协议级错误不能吞成 `undefined`。

探针：播放器是 `new Audio()`，不在 DOM 里，要挂 `HTMLMediaElement.prototype.play` 才看得到；看 state 用 `JSON.parse(localStorage.cet4_reader_v3)`。

其他工具：`tlog_report.py`（[stats.md](stats.md)）。
