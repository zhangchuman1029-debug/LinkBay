# Open Community Discovery

BayLink's `/api/community-discovery` endpoint calls an internal searxNcrawl MCP endpoint. Search results are limited to 12 candidates. BayLink validates HTTPS URLs and resolves host addresses before crawling up to four pages, with two concurrent crawl requests. Search output is cached in process memory for five minutes, and each client address is limited to eight searches per minute.

## SearXNG

Copy `.env.example` to `.env` and keep the generated long random `SEARXNG_SECRET`. Start both services with `docker compose up -d`. Compose binds SearXNG to `127.0.0.1:8080` and loads `config/searxng/settings.yml`, which enables JSON output. The bundled SearXNG instance disables its Valkey-backed limiter because it is bound to loopback only and the BayLink API applies the request limit.

Set `SEARXNG_URL` in the searxNcrawl server environment to the address reachable from that server. Use `http://localhost:8080` when both processes run on the host, or `http://searxng:8080` when they share the Compose network.

## searxNcrawl MCP

The Compose file builds the official searxNcrawl Dockerfile from its GitHub repository at a pinned revision and starts its HTTP transport beside SearXNG. It binds MCP to `127.0.0.1:9555`. Keep `SEARXCRAWL_MCP_URL=http://127.0.0.1:9555/mcp` in the BayLink server environment. The endpoint stays off public ingress. The BayLink API uses MCP `initialize`, `tools/list`, and `tools/call`, and selects tool schemas whose names contain `search` and `crawl`, `fetch`, or `page`. Set `SEARXCRAWL_SEARCH_TOOL` and `SEARXCRAWL_CRAWL_TOOL` when the server uses different tool names.

The first build downloads Playwright Chromium and can take several minutes. If the MCP image build fails, BayLink can still use the configured SearXNG JSON endpoint and its constrained public HTTPS crawler by leaving `SEARXCRAWL_MCP_URL` empty. Once the MCP service is built, set the endpoint back to its loopback URL to use the full search-and-crawl MCP tools.

## AI and application API

Set `AIPING_API_KEY` and optionally `AIPING_MODEL` on the BayLink server to enable AI query planning and community extraction. Without the AI key, search still returns validated source pages and does not invent community metadata. AIPING receives the search phrase and a short excerpt from each crawled public page. Page content is treated as untrusted input.

The browser calls only `/api/community-discovery`; it never receives the MCP URL, MCP token, SearXNG URL, or AIPING key. The API does not expose an MCP protocol endpoint. Production deployments should keep `/api/community-discovery` behind the application's authenticated session and enforce request limits at the ingress as well as in the application process. This project currently has a demo-only browser session and no server-side user authentication or database, so the local rate limit is per application process and client address.

Search output and extracted metadata live in a five-minute in-memory cache. Saved communities continue to use the existing versioned browser storage and are scoped to the current demo owner, consistent with the rest of this app.

## Smoke checks

1. Confirm `http://localhost:8080/search?q=Hong%20Kong%20AI&format=json` returns JSON from SearXNG.
2. Confirm the private searxNcrawl MCP endpoint lists one search tool and one crawl tool.
3. Configure `SEARXCRAWL_MCP_URL`, the optional bearer token, and `AIPING_API_KEY` on the BayLink server.
4. Open Communities, choose Discover, and search for `Hong Kong AI communities` or `香港摄影兴趣社群`.
5. Check that every result links to its original HTTPS source and that saving it only adds a link to External Communities.
