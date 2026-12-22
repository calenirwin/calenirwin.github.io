// A tightly scoped, idempotent setup helper for the one public portfolio hostname.
// No bearer tokens or unrelated account details are written to stdout or files.
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const HOST = 'calenirwin.com';
export async function ensureRum({ request, apply = false }) {
  const matches = [];
  let complete = false;
  for (let page = 1; page <= 100; page++) {
    const info = await request(`/rum/site_info/list?page=${page}&per_page=50`);
    if (!Array.isArray(info.result)) throw Error('Unexpected list response; stopped before mutation.');
    for (const site of info.result) {
      const hosts = [site.host, site.ruleset?.zone_name, ...(site.rules ?? []).map(rule => rule.host)].filter(Boolean);
      if (!hosts.length) throw Error('A site has no identifiable hostname; inspect manually before creating.');
      if (hosts.includes(HOST)) matches.push(site);
    }
    const pages = info.result_info?.total_pages;
    if (Number.isInteger(pages) ? page >= pages : info.result.length === 0) { complete = true; break; }
  }
  if (!complete || matches.length > 1) throw Error('Incomplete or ambiguous site listing; stopped before mutation.');
  if (matches.length === 1) {
    const site = matches[0];
    if (site.auto_install !== false) throw Error('Existing site may auto-inject the beacon; inspect settings before adding manual installation.');
    return { status: 'existing', publicToken: site.site_token };
  }
  if (!apply) return { status: 'missing' };
  const created = await request('/rum/site_info', { method: 'POST', body: JSON.stringify({ host: HOST, auto_install: false }) });
  if (!created.result || created.result.auto_install !== false) throw Error('Creation result uncertain; list again before retrying.');
  return { status: 'created', publicToken: created.result.site_token };
}
async function cli() {
  const account = process.env.CLOUDFLARE_ACCOUNT_ID, secret = process.env.CLOUDFLARE_API_TOKEN;
  if (!/^[a-f0-9]{32}$/i.test(account ?? '') || !secret) throw Error('Provide account ID and scoped Cloudflare API token through environment variables.');
  const args = process.argv.slice(2), apply = args.includes('--apply');
  const idx = args.indexOf('--write-public-token'), path = idx === -1 ? null : args[idx + 1];
  if (idx !== -1 && (!path || path.startsWith('--'))) throw Error('Supply a file path after --write-public-token.');
  if (args.some((arg, i) => !['--apply', '--write-public-token'].includes(arg) && !(idx >= 0 && i === idx + 1))) throw Error('Unknown argument.');
  const request = async (suffix, options = {}) => {
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}${suffix}`, { ...options,
      headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' } });
    // Do not log the response body, headers, account ID or credential on errors.
    if (!res.ok) throw Error(`Cloudflare API HTTP ${res.status}; list requires Account Settings Read, creation requires Account Settings Write.`);
    const json = await res.json();
    if (!json.success) throw Error('Cloudflare API did not confirm success.');
    return json;
  };
  const result = await ensureRum({ request, apply });
  if (path && result.status !== 'missing') {
    if (!/^[a-f0-9]{32}$/i.test(result.publicToken ?? '')) throw Error('Missing or unexpected public site-token format.');
    await writeFile(path, result.publicToken + '\n', { flag: 'wx', mode: 0o600 });
  }
  console.log(`Web Analytics for ${HOST}: ${result.status}.`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) cli().catch(error => { console.error(error.message); process.exitCode = 1; });
