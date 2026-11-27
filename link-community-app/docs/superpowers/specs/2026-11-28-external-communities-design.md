# BayLink 外部社群设计说明

## 目标与范围

在现有 BayLink 单页应用中增量加入 External Communities。保留 Communities、Feed、Events、AI Assistant、Profile 五项主导航和当前 Apple-inspired Liquid Glass 视觉体系。首轮交付覆盖外部链接识别、基础资料录入与保存、列表搜索筛选、详情查看、断开/移除、Feed 来源过滤，以及明确标注 Demo 的 AI/内容演示。

本轮不宣称连接 Telegram、Discord、WhatsApp 等平台的账号或读取其消息。项目当前没有用户认证、应用数据库、OAuth 回调或外部平台凭证；除链接识别和用户提供资料外，平台内容均视为不可用。任何演示内容必须在界面与数据类型中标为 Demo，不能呈现为真实同步。

## 当前项目约束

应用使用 Vite、React、TypeScript，页面由 `src/App.tsx` 内部 `screen` 状态切换，主要资料位于 `src/data/mock.ts`。没有独立路由、数据库或账号会话。现有 `/api/ai` 是 AIPing 的服务端代理，当前只接受活动策划和社区推荐任务。Feed 的 `Post` 类型仅面向 BayLink 内容。实现应保持已有工作区改动，并沿用当前卡片、按钮、导航、移动端底栏和样式变量。

## 用户体验与状态

### Communities

增加“My Communities”和“External Communities”分类切换，不增加主导航。External Communities 区域提供添加入口、发现入口、搜索和状态筛选。已保存项目的卡片展示平台标识、用户填写或可靠识别的名称、简介、接入状态和可用内容类型。没有真实同步时不展示“最近同步时间”。

添加表单接受公开链接或邀请链接。平台识别器根据 URL 主机和已知 URL 形态判断 Telegram、Discord、WhatsApp 或 Other，并校验协议为 HTTP(S)。解析器只提取 URL 本身可验证的信息，例如平台与邀请代码，不通过抓取或猜测来补充名称、简介、头像、成员数或内容。没有可验证资料时，界面显示“尚未读取社群资料”，用户可自行填写显示名称和简介；用户填写资料需与平台抓取资料区分。

保存代表“链接已保存”，而不是平台授权连接。状态至少区分 `link_saved`、`authorization_required`、`authorized`、`unavailable`。目前实际流程只可产生前三类中的 `link_saved` 或 `authorization_required`，不能假设已授权。详情页显示 Overview 和可查看内容类型，并将内容按 Public Content、Authorized Content、Unavailable Content 标识。当前没有真实授权内容；无内容时说明原因并提供返回原平台的安全外链。移除连接需停止后续同步（本轮无同步任务），删除本地记录，并清除该记录关联的演示缓存。

### Feed 与 AI

Feed 增加 All、My Communities、External Communities 来源过滤，既有 BayLink 帖子行为保持不变。外部内容类型独立于 BayLink `Post`，并携带平台、社群、内容类型、作者（仅授权范围可展示）、原始时间、原始链接、演示标记和权限级别。卡片应明确标注来源，不能误认为 BayLink 用户原创。演示外部内容仅作为显式 Demo 样例呈现，保留原始来源链接字段；如果没有真实可用 URL，则展示不可打开状态而不伪造链接。

AI 助手增加外部搜索、跨社群摘要和活动发现的界面能力，但当前只能检索内置的明确标注 Demo 样例。输入 AI 的内容必须先经过当前用户权限过滤。输出附带 Platform、Community、Original Message、Original Link、Timestamp（存在时）等来源。没有匹配内容时说明当前没有可访问的真实外部内容。不得把外部 URL、邀请令牌或未经授权的消息内容直接发送给 AIPing。

## Connector 架构与数据

新增平台无关的 External Community 类型、External Community Content 类型、连接器接口和平台 Adapter。接口覆盖 `detectPlatform`、`validateLink`、`connectCommunity`、`fetchCommunityInfo`、`fetchAuthorizedMessages`、`syncCommunityContent`、`disconnectCommunity`。在当前纯前端阶段，Adapter 只实现检测、校验和“保存链接”能力；需要凭证或读取数据的方法返回明确的未实现/未授权结果，不伪装成功。未来平台 OAuth、令牌存储、API 调用和同步必须由服务端执行，浏览器不得接收 Token 或 API Key。

外部社群记录含稳定 ID、当前演示用户 owner 标识、平台、外部 ID（可空）、名称、简介、头像（可空）、外部 URL、连接状态、权限范围、资料来源、Demo 标记和创建/更新时间。内容记录含社群 ID、类型、作者、内容、原始链接、原始时间、同步时间（只有真实同步时设置）、访问级别与 Demo 标记。连接记录区分链接保存、授权状态、授权 scopes、连接时间和真实同步时间。

本轮在现有浏览器内存应用中用版本化 `localStorage` 存储用户添加的基本资料，作为单浏览器演示存储，不视为安全的多用户数据库。存储读取需容错，移除记录时清理关联缓存。当前无登录体系，不能声称实现跨用户隔离；未来服务端接口必须基于已认证用户进行 owner 过滤和授权检查，禁止仅凭可控 ID 读取记录。

## 安全与隐私

只解析用户提交的 URL 字符串，不访问邀请链接，不抓取网页，不模拟登录，不使用 Cookie，不访问私密群消息。仅允许 `https:`（如确有官方 `http:` 链接支持，应在平台规则中单独明确），阻止 `javascript:`、`data:` 等危险协议。外链使用安全的新窗口属性。用户移除记录后立刻停止本地展示并删除关联数据。AI 只能接收当前演示数据集中标注为可用且获准的 Demo 内容；没有后端权限系统前，不实现真实内容读取。

## 验证方案

- 使用单元测试覆盖平台识别、链接协议校验、未知平台降级、状态映射与本地数据读写/删除。
- 生产构建与现有 API 测试通过，验证现有页面未受影响。
- 浏览器检查添加链接、无资料提示、资料编辑、搜索筛选、详情、移除、Feed 三种来源过滤与 AI 来源标注。
- 在窄屏检查 Communities、添加对话框、详情、Feed 卡片和底部五项导航。
- 检查源码与页面不存在“已连接/已同步”之类无法由真实授权支持的状态；所有演示内容都有清晰 Demo 标识。

## 后续真实接入边界

真实平台接入须按平台官方 API、OAuth、Bot 权限和政策逐个实现独立服务端 Adapter。只有授权 scopes 允许的数据才能进入同步内容；刷新 Token、撤销授权、用户断开、缓存删除和同步时间都由服务端持久层管理。AIPing 只有在服务端取得经授权且按当前用户过滤的内容后才可用于检索、摘要和活动提取。每个平台未开放的能力必须显示为不可用。
