import test from 'node:test'
import assert from 'node:assert/strict'
import { createPublicCrawler } from './public-crawler.js'

function stubRequest(responses, requests) {
  return (options, callback) => {
    requests.push(options)
    const responseData = responses.shift()
    const request = {
      setTimeout() { return this },
      end() {
        queueMicrotask(() => {
          const response = {
            statusCode: responseData.statusCode ?? 200,
            headers: responseData.headers ?? { 'content-type': 'text/html; charset=utf-8' },
            on(event, listener) {
              if (event === 'data' && responseData.body) queueMicrotask(() => listener(Buffer.from(responseData.body)))
              if (event === 'end') queueMicrotask(listener)
              return this
            },
          }
          callback(response)
        })
      },
      on() { return this },
      destroy() {},
    }
    return request
  }
}

test('fetches a public HTTPS page, pins its resolved public address, and extracts readable text', async () => {
  const requests = []
  const crawl = createPublicCrawler({
    resolveHost: async () => [{ address: '93.184.216.34', family: 4 }],
    requestImpl: stubRequest([{ body: '<html><head><title>ignore</title><script>bad()</script></head><body><h1>AI community</h1><p>Public meetups in Hong Kong.</p></body></html>' }], requests),
  })

  const result = await crawl('https://example.org/community')

  assert.match(result, /AI community/)
  assert.match(result, /Public meetups in Hong Kong\./)
  assert.doesNotMatch(result, /bad\(\)/)
  assert.equal(requests[0].hostname, 'example.org')
  assert.equal(requests[0].servername, 'example.org')
  assert.equal(requests[0].lookup('example.org', {}, (_error, address) => address), '93.184.216.34')
})

test('rejects non-public hosts and redirects to private addresses before a second request', async () => {
  const requests = []
  const crawl = createPublicCrawler({
    resolveHost: async (hostname) => hostname === 'example.org'
      ? [{ address: '93.184.216.34', family: 4 }]
      : [{ address: '127.0.0.1', family: 4 }],
    requestImpl: stubRequest([{ statusCode: 302, headers: { location: 'https://localhost/admin' } }], requests),
  })

  await assert.rejects(crawl('https://example.org/redirect'), /unavailable/i)
  assert.equal(requests.length, 1)
  await assert.rejects(crawl('https://127.0.0.1/private'), /unavailable/i)
  assert.equal(requests.length, 1)
})

test('rejects oversized or unsupported page responses', async () => {
  const crawl = createPublicCrawler({
    resolveHost: async () => [{ address: '93.184.216.34', family: 4 }],
    requestImpl: stubRequest([{ headers: { 'content-type': 'application/pdf' }, body: 'pdf' }], []),
  })
  await assert.rejects(crawl('https://example.org/file.pdf'), /unsupported/i)
})
