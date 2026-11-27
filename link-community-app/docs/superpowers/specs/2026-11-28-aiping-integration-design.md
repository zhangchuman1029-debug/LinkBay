# BayLink AIPing API Integration

## Goal

Replace the simulated AI activity planning, translation, and community recommendation behavior with requests to AIPing while retaining the current assistant page layout and existing community data.

## Architecture

- Add a Vercel serverless function at `/api/ai` as the only server-side gateway to AIPing.
- The function sends non-streaming chat-completion requests to `https://aiping.cn/api/v1/chat/completions` with the `Authorization: Bearer` header.
- Read the AIPing credential from `AIPING_API_KEY` and the one configurable text model ID from `AIPING_MODEL`. Keep both out of the browser bundle and source control.
- Use `.env.local` for local secrets and Vercel environment variables for deployments. Document required values in a non-secret example file.
- Keep the frontend talking only to the same-origin `/api/ai` endpoint. Use the Vercel development runtime for local end-to-end testing of serverless functions.

## Request and response flow

The endpoint accepts a fixed task discriminator and task-specific input. It does not accept arbitrary system prompts or a model override from the browser.

- `plan`: accept the existing activity type, participant count, budget, and city. Ask the model for a JSON plan compatible with the existing activity-plan card, then validate and render those fields in the current card.
- `translate`: accept text and the selected target language. Return the translated text in the existing translation result surface.
- `recommend`: use the current user's selected interests and the existing community records as context. Ask the model to rank and explain only supplied community IDs. The client resolves those IDs back to existing records; unknown IDs are discarded.

The endpoint validates task inputs and model output. The client shows a loading state during a request and a recoverable error when configuration, network access, or upstream generation fails. It preserves existing navigation and interaction behavior outside these AI actions.

## Security and cost controls

- Never expose `AIPING_API_KEY` to client code, HTML, or browser-visible configuration.
- Limit request size, accepted task fields, and generated token count. Return a generic client error while keeping provider credentials and raw upstream diagnostics in server logs only.
- The app currently has no account system, so the design does not claim per-user authorization or rate limiting. Create a dedicated AIPing key for BayLink and set a monthly quota in AIPing; its documentation says keys support fixed and monthly-refreshing limits.
- AIPing's account quota is the cost ceiling for public requests. Platform-level request throttling can be added later if deployment traffic requires it.

## Model selection

One text chat-completion model is sufficient for all three tasks. The model ID remains configurable so the account owner can choose an available Chinese-capable model from AIPing without a code change. No embedding, image, or audio model is required for the current data and UI.

## Verification

- Verify task validation and response mapping for plan, translation, and recommendation.
- Verify missing credentials, malformed model output, upstream failure, and oversized input return safe errors.
- Run the production build and exercise the serverless endpoint locally with the Vercel development runtime.
- A live AIPing call requires a user-configured API key and model ID; no key is stored in the repository or requested in chat.

## References

- [AIPing text model API](https://aiping.cn/docs/API/text-models)
- [AIPing API key and quota guidance](https://aiping.cn/docs/API/API-Key)
