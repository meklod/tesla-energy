const cloudFunctions = {
    "/api/cloud/read": "tesla_energy_guest_read",
    "/api/cloud/save": "tesla_energy_guest_save",
};

function json(value, status) {
    return Response.json(value, { status, headers: { "Cache-Control": "private, no-store" } });
}

export function createWorker(page) {
    return {
        async fetch(request, env) {
            const { pathname } = new URL(request.url);
            if (!request.headers.get("oai-authenticated-user-id")) {
                return json({ message: "Jelentkezz be a Tesla Energy megnyitásához." }, 401);
            }

            if (pathname === "/" || pathname === "/index.html") {
                if (request.method !== "GET" && request.method !== "HEAD") {
                    return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
                }
                return new Response(request.method === "HEAD" ? null : page, {
                    headers: {
                        "Content-Type": "text/html; charset=utf-8",
                        "Cache-Control": "private, no-store",
                    },
                });
            }

            if (!Object.hasOwn(cloudFunctions, pathname)) return new Response(null, { status: 404 });
            if (request.method !== "POST") {
                return new Response(null, { status: 405, headers: { Allow: "POST" } });
            }
            const fetchSite = request.headers.get("Sec-Fetch-Site");
            if (fetchSite && fetchSite !== "same-origin") {
                return json({ message: "A művelet a Tesla Energy oldaláról érhető el." }, 403);
            }
            if (request.headers.get("Content-Type")?.split(";")[0].trim() !== "application/json") {
                return json({ message: "Érvénytelen felhős kérés." }, 415);
            }
            if (!env.TESLA_SUPABASE_URL || !env.TESLA_SUPABASE_KEY || !env.TESLA_SHARED_INVITE) {
                return json({ message: "A felhőszinkron beállítása hiányzik." }, 503);
            }

            const args = { access_code: env.TESLA_SHARED_INVITE };
            if (pathname === "/api/cloud/save") {
                const body = await request.json().catch(() => null);
                if (!body?.new_payload || !Object.hasOwn(body, "expected_version")) {
                    return json({ message: "Hiányos felhős mentés." }, 400);
                }
                args.new_payload = body.new_payload;
                args.expected_version = body.expected_version;
            }

            try {
                const response = await fetch(new URL(`/rest/v1/rpc/${cloudFunctions[pathname]}`, env.TESLA_SUPABASE_URL), {
                    method: "POST",
                    headers: { apikey: env.TESLA_SUPABASE_KEY, "Content-Type": "application/json" },
                    body: JSON.stringify(args),
                    redirect: "error",
                    signal: AbortSignal.timeout(12000),
                });
                return new Response(response.body, {
                    status: response.status,
                    headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store" },
                });
            } catch {
                return json({ message: "A közös felhő átmenetileg nem érhető el." }, 502);
            }
        },
    };
}
