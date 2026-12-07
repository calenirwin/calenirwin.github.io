// Whether this build is served next to the API Worker. The Cloudflare workflows set
// PUBLIC_SITE_API=true; the GitHub Pages build has no /api, so the apps skip the
// request (and its 404) and show their resting states. `npm run dev` proxies /api.
export const hasApi = import.meta.env.DEV || import.meta.env.PUBLIC_SITE_API === 'true';
