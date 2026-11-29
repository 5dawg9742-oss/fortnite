# GitHub Pages + Cloudflare Worker Discord visitor tracker

This project separates the static website (GitHub Pages) from the private API (Cloudflare Workers). The Discord webhook and admin key stay server-side.

## 1. Publish the site on GitHub Pages

1. Create a GitHub repository named `visitor-tracker`.
2. Upload the contents of the `site/` folder to the repository root (so `index.html` is at the root).
3. In repository Settings → Pages, choose **Deploy from a branch**, select `main` and `/ (root)`, then Save.
4. Your site will be `https://YOUR-GITHUB-USERNAME.github.io/visitor-tracker/`.

## 2. Create the Cloudflare backend

1. Sign up at https://dash.cloudflare.com/ and open Workers & Pages.
2. Create a KV namespace named `BANS`.
3. Install Wrangler locally: `npm install -g wrangler`, then `wrangler login`.
4. In `worker/wrangler.toml`, replace `REPLACE_WITH_YOUR_KV_NAMESPACE_ID` with the namespace ID shown by Cloudflare.
5. Replace `YOUR-GITHUB-USERNAME` in `ALLOWED_ORIGIN` with your GitHub username.
6. From the `worker/` directory, run `wrangler secret put DISCORD_WEBHOOK_URL` and paste your Discord webhook URL.
7. Run `wrangler secret put ADMIN_API_KEY` and paste a long random secret.
8. Run `wrangler deploy`. Copy the Worker URL, such as `https://visitor-tracker-api.YOUR-SUBDOMAIN.workers.dev`.

## 3. Connect the site to the Worker

In `site/index.html`, replace `https://YOUR-WORKER-SUBDOMAIN.workers.dev` with your actual Worker URL.
Commit and push the updated `index.html` to GitHub. GitHub Pages will redeploy.

## 4. Manage IP bans

Use the Worker URL and your admin secret. Examples:

```bash
# Ban one exact IP
curl -X POST "https://YOUR-WORKER.workers.dev/admin/bans" \
  -H "Authorization: Bearer YOUR_ADMIN_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"ip":"203.0.113.10"}'

# List banned IPs
curl "https://YOUR-WORKER.workers.dev/admin/bans" \
  -H "Authorization: Bearer YOUR_ADMIN_API_KEY"

# Unban an IP (IPv6 punctuation may need URL encoding)
curl -X DELETE "https://YOUR-WORKER.workers.dev/admin/bans/203.0.113.10" \
  -H "Authorization: Bearer YOUR_ADMIN_API_KEY"
```

## Notes

- This implements exact-IP bans, not CIDR range bans. Use Cloudflare WAF/firewall rules for network ranges.
- Cloudflare provides the connecting IP in `CF-Connecting-IP`; do not accept a client-supplied IP header.
- Region availability depends on Cloudflare's request metadata. State/region may be unavailable or coarse.
- A GitHub Pages static site cannot itself enforce a visitor block before the page loads. The Worker API rejects blocked requests; for whole-site blocking, proxy the domain through Cloudflare and add an edge/WAF rule.
- Keep webhook URLs and admin secrets private. Never commit secrets into GitHub.
- IP addresses and browser details can be personal data. Keep the Discord channel private, set retention limits, and provide a clear privacy notice consistent with applicable laws.
