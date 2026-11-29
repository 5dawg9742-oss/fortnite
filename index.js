export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = {
      "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "*",
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Max-Age": "86400"
    };
    if (request.method === "OPTIONS") return new Response(null, {headers:cors});
    const respond = (body, status=200) => new Response(body, {
      status, headers: {...cors, "Content-Type":"application/json"}
    });
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";

    // KV stores exact-IP bans. Configure the BANS binding in wrangler.toml.
    const banned = await env.BANS.get("banned", "json") || [];
    if (banned.includes(ip)) {
      if (url.pathname === "/visit" && request.method === "POST") {
        await discord(env, "⛔ Blocked visit attempt", [
          ["IP address", ip], ["Path", url.pathname], ["Time (UTC)", new Date().toISOString()]
        ], 0xED4245);
      }
      return new Response("Access denied.", {status:403, headers:cors});
    }

    if (url.pathname === "/visit" && request.method === "POST") {
      let data = {};
      try { data = await request.json(); } catch {}
      const page = String(data.page || "/").slice(0, 200);
      const ua = String(request.headers.get("User-Agent") || "Unknown").slice(0, 250);
      // Cloudflare's edge may provide country/region headers. Region is not guaranteed.
      const country = request.cf?.country || "Unavailable";
      const region = request.cf?.region || "Unavailable";
      await discord(env, "🌐 Website visit", [
        ["IP address", ip], ["Country", country], ["Region", region],
        ["Page", page], ["Opened at (UTC)", new Date().toISOString()],
        ["Browser / device", ua]
      ]);
      return new Response(null, {status:204, headers:cors});
    }

    if (url.pathname === "/admin/bans") {
      if (!authorized(request, env)) return respond({error:"Unauthorized"},401);
      if (request.method === "GET") return respond({banned});
      if (request.method === "POST") {
        let data = {};
        try { data = await request.json(); } catch {}
        const target = String(data.ip || "").trim();
        if (!validIp(target)) return respond({error:"Enter a valid IPv4 or IPv6 address."},400);
        if (!banned.includes(target)) banned.push(target);
        await env.BANS.put("banned", JSON.stringify(banned));
        await discord(env, "🔨 IP banned", [["IP address", target]]);
        return respond({ok:true,banned});
      }
    }
    if (url.pathname.startsWith("/admin/bans/") && request.method === "DELETE") {
      if (!authorized(request, env)) return respond({error:"Unauthorized"},401);
      const target = decodeURIComponent(url.pathname.slice("/admin/bans/".length));
      const next = banned.filter(x => x !== target);
      await env.BANS.put("banned", JSON.stringify(next));
      return respond({ok:true,banned:next});
    }
    return respond({error:"Not found"},404);
  }
};

function authorized(request, env) {
  return Boolean(env.ADMIN_API_KEY) &&
    request.headers.get("Authorization") === `Bearer ${env.ADMIN_API_KEY}`;
}
function validIp(ip) {
  if (!ip || ip.length > 45 || /[^0-9a-fA-F:.]/.test(ip)) return false;
  return ip.includes(".") || ip.includes(":");
}
async function discord(env, title, pairs, color=0x5865F2) {
  if (!env.DISCORD_WEBHOOK_URL) return;
  const fields = pairs.map(([name,value]) => ({name, value:String(value).slice(0,1000), inline:false}));
  try {
    await fetch(env.DISCORD_WEBHOOK_URL, {
      method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({embeds:[{title,color,fields,timestamp:new Date().toISOString(),footer:{text:"Website security / usage log"}}]})
    });
  } catch (error) { console.error("Discord webhook failed", error); }
}
