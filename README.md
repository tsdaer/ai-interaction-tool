# AI Interaction Tool

一个面向本地单用户的 AI 交互工具初始工程，当前已经具备：

- Python `FastAPI` 后端，统一管理 Provider 设置、聊天流式接口和绘图接口
- React + TypeScript + Vite 前端，包含聊天、绘图、设置三个页面
- 多厂商原生接入抽象：`OpenAI`、`Anthropic`、`Gemini`
- 后续桌面版可直接复用当前 Web 业务层和本地 API

## 项目结构

```text
src/ai_interaction_tool/   FastAPI 后端、Provider 抽象、设置存储
tests/                     后端测试
web/                       React 前端
```

## 后端开发

安装依赖：

```bash
uv sync
```

启动后端：

```bash
uv run ai-interaction-tool
```

运行后端测试：

```bash
uv run pytest
```

后端本地配置默认保存在用户目录下，也可以通过 `.env` 或环境变量覆盖：

```bash
AI_INTERACTION_TOOL_CONFIG_FILE=/path/to/settings.json
```

## 前端开发

安装前端依赖：

```bash
cd web
npm install
```

启动前端：

```bash
npm run dev
```

构建前端：

```bash
npm run build
```

运行前端测试：

```bash
npm test
```

如果后端地址不是默认的 `http://127.0.0.1:8000`，可以在 `web/.env` 中配置：

```bash
VITE_API_BASE_URL=http://127.0.0.1:8000
```

## 当前接口

- `GET /api/health`
- `GET /api/settings`
- `PUT /api/settings`
- `GET /api/providers/capabilities`
- `POST /api/chat/stream`
- `POST /api/images/generate`

## Provider 能力说明

- `OpenAI`：聊天、绘图
- `Anthropic`：聊天
- `Gemini`：聊天、绘图

## 说明

- 前端不会直接持久化 API Key；设置统一写入本地后端配置文件。
- 每个 Provider 都可以单独配置 `Proxy URL`，留空表示直连，适合为 OpenAI / Gemini / Anthropic 分别指定本地代理。
- 首版绘图只实现文生图。
- 聊天接口已支持 SSE 流式输出和前端中断。
