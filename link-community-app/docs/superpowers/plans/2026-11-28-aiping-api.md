# BayLink AIPing API 接入实施计划

> **执行说明：** 按任务逐项实施并在每项后验证。每个任务完成后检查对应差异，再继续下一项。

**目标：** 接入 AIPing 的活动策划与社群推荐，同时从应用中移除所有翻译功能。

**架构：** Vercel Serverless Function `/api/ai` 在服务端校验两类任务、调用 AIPing Chat Completions，并校验模型 JSON。React 前端通过同源 API 调用服务端；推荐结果只引用现有社群 ID。AIPing 密钥和模型 ID 使用服务端环境变量。

**技术栈：** Vite、React、TypeScript、Vercel Node.js Functions、Node.js 内置 `node:test`、AIPing OpenAI 兼容 Chat Completions API。

**设计说明：** [docs/superpowers/specs/2026-11-28-aiping-integration-design.md](../specs/2026-11-28-aiping-integration-design.md)

## 全局约束

- AIPing API Key 只允许由服务端读取 `AIPING_API_KEY`，不可进入浏览器包或版本库。
- 模型 ID 从服务端环境变量 `AIPING_MODEL` 读取，前端不能覆盖模型。
- AIPing 地址固定为 `https://aiping.cn/api/v1/chat/completions`，使用 Bearer Token 与非流式请求。
- 只支持 `plan` 和 `recommend` 两类 API 任务。
- 全站删除翻译入口、翻译处理、翻译状态和模拟译文数据。
- 社群推荐仅能返回输入中的社群 ID；前端只渲染匹配现有数据的结果。
- API 输入、模型输出和生成 token 数量都需要限制；为 AIPing 单独设置月度额度。
- 保留现有 AI 助手布局与非 AI 操作逻辑。

---

### 任务 1：实现并测试 AIPing 服务端代理

**文件：**

- 新建：`api/ai-core.js`，负责输入校验、提示词、AIPing 请求和响应校验。
- 新建：`api/ai.js`，负责 Vercel HTTP 方法、状态码与 JSON 响应。
- 新建：`api/ai-core.test.js`，使用 Node 内置测试运行器覆盖服务端行为。
- 修改：`package.json`，加入 `test:api` 脚本。

**接口：**

- `executeAiTask(body, { apiKey, model, fetchImpl })` 接受 `{ task, input }`，成功时返回 `{ task, result }`，失败时抛出带 `status` 和通用 `publicMessage` 的 `AiRequestError`。
- `api/ai.js` 默认导出 Vercel handler，读取 `process.env.AIPING_API_KEY` 和 `process.env.AIPING_MODEL`，只处理 POST。
- `plan` 输入为 `{ eventType, participants, budget, city }`。输出为 `{ lead, timeline, budget }`，其中 `timeline` 含 3 项 `{ time, title, description }`，`budget` 含 2 项 `{ label, amount }`。
- `recommend` 输入为 `{ interests, communities }`；社群项只允许 `{ id, name, category, city, description }`。输出为 `{ items: [{ communityId, reason }] }`，只保留输入中的 ID 并去重。

- [ ] **步骤 1：先写成功与边界测试**

在 `api/ai-core.test.js` 写入以下活动策划测试，并增加推荐 ID 过滤、缺少密钥、上游失败、非法任务和超长输入测试：

```js
import test from 'node:test'
import assert from 'node:assert/strict'
import { executeAiTask } from './ai-core.js'

test('plan calls AIPing with the configured model and validates its JSON result', async () => {
  const plan = {
    lead: '在街区慢慢走，留时间认识彼此。',
    timeline: [
      { time: '15:00', title: '街角集合', description: '认识同行成员。' },
      { time: '15:30', title: '沿街漫步', description: '一起发现街区细节。' },
      { time: '17:00', title: '分享与交流', description: '找个地方聊聊见闻。' },
    ],
    budget: [
      { label: '饮品与场地', amount: 240 },
      { label: '活动物料', amount: 160 },
    ],
  }
  const fetchImpl = async (url, options) => {
    assert.equal(url, 'https://aiping.cn/api/v1/chat/completions')
    assert.equal(options.headers.Authorization, 'Bearer test-key')
    assert.equal(JSON.parse(options.body).model, 'test-model')
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(plan) } }] }))
  }

  const result = await executeAiTask(
    { task: 'plan', input: { eventType: '城市漫步', participants: 12, budget: 500, city: '深圳' } },
    { apiKey: 'test-key', model: 'test-model', fetchImpl },
  )

  assert.deepEqual(result, { task: 'plan', result: plan })
})

test('recommend removes unknown and duplicate community IDs', async () => {
  const fetchImpl = async () => new Response(JSON.stringify({
    choices: [{ message: { content: JSON.stringify({ items: [
      { communityId: 'c1', reason: '兴趣相近。' },
      { communityId: 'unknown', reason: '不应展示。' },
      { communityId: 'c1', reason: '重复项。' },
    ] }) } }],
  }))
  const result = await executeAiTask(
    { task: 'recommend', input: { interests: ['摄影'], communities: [{ id: 'c1', name: '影像社', category: '兴趣', city: '深圳', description: '一起拍照。' }] } },
    { apiKey: 'test-key', model: 'test-model', fetchImpl },
  )
  assert.deepEqual(result, { task: 'recommend', result: { items: [{ communityId: 'c1', reason: '兴趣相近。' }] } })
})
```

