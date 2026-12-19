const allowedOrigins = new Set([
  "https://basestudios.org",
  "https://www.basestudios.org",
  "http://localhost:5500",
  "http://127.0.0.1:5500",
]);

export function corsHeaders(origin: string | null): HeadersInit {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
  if (origin && allowedOrigins.has(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

export function jsonResponse(body: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

export function optionsResponse(origin: string | null): Response {
  return new Response("ok", { headers: corsHeaders(origin) });
}
