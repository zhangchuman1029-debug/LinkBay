import { AiRequestError, DEFAULT_AIPING_MODEL, executeAiTask } from '../server/ai-core.js'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: '只支持 POST 请求。' })
  }

  try {
    const result = await executeAiTask(req.body, {
      apiKey: process.env.AIPING_API_KEY,
      model: process.env.AIPING_MODEL || DEFAULT_AIPING_MODEL,
    })
    return res.status(200).json(result)
  } catch (error) {
    if (error instanceof AiRequestError) {
      return res.status(error.status).json({ error: error.publicMessage })
    }
    return res.status(500).json({ error: '请求失败，请稍后重试。' })
  }
}
