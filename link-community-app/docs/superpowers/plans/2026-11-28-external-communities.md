# External Communities Implementation Plan

> **For agentic workers:** Execute inline in the current BayLink checkout. Track each step with the checkbox below and validate the deliverable before moving on.

**Goal:** Add truthful external-community link management, detail views, feed filtering, and demo-only AI source discovery inside the existing BayLink app.

**Architecture:** Keep the five-item navigation and extend the existing Communities screen with internal/external categories. Put platform detection, URL validation, persistence, and connector contracts in focused modules. Keep external models separate from internal `Community` and `Post` data, and label any seeded external content as Demo.

**Tech Stack:** Vite, React, TypeScript, CSS, browser `localStorage`, Node built-in test runner, current AIPing service.

**Spec:** `docs/superpowers/specs/2026-11-28-external-communities-design.md`

## Global Constraints

- Do not change the five primary navigation items or the current Liquid Glass design system.
- Do not fetch, scrape, or open a submitted invitation URL for metadata discovery.
- Only HTTPS links without embedded credentials are valid; links saved locally are not platform-authorized connections.
- Only real synchronization may set `lastSyncAt`; demo content carries an explicit `isDemo` marker and source attribution.
- Keep AI inputs limited to explicitly available content and never pass invite URLs or tokens to the AI API.
- Preserve existing uncommitted BayLink and AIPing changes.

## File Structure

- Create `src/services/externalCommunities.js` and `src/services/externalCommunities.d.ts` for external community/content/connection types, platform detection, URL validation, local persistence, and Connector/Adapter interfaces.
- Create `src/services/externalCommunities.test.js` for Node tests of URL recognition, validation, data migration, and removal behavior using injected storage.
- Create `src/data/externalDemo.ts` for clearly marked, synthetic example content with source attribution and no fabricated platform URLs.
- Modify `src/App.tsx` to wire Communities categories, add/list/detail/remove flows, Feed source filtering, and the AI demo search/summary/event tools.
- Modify `src/styles.css` with responsive styles that extend existing cards, tabs, labels, and modal patterns.
- Modify `package.json` only if the test command needs to include the new service tests.

---

### Task 1: Model external communities and build safe link services

**Interfaces:**

- `ExternalPlatform` is `'telegram' | 'discord' | 'whatsapp' | 'other'`.
- `ExternalCommunity` includes `id`, `ownerId`, `platform`, `externalCommunityId`, `name`, `description`, `avatarUrl`, `externalUrl`, `connectionStatus`, `permissionScope`, `profileSource`, `isDemo`, `createdAt`, `updatedAt`, and optional `lastSyncAt`.
- `ExternalCommunityContent` includes community ID, `contentType`, optional author, content, optional original URL/time/sync time, access level, and `isDemo`.
- Export `detectPlatform(url)`, `validateExternalLink(url)`, `createExternalCommunity(input, now)`, `readExternalCommunities(storage, ownerId)`, `saveExternalCommunity(storage, community)`, and `removeExternalCommunity(storage, id, ownerId)`.
- Export `ExternalCommunityAdapter` with `detectPlatform`, `validateLink`, `connectCommunity`, `fetchCommunityInfo`, `fetchAuthorizedMessages`, `syncCommunityContent`, and `disconnectCommunity`. Current adapters implement detection and validation only. Unsupported operations return a typed unavailable result.

- [ ] Write tests for recognized platform hosts, unknown HTTPS hosts, invalid protocols, malformed URLs, owner-scoped reads/removal, persistence round trips, and cache deletion.
- [ ] Run `node --test src/services/externalCommunities.test.js` and confirm the missing service causes the new tests to fail.
- [ ] Implement the service with an injected storage interface so tests do not require browser globals. Parse and normalize the URL without making network requests. Store records under a versioned key and treat malformed stored JSON as an empty collection.
- [ ] Re-run `node --test src/services/externalCommunities.test.js` and confirm all service tests pass.

### Task 2: Add demo content and Communities external-community flows

**Interfaces:**

- `externalDemo.ts` exports `externalDemoContent: ExternalCommunityContent[]`; every item has `isDemo: true`, `accessLevel: 'demo'`, no fabricated message URL, and a source platform/community/time.
- `ExternalCommunitiesPage` receives owner ID, communities, callbacks to add/remove/open, and search/filter state.
- `ExternalCommunityDetail` receives one saved `ExternalCommunity`, available demo content filtered for that community, and back/remove callbacks.

- [ ] Add synthetic demo content with visible display labels “Demo content” and source attribution. Keep examples separate from user-saved records.
- [ ] Extend `Screen` with `external-detail`; store external records in a safe browser storage hook or root state initialized from the versioned storage service. Use a stable demo owner ID because no authentication exists.
- [ ] Add My Communities / External Communities tabs to Communities. Keep existing internal community cards, discovery cards, and create-community flow intact. Add an external discovery entry in the existing discovery section.
- [ ] Implement an Add External Community modal with URL, optional display name, and optional user-written description. Validate locally, show detected platform, and say when the platform profile cannot be read. Save with `link_saved` or `authorization_required` status, never `connected`.
- [ ] Implement external cards with platform icon/name, status, content types, search, status filter, detail navigation, and remove action. Show sync time only when the record has an actual `lastSyncAt` value.
- [ ] Implement detail sections for Overview, Announcements, Public Messages, Shared Resources, and Events. Render only explicitly marked Demo examples in the demo section. Show Public, Authorized, Demo, and Unavailable labels accurately. Add a safe external link to the original URL.
- [ ] Run `npm run build` and `npm run test:api` to preserve the current AI integration and internal screens.

### Task 3: Integrate external content into Feed and AI Assistant

**Interfaces:**

- Feed filter values are `all`, `internal`, and `external`.
- External feed cards always render platform, community name, original author when available, original timestamp when available, content, source link state, and Demo label.
- Assistant modes include external search, cross-community summary, and event discovery. In this release they search only `externalDemoContent` and show source attribution.

- [ ] Extend `FeedPage` to merge existing internal posts and explicit demo content according to All / My Communities / External Communities filters. Keep internal `PostCard` unchanged and create an external-only card component to protect source identity.
- [ ] Add assistant tabs and search input for external search, cross-community summary, and event discovery. Restrict input candidates to demo content marked available, filter by the user's saved connections, and show “Demo” beside every result and citation.
- [ ] Do not call `/api/ai` for demo external content. Keep AIPing requests limited to its current plan and recommendation tasks until real authorization and owner-scoped server storage exist.
- [ ] Run service tests, API tests, and production build.

### Task 4: Responsive styling and end-to-end verification

- [ ] Add styles for category tabs, external cards, platform marks, status/access labels, detail source rows, external feed cards, and assistant results using existing colors, borders, spacing, and glass surfaces.
- [ ] Add mobile breakpoints for filter wrapping, card stacking, modal scrolling, detail actions, and source links. Preserve the five-item mobile navigation.
- [ ] Start Vite with `npm run dev -- --host 127.0.0.1` and exercise add, invalid URL, duplicate URL, search, filter, detail, open original link, remove, reload persistence, and all feed filters.
- [ ] Check mobile width at 390 px and desktop width at 1280 px in the browser. Verify no horizontal overflow and confirm existing Communities, Feed, Events, Assistant, and Profile navigation still works.
- [ ] Run `npm run build`, `npm run test:api`, `node --test src/services/externalCommunities.test.js`, and `git diff --check`.
