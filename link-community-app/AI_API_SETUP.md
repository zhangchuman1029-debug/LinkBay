# AIPing API 配置

BayLink 的活动策划与社群推荐通过服务端 `/api/ai` 调用 AIPing。API Key 不会发送到浏览器。

## 本地开发

1. 复制 `.env.example` 为 `.env.local`。
2. 在 `.env.local` 中填写 AIPing 控制台提供的 `AIPING_API_KEY`。默认使用 `DeepSeek-R1-0528`，也可以通过 `AIPING_MODEL` 指定其他已开通的文本模型。
3. 使用 `vercel dev` 启动项目，使 Vercel API 函数 `/api/ai` 与前端在同一地址运行。

没有配置 Key 时，页面和构建仍可使用；调用 AI 功能会提示服务尚未配置。

## Vercel 部署

在项目的 Vercel 环境变量中设置 `AIPING_API_KEY`，然后重新部署。默认模型为 `DeepSeek-R1-0528`，需要切换时再设置 `AIPING_MODEL`。建议为 BayLink 单独创建 API Key，并在 AIPing 控制台设置月度额度上限。不要将真实密钥提交到 Git 或配置为 `VITE_` 开头的客户端变量。

AI 生成内容仅供参考，活动和社群选择由用户自行确认。社群推荐结果只会引用项目中已有的社群记录。
