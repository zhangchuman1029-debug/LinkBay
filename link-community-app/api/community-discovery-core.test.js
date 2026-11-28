import test from 'node:test'
import assert from 'node:assert/strict'
import { discoverCommunities } from './community-discovery-core.js'

test('searches several language variants and crawls only a limited set of unique public pages', async () => {
  const calls = []
  const result = await discoverCommunities({ query: 'Hong Kong AI communities' }, {
    mcp: {
      async search(query) {
        calls.push(['search', query])
        return [
          { title: 'AI Hong Kong', url: 'https://example.org/community', content: 'A public AI community.' },
          { title: 'Duplicate', url: 'https://example.org/community#about', content: '' },
          { title: 'Private address', url: 'http://127.0.0.1/admin', content: '' },
        ]
      },
      async crawl(url) {
        calls.push(['crawl', url])
        return 'A public community for AI builders in Hong Kong.'
      },
    },
    resolveHost: async () => [{ address: '93.184.216.34', family: 4 }],
  })

  assert.equal(calls.filter(([type]) => type === 'search').length, 2)
  assert.equal(calls.filter(([type]) => type === 'crawl').length, 1)
  assert.equal(result.pages.length, 1)
  assert.equal(result.pages[0].sourceUrl, 'https://example.org/community')
  assert.equal(result.pages[0].content, 'A public community for AI builders in Hong Kong.')
})

test('rejects an empty query before calling the MCP server', async () => {
  let calls = 0
  await assert.rejects(
    discoverCommunities({ query: '   ' }, { mcp: { search: async () => { calls += 1 }, crawl: async () => '' } }),
    (error) => error.status === 400,
  )
  assert.equal(calls, 0)
})

test('rejects private and non-HTTPS search results before crawling', async () => {
  const crawled = []
  const result = await discoverCommunities({ query: 'community' }, {
    mcp: {
      async search() {
        return [
          { title: 'Local', url: 'https://localhost/admin' },
          { title: 'Private network', url: 'https://192.168.1.1/' },
          { title: 'Plain HTTP', url: 'http://example.org/' },
        ]
      },
      async crawl(url) { crawled.push(url); return 'content' },
    },
    resolveHost: async () => [{ address: '127.0.0.1', family: 4 }],
  })
  assert.deepEqual(crawled, [])
  assert.deepEqual(result.pages, [])
})

test('loads later result pages from the search cache without repeating web searches', async () => {
  let searches = 0
  const crawled = []
  const dependencies = {
    mcp: {
      async search() {
        searches += 1
        return Array.from({ length: 6 }, (_, index) => ({ title: `Community ${index}`, url: `https://example${index}.org/community`, content: 'Public community.' }))
      },
      async crawl(url) { crawled.push(url); return 'Public community details.' },
    },
    resolveHost: async () => [{ address: '93.184.216.34', family: 4 }],
  }

  const firstPage = await discoverCommunities({ query: 'community pagination fixture' }, dependencies)
  const secondPage = await discoverCommunities({ query: 'community pagination fixture', offset: 4 }, dependencies)

  assert.equal(searches, 2)
  assert.equal(firstPage.pages.length, 4)
  assert.equal(firstPage.hasMore, true)
  assert.equal(secondPage.pages.length, 2)
  assert.equal(secondPage.hasMore, false)
  assert.equal(crawled.length, 6)
})