- [ ] **步骤 2：运行测试，确认当前实现会失败**

运行：`node --test api/ai-core.test.js`

预期：因 `api/ai-core.js` 尚不存在而失败。

- [ ] **步骤 3：实现输入校验与 AIPing 调用**

在 `api/ai-core.js` 导出 `executeAiTask`。限制请求体序列化后不超过 16 KB；人数为 2–200；预算为 0–20,000；城市只能是深圳、香港、广州、澳门；推荐兴趣最多 10 个、社群最多 50 个，文本字段各有长度上限。每次请求设 `stream: false`、`max_tokens: 1200`，服务端设置 30 秒超时。API Key 或模型 ID 缺失时抛出 503；上游非 2xx、非 JSON 或响应结构异常时抛出 502；不把上游原始错误正文返回给浏览器。

为活动计划提示词要求合法 JSON 和固定数组长度；为社群推荐提示词提供候选列表，并要求返回候选 ID。解析模型文本时支持去除外围 Markdown 代码围栏。校验字段类型、字符串长度、数组长度及预算数值；推荐时过滤未知 ID 和重复 ID。

函数骨架如下，输入校验和输出校验放在独立内部函数中：

```js
export class AiRequestError extends Error {
  constructor(status, publicMessage) {
    super(publicMessage)
    this.status = status
    this.publicMessage = publicMessage
  }
}

export async function executeAiTask(body, { apiKey, model, fetchImpl = fetch }) {
  const request = validateAiInput(body)
  if (!apiKey || !model) throw new AiRequestError(503, 'AI 服务尚未配置。')
  const response = await fetchImpl('https://aiping.cn/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, messages: buildMessages(request), stream: false, max_tokens: 1200 }),
    signal: AbortSignal.timeout(30_000),
  })
  if (!response.ok) throw new AiRequestError(502, 'AI 服务暂时不可用，请稍后重试。')
  const payload = await response.json()
  const result = validateAiOutput(request, payload.choices?.[0]?.message?.content)
  return { task: request.task, result }
}
```

- [ ] **步骤 4：实现 Vercel HTTP handler 并补 handler 测试**

在 `api/ai.js` 默认导出 `async function handler(req, res)`。非 POST 返回 405；合法 POST 将 body 与 server-only 环境变量传给 `executeAiTask`，成功直接返回 `{ task, result }`；已知校验错误返回其 4xx/5xx 状态与通用消息；意外错误记录不含密钥的服务端诊断并返回 500。测试用最小 fake response 验证 GET 的 405、缺少配置的 503 和成功响应。

handler 结构如下：

```js
import { AiRequestError, executeAiTask } from './ai-core.js'

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: '只支持 POST 请求。' })
  try {
    const result = await executeAiTask(req.body, {
      apiKey: process.env.AIPING_API_KEY,
      model: process.env.AIPING_MODEL,
    })
    return res.status(200).json(result)
  } catch (error) {
    const status = error instanceof AiRequestError ? error.status : 500
    const message = error instanceof AiRequestError ? error.publicMessage : '请求失败，请稍后重试。'
    return res.status(status).json({ error: message })
  }
}
```

- [ ] **步骤 5：添加测试命令并运行服务端测试**

在 `package.json` 增加：

```json
"test:api": "node --test api/ai-core.test.js"
```

运行：`npm run test:api`

预期：活动计划成功、推荐 ID 过滤、输入校验、缺少配置和上游失败测试全部通过。

### 任务 2：连接现有助手页面并移除所有翻译功能

**文件：**

- 新建：`src/services/ai.ts`，定义前端请求与响应类型并调用同源 `/api/ai`。
- 修改：`src/App.tsx`，接入活动计划和推荐 API，移除翻译模块与动态卡片翻译行为。
- 修改：`src/data/mock.ts`，移除 `Post.translation` 和模拟译文。
- 修改：`src/styles.css`，删除仅供翻译界面使用的样式规则。

**接口：**

- `requestActivityPlan(input)` 返回 `Promise<ActivityPlanResult>`。
- `requestCommunityRecommendations(input)` 返回 `Promise<{ items: Array<{ communityId: string; reason: string }> }>`。
- `AssistantPage` 接收当前 `communities`、`currentUser.interests` 和现有 `onToast`。
- `ActivityPlan` 接收已校验的 `ActivityPlanResult`，将模型生成的 lead、时间线和预算填入现有卡片。

- [ ] **步骤 1：定义前端服务类型和请求函数**

