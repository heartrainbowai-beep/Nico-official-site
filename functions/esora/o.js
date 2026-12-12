const target = "https://app-link.oshi-ai.com/share/01JRD5D7QMYZWCGJWDDZ0SNTE2/01KT0W1MAN18E9QFTS3H7ETQ2Q?openExternalBrowser=true";

export function onRequest({ request }) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } });
  }

  return new Response(null, {
    status: 302,
    headers: { location: target, "cache-control": "no-store" },
  });
}
