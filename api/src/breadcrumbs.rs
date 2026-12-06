//! Breadcrumbs: fresh feed items for the crumbs on a trail.
//!
//! `GET /api/breadcrumbs/feed?ids=a,b,c` returns `{ fetchedAt, items }`, newest first.
//! Only feeds listed in the site's own `/breadcrumbs/crumbs.json` (built from
//! `content/breadcrumbs/*.json`) can be fetched, so this is never an open proxy.
//! Each feed is cached for 30 minutes in the Cache API; nothing is stored in D1 yet.

use futures_util::future::join_all;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use worker::*;

const MAX_IDS: usize = 40;
const PER_FEED: usize = 8;
const MAX_ITEMS: usize = 160;
const FEED_TTL: u32 = 30 * 60;
const USER_AGENT: &str = "calenirwin.com Breadcrumbs (+https://calenirwin.com/breadcrumbs/)";

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Item {
    pub source: String,
    pub title: String,
    pub url: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub published: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub summary: Option<String>,
}

#[derive(Deserialize)]
struct Crumb {
    feed: String,
}

#[derive(Deserialize)]
struct Crumbs {
    feeds: HashMap<String, Crumb>,
}

pub fn routes(router: Router<'_, ()>) -> Router<'_, ()> {
    router.get_async("/api/breadcrumbs/feed", feed)
}

async fn feed(req: Request, ctx: RouteContext<()>) -> Result<Response> {
    let url = req.url()?;
    let wanted = url
        .query_pairs()
        .find(|(k, _)| k == "ids")
        .map(|(_, v)| parse_ids(&v))
        .unwrap_or_default();
    if wanted.is_empty() {
        return Response::error("Pass ?ids= with one or more crumb ids", 400);
    }

    // The allow-list comes from the static build, served by the assets binding.
    let mut allow = ctx
        .env
        .assets("ASSETS")?
        .fetch("https://assets.local/breadcrumbs/crumbs.json", None)
        .await?;
    let crumbs: Crumbs = allow.json().await?;

    let jobs = wanted
        .iter()
        .filter_map(|id| crumbs.feeds.get(id).map(|c| (id.clone(), c.feed.clone())))
        .map(|(id, feed)| async move { cached_items(&id, &feed).await.unwrap_or_default() });
    let mut items: Vec<Item> = join_all(jobs).await.into_iter().flatten().collect();
    items.sort_by(|a, b| b.published.cmp(&a.published));
    items.truncate(MAX_ITEMS);

    let body = serde_json::json!({ "fetchedAt": String::from(js_sys::Date::new_0().to_iso_string()), "items": items });
    let mut res = Response::from_json(&body)?;
    res.headers_mut().set("cache-control", "public, max-age=300")?;
    Ok(res)
}

/// One feed's items, from the edge cache when fresh, otherwise fetched and parsed.
async fn cached_items(id: &str, feed: &str) -> Result<Vec<Item>> {
    let cache = Cache::default();
    let key = format!("https://breadcrumbs.cache/{}?{}", urlencode(feed), urlencode(id));
    if let Some(mut hit) = cache.get(key.as_str(), false).await? {
        if let Ok(items) = hit.json::<Vec<Item>>().await {
            return Ok(items);
        }
    }

    let headers = Headers::new();
    headers.set("user-agent", USER_AGENT)?;
    headers.set("accept", "application/rss+xml, application/atom+xml, application/xml;q=0.9, */*;q=0.5")?;
    let mut init = RequestInit::new();
    init.with_headers(headers);
    let mut res = Fetch::Request(Request::new_with_init(feed, &init)?).send().await?;
    if res.status_code() >= 400 {
        return Ok(vec![]);
    }
    let items = parse_feed(&res.bytes().await?, id);

    let mut stored = Response::from_json(&items)?;
    stored.headers_mut().set("cache-control", &format!("public, max-age={FEED_TTL}"))?;
    cache.put(key.as_str(), stored).await.ok();
    Ok(items)
}

/// Crumb ids from `?ids=a,b,c`: lowercase slugs only, deduplicated, capped.
pub fn parse_ids(raw: &str) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for id in raw.split(',').map(str::trim) {
        let ok = !id.is_empty() && id.len() <= 64 && id.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-');
        if ok && !out.iter().any(|x| x == id) {
            out.push(id.to_string());
        }
        if out.len() == MAX_IDS {
            break;
        }
    }
    out
}

