const target = "https://nico-year-end-2026-owner-preview.heart-rainbow-ai.chatgpt.site/";

export function onRequest({ request }) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } });
  }

  return new Response(null, {
    status: 302,
    headers: { location: target, "cache-control": "no-store" },
  });
}