在 `src/services/ai.ts` 定义与任务 1 一致的 `ActivityPlanInput`、`ActivityPlanResult`、`RecommendationInput` 和 `CommunityRecommendation` 类型。响应类型如下：

```ts
export type ActivityPlanResult = {
  lead: string
  timeline: Array<{ time: string; title: string; description: string }>
  budget: Array<{ label: string; amount: number }>
}

export type CommunityRecommendation = { communityId: string; reason: string }
```

用一个泛型内部函数执行 `fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })`；非 2xx 时抛出响应中的通用 `error` 文本；导出两个任务专用函数，不接受 API Key 或模型字段。

API 返回 `{ task, result }`，前端服务按 `task` 校验并提取 `result`，例如：

```ts
async function postTask<T>(task: 'plan' | 'recommend', input: unknown): Promise<T> {
  const response = await fetch('/api/ai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ task, input }),
  })
  const payload = await response.json()
  if (!response.ok) throw new Error(payload.error ?? 'AI 服务暂时不可用，请稍后重试。')
  if (payload.task !== task) throw new Error('AI 返回了无法识别的结果，请重试。')
  return payload.result as T
}
```

- [ ] **步骤 2：接入活动策划异步请求**

在 `App.tsx` 的 `AssistantPage` 中以 `ActivityPlanResult | null` 保存生成结果，并添加 `isGenerating` 与 `planError` 状态。提交时阻止默认行为、清除旧错误、设置加载状态并调用 `requestActivityPlan`；成功保存模型结果，失败保留表单并显示可重试错误，`finally` 恢复按钮。只在生成成功后渲染当前卡片，将三个时间线项目和两个预算项目改为遍历模型结果，保留当前布局、图标、按钮和 summary 区域。

- [ ] **步骤 3：接入仅引用现有数据的社群推荐**

从根组件传入当前 `communities` 与 `currentUser.interests`。用户切换到“社群推荐”标签时调用 `requestCommunityRecommendations`，发送未加入社群的有限字段列表；在 `AssistantPage` 中按模型返回顺序将 ID 映射回原社群对象，丢弃未匹配项，只展示真实社群名、原描述和模型理由。加入加载、错误和空结果提示，不创建任何新数据。“调整偏好”现有按钮的事件处理保持原样。

- [ ] **步骤 4：移除全站翻译状态、入口、操作和数据**

从助手页导航中删除“翻译”选项及对应页面，删除 `translation`、`translatedOutput`、目标语言状态和 `runTranslation`。从 `PostCard` 删除 `translated`、`onTranslate` props 及工具栏翻译按钮；从 `FeedPage` 删除翻译 ID 状态和相关 props；从社区详情的 `PostCard` 调用中删除翻译回调。删除 `Post.translation` 类型字段、mock 数据中的译文属性及不再使用的 `Languages` 图标导入。删除 `styles.css` 中 `.translation-layout`、`.translation-input-card`、`.translation-output-card`、`.translation-output-foot`、`.translation-placeholder` 等仅供翻译页面使用的规则，并从移动断点选择器中移除对应类名。保留其它页面所需的 `Copy`、`Globe2` 等导入。

- [ ] **步骤 5：运行构建与源码残留检查**

运行：`npm run build && npm run test:api`

再运行：`rg -n "翻译|translation|translated|onTranslate|runTranslation" src`

预期：构建和 API 测试通过；源码中没有翻译入口、状态、操作或模拟数据。

### 任务 3：加入密钥配置说明并验证 Vercel 本地运行

**文件：**

- 修改：`.gitignore`，忽略 `.env.local` 与 `.env.*.local`，允许提交 `.env.example`。
- 新建：`.env.example`，仅放空白或说明性占位配置。
- 新建：`AI_API_SETUP.md`，说明本地与 Vercel 环境变量设置。

- [ ] **步骤 1：添加安全的环境变量示例**

在 `.env.example` 写入以下两项，不填写真实密钥：

```dotenv
AIPING_API_KEY=
AIPING_MODEL=
```

`.gitignore` 添加 `.env.local` 与 `.env.*.local`，并添加 `!.env.example` 确保示例文件可提交。

- [ ] **步骤 2：记录本地及部署配置**

在 `AI_API_SETUP.md` 说明复制 `.env.example` 为 `.env.local`、填写 AIPing 控制台生成的 API Key 与可用文本模型 ID、通过 `npx vercel dev` 启动包含 `/api/ai` 的本地项目；线上需在 Vercel 项目环境变量配置同名值并重新部署。说明 AIPing Key 建议选择月度刷新额度，不要把 Key 写入聊天、前端代码或版本库。

- [ ] **步骤 3：验证完整项目**

运行：`npm run test:api && npm run build`

若 Vercel CLI 可用，运行 `npx vercel dev`，确认 `/api/ai` 在未配置 Key 时返回安全的配置错误；设置本地 Key 后分别提交活动策划与推荐请求。真实调用需要用户自行配置密钥与模型 ID。最后运行 `git diff --check` 并检查 `git status --short`，确认没有 `.env.local` 或密钥内容进入待提交文件。
