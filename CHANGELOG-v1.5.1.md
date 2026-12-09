# MUJABOT v1.5.1 — Image upstream timeout diagnosis

- Confirmed from Vercel production runtime logs that `/api/engine/image` was aborted by MUJABOT after exactly 90,009 ms (`TimeoutError`), not by a failed Vercel build.
- Confirmed the deployed status endpoint returned `configured=true`, `reachable=true`, image credit balance `3.8`, image cost `0.5`, and `imageModelAvailable=true`. This confirms the API key/credit endpoint and model availability check, but it does not prove a real image generation will complete.
- Increased the synchronous Nano Banana Pro 2.1 upstream wait from 90 to 270 seconds and configured the route for a 300-second Vercel Function limit.
- Added safe request diagnostics (reference present/size, aspect, prompt length, timeout) without logging prompt text, image content, or API secrets.
- Prevented the Studio Pose retry button from re-submitting an ambiguous timed-out paid generation. The card now instructs users to check provider history/credit first.
- Kept the API's single-attempt behavior: no automatic duplicate paid generation.

The upstream image service remains synchronous according to the supplied API documentation. This patch gives it more time; it cannot force the upstream provider to finish if its own generation service is stuck.
