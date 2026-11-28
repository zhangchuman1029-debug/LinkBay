# AIPing API 配置

活动策划与 BayLink 目录推荐使用 `/api/ai`。Agent 对话、公开网络搜索与活动消息整理使用 `/api/agent`。两个接口都由服务端调用 AIPing。

服务端 AI 请求使用 OpenAI 兼容 Chat Completions、非流式 JSON 模式和固定任务输入。上游错误会转为经过筛选的提示，服务商原始错误正文不会返回给浏览器。

## 本地开发

1. 复制 `.env.example` 为 `.env.local`。
2. 在 `.env.local` 中填写 AIPing 控制台提供的 `AIPING_API_KEY`。默认使用 `DeepSeek-R1-0528`，也可以通过 `AIPING_MODEL` 指定其他已开通的文本模型。
3. 使用 `npm run dev` 启动项目，本地 Vite 与生产环境提供相同的 API 路径。

本地可用 `docker compose up -d searxng` 启动 SearXNG，并将 `SEARXNG_URL` 设为主机可访问的服务地址。生产环境可改用 `SEARXCRAWL_MCP_URL` 指向 searxNcrawl MCP 服务，需要 Bearer 认证时设置 `SEARXCRAWL_MCP_TOKEN`。Agent 和 Discover 共用这两个搜索后端。Agent 使用公开搜索索引中的摘要和来源链接。整理指定社群时可选择已保存的 Telegram、Discord 或 WhatsApp 社群。Telegram 公开频道可按公开用户名查找，其余社群按名称和平台匹配。邀请链接不用于读取群聊。

没有配置 AIPing Key 时，页面和构建仍可使用；Agent 对话会提示 AI 服务尚未配置。没有配置搜索地址时，普通对话可用，社群或活动网络搜索会提示搜索服务尚未配置。

## Vercel 部署

在项目的 Vercel 环境变量中设置 `AIPING_API_KEY` 和一个可访问的公开搜索地址，例如 `SEARXCRAWL_MCP_URL` 及适用的 `SEARXCRAWL_MCP_TOKEN`，或托管的 `SEARXNG_URL`，然后重新部署。默认模型为 `DeepSeek-R1-0528`，需要切换时再设置 `AIPING_MODEL`。不要将真实密钥提交到 Git 或配置为 `VITE_` 开头的客户端变量。

AI 生成内容仅供参考，活动和社群选择由用户自行确认。社群推荐结果只会引用项目中已有的社群记录。
