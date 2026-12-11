const upstream = new URL("https://nico-kohaku-ballot.heart-rainbow-ai.chatgpt.site/esora/api/kohaku-vote");
const cookiePattern = /^esora_kohaku_(?:trial|live)_2026=[a-f0-9-]{36}$/;

function reply(error, status) {
  return Response.json({ error }, { status, headers: { "cache-control": "no-store", "x-robots-tag": "noindex" } });
}

export async function onRequest({ request }) {
  const url = new URL(request.url);
  if (url.searchParams.has("results")) return reply("Not found", 404);
  if (request.method !== "GET" && request.method !== "POST") return reply("Method not allowed", 405);
  const headers = new Headers({ accept: "application/json" });
  const cookies = (request.headers.get("cookie") || "").split(/;\s*/).filter((value) => cookiePattern.test(value));
  if (cookies.length) headers.set("cookie", cookies.join("; "));
  const receipt = request.headers.get("x-kohaku-receipt") || "";
  if (/^[a-f0-9-]{36}\.[a-f0-9]{64}$/.test(receipt)) headers.set("x-kohaku-receipt", receipt);
  const init = { method: request.method, headers, redirect: "manual" };

  try {
    if (request.method === "POST") {
      if (request.headers.get("origin") !== url.origin) return reply("Invalid origin", 403);
      if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return reply("JSON required", 415);
      const round = request.headers.get("x-kohaku-round");
      if (round !== "trial" && round !== "live") return reply("Voting round changed", 409);
      if (Number(request.headers.get("content-length")) > 2048) return reply("Payload too large", 413);
      init.body = await request.text();
      if (init.body.length > 2048) return reply("Payload too large", 413);
      headers.set("origin", upstream.origin);
      headers.set("content-type", "application/json");
      headers.set("x-kohaku-round", round);
    }
    const result = await fetch(upstream, init);
    const type = result.headers.get("content-type");
    if (!type?.startsWith("application/json")) return reply("Voting service unavailable", 503);
    const responseHeaders = new Headers({ "content-type": type, "cache-control": "no-store", "x-robots-tag": "noindex" });
    const cookie = result.headers.get("set-cookie");
    if (cookie && cookiePattern.test(cookie.split(";", 1)[0])) responseHeaders.set("set-cookie", cookie);
    return new Response(result.body, { status: result.status, headers: responseHeaders });
  } catch {
    return reply("Voting service unavailable", 503);
  }
}
