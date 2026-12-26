# 网页开发

[项目首页与 PDF 下载](../README.md) · [网页使用说明](../背单词网页.md)

## 本地预览

在仓库根目录运行以下命令，用浏览器打开 [本地测试页](http://127.0.0.1:8123/testpage.html)。测试页使用已发布的词卡，默认展示前 120 个词，关闭音频和同步。修改源码后重新运行第一条命令并刷新页面。

```bash
python3 scripts/devtest/make_testpage.py
python3 -m http.server 8123 --bind 127.0.0.1 --directory tmp/devtest
```

要验证正式版的播放、离线缓存或更新，在另一个终端运行 `python3 -m http.server 8124 --bind 127.0.0.1 --directory docs`，访问[本地正式版](http://127.0.0.1:8124/)。

## 源码

| 路径 | 用途 |
|---|---|
| [web/template.html](../web/template.html) | 页面结构和样式、脚本的加载顺序 |
| [web/css/](../web/css/) · [web/js/](../web/js/) | 样式和交互逻辑 |
| [web/pwa/](../web/pwa/) | Service Worker、应用图标与清单 |
| [web/synbook.html](../web/synbook.html) · [data/synbook/](../data/synbook/) | 独立的同义词辨析书 |
| [scripts/devtest/](../scripts/devtest/) | 网页测试工具，输出写到 `tmp/` |
| [docs/](../docs/) | GitHub Pages 发布目录 |

## 按功能查阅

| 文档 | 内容 |
|---|---|
| [网页结构](web.md) | 界面、导航、刷新与本地状态 |
| [状态池](pool.md) | 分批学习和补词规则 |
| [复习](review.md) | 复习间隔与熟练库 |
| [学习统计](stats.md) | 计时与诊断 |
| [音频播放](audio.md) | 单词与例句播放、起播点和音量 |
| [多端同步](sync.md) | 设备间的学习记录同步 |
| [PWA](pwa.md) | 部署、离线缓存与手动更新 |
| [同义词辨析书](synbook.md) | 目录、检索与分页 |
| [本地验证](devtest.md) | 测试页、浏览器自动化与截图 |
