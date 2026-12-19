export function onRequest({ request }) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } });
  }

  return new Response(null, {
    status: 302,
    headers: { location: "/esora/gift-boost-3", "cache-control": "no-store" },
  });
}