/// Parses RSS, Atom or JSON Feed into plain-text items with http(s) links only.
pub fn parse_feed(bytes: &[u8], source: &str) -> Vec<Item> {
    let Ok(feed) = feed_rs::parser::parse(bytes) else { return vec![] };
    feed.entries
        .into_iter()
        .take(PER_FEED)
        .filter_map(|e| {
            let url = e
                .links
                .iter()
                .find(|l| l.rel.as_deref().is_none_or(|r| r == "alternate"))
                .map(|l| l.href.clone())?;
            if !(url.starts_with("https://") || url.starts_with("http://")) {
                return None;
            }
            let title = plain(&e.title?.content, 200);
            if title.is_empty() {
                return None;
            }
            let summary = e
                .summary
                .map(|s| s.content)
                .or_else(|| e.content.and_then(|c| c.body))
                .map(|s| plain(&s, 240))
                .filter(|s| !s.is_empty());
            let published = e.published.or(e.updated).map(|d| d.timestamp().to_string());
            Some(Item { source: source.to_string(), title, url, published, summary })
        })
        .collect()
}

/// Strips tags, decodes the common entities, collapses whitespace and trims to `max` chars.
pub fn plain(html: &str, max: usize) -> String {
    let mut text = String::with_capacity(html.len());
    let mut in_tag = false;
    for c in html.chars() {
        match c {
            '<' => in_tag = true,
            '>' if in_tag => {
                in_tag = false;
                text.push(' ');
            }
            _ if !in_tag => text.push(c),
            _ => {}
        }
    }
    let text = text
        .replace("&nbsp;", " ")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&#8217;", "\u{2019}")
        .replace("&amp;", "&");
    let words: Vec<&str> = text.split_whitespace().collect();
    let text = words.join(" ");
    if text.chars().count() <= max {
        return text;
    }
    let cut: String = text.chars().take(max - 1).collect();
    format!("{}…", cut.trim_end())
}

fn urlencode(s: &str) -> String {
    s.bytes()
        .map(|b| match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'.' | b'_' | b'~' => (b as char).to_string(),
            _ => format!("%{b:02X}"),
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ids_are_slugs_deduplicated_and_capped() {
        assert_eq!(parse_ids("rust, rust,AI,ok-1,,../etc"), vec!["rust", "ok-1"]);
        let many = (0..100).map(|i| format!("n{i}")).collect::<Vec<_>>().join(",");
        assert_eq!(parse_ids(&many).len(), MAX_IDS);
    }

    #[test]
    fn plain_strips_markup_and_trims() {
        assert_eq!(plain("<p>Hello&nbsp;<b>world</b> &amp; friends</p>", 100), "Hello world & friends");
        assert_eq!(plain("abcdefghij", 5), "abcd…");
    }

    #[test]
    fn parses_atom_and_rss_and_drops_unsafe_links() {
        let atom = br#"<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>t</title>
          <entry><title>First</title><link href="https://example.com/1"/><updated>2026-12-05T10:00:00Z</updated><summary>&lt;p&gt;Hi&lt;/p&gt;</summary><id>1</id></entry>
          <entry><title>Bad</title><link href="javascript:alert(1)"/><id>2</id><updated>2026-12-05T10:00:00Z</updated></entry></feed>"#;
        let items = parse_feed(atom, "x");
        assert_eq!(items.len(), 1);
        assert_eq!(items[0].url, "https://example.com/1");
        assert_eq!(items[0].summary.as_deref(), Some("Hi"));
        assert_eq!(items[0].published.as_deref(), Some("2026-12-05T10:00:00Z"));

        let rss = br#"<rss version="2.0"><channel><title>t</title><item><title>Post</title><link>https://example.com/p</link><pubDate>Fri, 04 Dec 2026 09:00:00 GMT</pubDate></item></channel></rss>"#;
        let items = parse_feed(rss, "y");
        assert_eq!(items[0].source, "y");
        assert_eq!(items[0].title, "Post");
    }
}
