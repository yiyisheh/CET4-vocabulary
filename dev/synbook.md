# 同义词辨析书

从主菜单「同义词辨析」进入。书中按 207 组讲解容易混淆的近义词。辨析书独立于新版词卡，沿用原有分组和序号。

| 内容 | 文件 |
|---|---|
| 分组与目录 | [data/synbook/四级高频词同义辨析.json](../data/synbook/四级高频词同义辨析.json) |
| 每组正文 | [data/synbook/content/](../data/synbook/content/) 中的 G001.md 至 G207.md |
| 页面模板 | [web/synbook.html](../web/synbook.html) |

运行 `python3 scripts/build/build_synbook.py` 更新辨析书网页。使用[本地正式版](README.md#本地预览)检查 `docs/synbook.html` 中的目录、检索与返回按钮。

每组占一页，组内可向下滚动。目录、检索结果和跳页滑块使用 `jumpToPage()` 直接定位，避免手机收起键盘时停在两页之间。视口大小变化后重新对齐整页。
