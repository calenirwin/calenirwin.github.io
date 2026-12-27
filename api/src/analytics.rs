//! Anonymous, allowlisted portfolio metrics. No public query endpoint, user IDs,
//! IP fields, cookies or raw paths. The runtime switch defaults to disabled.
use futures_util::StreamExt;
use serde::Deserialize;
use worker::*;

const ORIGIN: &str = "https://calenirwin.com";
const MAX_BODY: usize = 512;
const SECTIONS: &[&str] = &["home", "about", "projects", "writing"];
const PROJECTS: &[&str] = &["glatisant", "composable-engineering", "dumb-gull"];
const STYLES: &[&str] = &["sculpt", "gouache", "low-poly", "shonen", "woodcut", "16-bit", "felt", "stained-glass", "sunday-comics", "champion", "duelist", "chibi-cel", "chibi-pixel", "chibi-round"];
const THEMES: &[&str] = &["dusk", "quest", "north", "coast", "folly", "christmas"];
const FONTS: &[&str] = &["northstar", "autograph", "velocity", "blackletter", "arcade", "bubble", "deco", "brush", "disco", "groove", "runway", "wide", "folio", "novel", "storybook", "legend", "marquee", "classic"];

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
struct Event {
    event: String,
    section: String,
    detail: Option<String>,
    seconds: Option<u16>,
}
impl Event {
    fn valid(&self) -> bool {
        if !SECTIONS.contains(&self.section.as_str()) { return false; }
        let detail = self.detail.as_deref();
        let seconds = self.seconds;
        match self.event.as_str() {
            "deployment_probe" => self.section == "home" && detail.is_none() && seconds.is_none(),
            "section_view" => detail.is_none() && seconds.is_none(),
            "project_open" => self.section == "projects" && detail.is_some_and(|d| PROJECTS.contains(&d)) && seconds.is_none(),
            "active_time" => seconds.is_some_and(|s| (1..=120).contains(&s)) && detail.is_none(),
            "appearance_style" => detail.is_some_and(|d| STYLES.contains(&d)) && seconds.is_none(),
            "appearance_theme" => detail.is_some_and(|d| THEMES.contains(&d)) && seconds.is_none(),
            "appearance_font" => detail.is_some_and(|d| FONTS.contains(&d)) && seconds.is_none(),
            "appearance_roll" | "appearance_reset" => detail.is_none() && seconds.is_none(),
            "cv_click" => matches!(self.section.as_str(), "home" | "about") && detail.is_none() && seconds.is_none(),
            _ => false,
        }
    }
}

pub fn routes(router: Router<'_, ()>) -> Router<'_, ()> {
    router.post_async("/api/analytics/event", |req, ctx| async move { record(req, &ctx.env).await })
}

fn response(status: u16) -> Result<Response> {
    let res = Response::empty()?.with_status(status);
    res.headers().set("Access-Control-Allow-Origin", ORIGIN)?;
    res.headers().set("Cache-Control", "no-store")?;
    Ok(res)
}

async fn record(mut req: Request, env: &Env) -> Result<Response> {
    if req.headers().get("Origin")?.as_deref() != Some(ORIGIN) { return Response::error("Forbidden", 403); }
    if req.headers().get("Sec-GPC")?.as_deref() == Some("1") || req.headers().get("DNT")?.as_deref() == Some("1") { return response(204); }
    if env.var("PORTFOLIO_ANALYTICS_ENABLED").ok().map(|s| s.to_string()).as_deref() != Some("true") { return response(204); }
    if req.headers().get("Content-Type")?.as_deref() != Some("text/plain") { return response(415); }
    // Constant key limits aggregate abuse per Cloudflare location without storing an IP.
    // Origin is not authentication, so these anonymous interaction counts are approximate.
    if !env.rate_limiter("PORTFOLIO_ANALYTICS_LIMIT")?.limit("portfolio-v1".into()).await?.success { return response(429); }
    let mut body = Vec::new();
    let mut stream = req.stream()?;
    while let Some(chunk) = stream.next().await {
        let chunk = chunk?;
        if body.len() + chunk.len() > MAX_BODY { return response(413); }
        body.extend(chunk);
    }
    let event: Event = match serde_json::from_slice(&body) { Ok(event) => event, Err(_) => return response(400) };
    if !event.valid() { return response(400); }
    let dataset = env.analytics_engine("PORTFOLIO_ANALYTICS")?;
    AnalyticsEngineDataPointBuilder::new()
        .indexes(["portfolio-v1"])
        .blobs([event.event.as_str(), event.section.as_str(), event.detail.as_deref().unwrap_or("")])
        .doubles([1.0, f64::from(event.seconds.unwrap_or(0))])
        .write_to(&dataset)?;
    response(204)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn valid(s: &str) -> bool { serde_json::from_str::<Event>(s).is_ok_and(|e| e.valid()) }
    #[test]
    fn only_accept_bounded_events() {
        assert!(valid(r#"{"event":"project_open","section":"projects","detail":"glatisant"}"#));
        assert!(valid(r#"{"event":"project_open","section":"projects","detail":"composable-engineering"}"#));
        assert!(valid(r#"{"event":"project_open","section":"projects","detail":"dumb-gull"}"#));
        assert!(!valid(r#"{"event":"project_open","section":"projects","detail":"pellinore"}"#));
        assert!(valid(r#"{"event":"active_time","section":"projects","seconds":120}"#));
        assert!(!valid(r#"{"event":"active_time","section":"projects","detail":"glatisant","seconds":120}"#));
        assert!(valid(r#"{"event":"appearance_theme","section":"home","detail":"dusk"}"#));
        assert!(valid(r#"{"event":"appearance_theme","section":"home","detail":"christmas"}"#));
        assert!(!valid(r#"{"event":"active_time","section":"home","seconds":121}"#));
        assert!(!valid(r#"{"event":"section_view","section":"home","email":"foo@example.com"}"#));
        assert!(!valid(r#"{"event":"project_open","section":"projects","detail":"https://example.com/private"}"#));
        assert!(!valid(r#"{"event":"appearance_theme","section":"home","detail":"unlisted"}"#));
        assert!(valid(r#"{"event":"appearance_roll","section":"home"}"#));
        assert!(!valid(r#"{"event":"appearance_roll","section":"home","detail":"quest"}"#));
        assert!(valid(r#"{"event":"cv_click","section":"home"}"#));
        assert!(valid(r#"{"event":"cv_click","section":"about"}"#));
        assert!(!valid(r#"{"event":"cv_click","section":"projects"}"#));
        assert!(!valid(r#"{"event":"cv_click","section":"about","detail":"unexpected"}"#));
    }
}
