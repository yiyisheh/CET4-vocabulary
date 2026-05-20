# skills/

可复用的 技能（skill）。本项目用到的 Qwen 视觉 OCR 与 DeepSeek 文本调用
被抽成一个独立 skill，方便在其他项目复用。

## qwen-deepseek-api

调用阿里 Qwen 视觉模型做扫描件 / 图片 OCR，调用 DeepSeek 做低成本批量文本处理。

```
qwen-deepseek-api/
├── SKILL.md                       技能说明（触发条件 + 用法 + 最佳实践）
├── scripts/
│   ├── qwen_vision.py             通用 Qwen 视觉 OCR 客户端
│   └── deepseek_text.py           通用 DeepSeek 文本客户端（带提示词缓存）
└── examples/                      本项目的实战范例脚本
```

## 在其他项目里启用

将 `qwen-deepseek-api/` 复制到目标项目的技能目录，再在该项目的工作目录放一个 `api-sk.json`（见 `../api-sk.example.json`），
即可使用此技能处理 OCR 和批量文本任务。
