# 时光流 · Time Flow

个人时间管理工具，基于时间线视图的任务规划与 AI 辅助输入。

## 快速启动

```bash
npm install
npm run dev
```

浏览器打开 `http://localhost:5173`

或者双击 `start.bat` 一键启动（需先 npm install）。

## AI 功能配置

点击右侧面板的钥匙图标，填入 API Key 即可启用：
- **DeepSeek**（默认）— `https://api.deepseek.com`
- **Anthropic** — `https://api.anthropic.com`
- **OpenAI** — `https://api.openai.com`
- **Custom** — 兼容 OpenAI 格式的自定义端点

AI 用于两个功能：
1. **标签生成**：在输入框粘贴日程描述，自动解析为任务标签
2. **Lunar 对话**：底部月球组件，可自由提问

数据保存在浏览器 localStorage 中，无需后端。

## 技术栈

React 19 · Vite 8 · CSS 自定义属性 · Morandi 色彩系统

## 构建

```bash
npm run build    # 输出到 dist/
npm run preview  # 预览构建产物
```
