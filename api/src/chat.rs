//! Site chat assistant: Claude Haiku with a two-tool harness (email Cale, book
//! time on his calendar), behind Turnstile, per-IP rate limits and a hard daily
//! spend cap.
//!
//! Routes:
//! - `GET  /api/chat/config`   what the widget may show (nothing when unconfigured)
//! - `POST /api/chat/session`  exchange a Turnstile token for a 1 hour session cookie
//! - `POST /api/chat`          one assistant turn

mod budget;
mod calendar;
mod email;
mod prompt;
mod security;

use budget::{Budget, Prices, Usage};
use chrono::{DateTime, Duration, Utc};
use chrono_tz::Tz;
use prompt::Abilities;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use worker::*;

const MAX_MESSAGES: usize = 30;
const MAX_USER_CHARS: usize = 2_000;
const MAX_TOTAL_CHARS: usize = 24_000;
const MAX_TOKENS: i64 = 2_048;
const MAX_ROUNDS: usize = 4;

pub fn routes(router: Router<'_, ()>) -> Router<'_, ()> {
    router
        .get_async("/api/chat/config", |_, ctx| async move { config(&ctx.env) })
        .post_async("/api/chat/session", |req, ctx| async move { guard(start_session(req, &ctx.env).await) })
        .post_async("/api/chat", |req, ctx| async move { guard(turn(req, &ctx.env).await) })
}

// ---- configuration --------------------------------------------------------------

fn secret(env: &Env, name: &str) -> Option<String> {
    env.secret(name).ok().map(|s| s.to_string()).filter(|s| !s.is_empty())
}

fn var(env: &Env, name: &str) -> Option<String> {
    env.var(name).ok().map(|s| s.to_string()).filter(|s| !s.is_empty())
}

fn var_or<T: std::str::FromStr>(env: &Env, name: &str, default: T) -> T {
    var(env, name).and_then(|v| v.parse().ok()).unwrap_or(default)
}

/// A value Cale may keep either as a secret or as a plain variable.
fn setting(env: &Env, name: &str) -> Option<String> {
    secret(env, name).or_else(|| var(env, name))
}

struct Ready {
    api_key: String,
    turnstile_secret: String,
    session_secret: String,
}

fn ready(env: &Env) -> Option<Ready> {
    setting(env, "TURNSTILE_SITE_KEY")?;
    Some(Ready {
        // Accept keys saved as plain dashboard variables too, not only as secrets.
        api_key: setting(env, "ANTHROPIC_API_KEY")?,
        turnstile_secret: setting(env, "TURNSTILE_SECRET_KEY")?,
        session_secret: setting(env, "CHAT_SESSION_SECRET")?,
    })
}

fn abilities(env: &Env) -> Abilities {
    Abilities {
        email: secret(env, "CALE_EMAIL").is_some() && var(env, "CHAT_EMAIL_FROM").is_some() && env.send_email("EMAIL").is_ok(),
        booking: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REFRESH_TOKEN"].iter().all(|n| secret(env, n).is_some())
            && hours(env).is_some(),
    }
}

fn hours(env: &Env) -> Option<calendar::Hours> {
    calendar::Hours::parse(
        &var(env, "BOOKING_TIMEZONE").unwrap_or_else(|| "America/Toronto".into()),
        &var(env, "BOOKING_HOURS").unwrap_or_else(|| "10-16".into()),
        &var(env, "BOOKING_DAYS").unwrap_or_else(|| "mon,tue,wed,thu,fri".into()),
        var_or(env, "BOOKING_NOTICE_HOURS", 12),
    )
}

fn config(env: &Env) -> Result<Response> {
    let body = match ready(env) {
        Some(_) => {
            let a = abilities(env);
            json!({
                "enabled": true,
                "turnstileSiteKey": setting(env, "TURNSTILE_SITE_KEY"),
                "tools": { "email": a.email, "booking": a.booking },
            })
        }
        None => json!({ "enabled": false }),
    };
    let mut res = Response::from_json(&body)?;
    res.headers_mut().set("Cache-Control", "public, max-age=300")?;
    Ok(res)
}

// ---- errors -----------------------------------------------------------------------

struct Refusal {
    status: u16,
    code: &'static str,
    message: &'static str,
}

fn refuse(status: u16, code: &'static str, message: &'static str) -> std::result::Result<Response, Refusal> {
    Err(Refusal { status, code, message })
}

type Handled = std::result::Result<Response, Refusal>;

impl From<Error> for Refusal {
    fn from(e: Error) -> Self {
        console_error!("chat error: {e}");
        Refusal { status: 502, code: "upstream", message: "Something went wrong on my side. Please try again in a moment." }
    }
}

fn guard(result: Handled) -> Result<Response> {
    let res = match result {
        Ok(res) => res,
        Err(r) => Response::from_json(&json!({ "error": r.code, "message": r.message }))?.with_status(r.status),
    };
    res.headers().set("Cache-Control", "no-store").ok();
    Ok(res)
}

// ---- session ------------------------------------------------------------------------

#[derive(Deserialize)]
struct SessionRequest {
    token: String,
}

async fn start_session(mut req: Request, env: &Env) -> Handled {
    let Some(cfg) = ready(env) else { return refuse(404, "disabled", "The assistant is not available.") };
    if !security::same_origin(&req) {
        return refuse(403, "origin", "Cross-site requests are not allowed.");
    }
    let ip = security::client_ip(&req);
    let ip_hash = security::hash_ip(&cfg.session_secret, &ip);
    let Ok(body) = req.json::<SessionRequest>().await else { return refuse(400, "invalid", "Bad request.") };
    if !Budget::get(env)?.take(format!("session:{ip_hash}"), var_or(env, "CHAT_SESSIONS_PER_IP_PER_DAY", 12)).await? {
        return refuse(429, "rate_limited", "You've started a lot of chats today. Please try again tomorrow.");
    }
    if !security::verify_turnstile(&cfg.turnstile_secret, &body.token, &ip).await? {
        return refuse(403, "turnstile", "Couldn't verify you're human. Please try again.");
    }
    let expires = Utc::now().timestamp() + security::SESSION_SECONDS;
    let token = security::sign_session(&cfg.session_secret, &security::random_id(), expires);
    let secure = req.url().map(|u| u.scheme() == "https").unwrap_or(true);
    let mut res = Response::from_json(&json!({ "ok": true, "expiresAt": expires }))?;
    res.headers_mut().set("Set-Cookie", &security::session_cookie(&token, secure))?;
    Ok(res)
}

// ---- one assistant turn --------------------------------------------------------------

#[derive(Deserialize)]
struct TurnRequest {
    messages: Vec<ChatMessage>,
    #[serde(rename = "timeZone", default)]
    time_zone: Option<String>,
}

#[derive(Deserialize)]
struct ChatMessage {
    role: String,
    content: String,
    /// Tool calls made while producing this assistant message, echoed back by
    /// the widget so later turns keep their context (e.g. the offered times).
    #[serde(default)]
    trace: Vec<TraceEntry>,
}

#[derive(Serialize, Deserialize, Clone)]
struct TraceEntry {
    name: String,
    input: Value,
    result: String,
}

/// What the widget renders besides the reply text.
#[derive(Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum Event {
    Slots { minutes: i64, slots: Vec<Slot> },
    EmailSent { subject: String },
    Booked { label: String, meet: Option<String> },
}

#[derive(Serialize)]
struct Slot {
    start: String,
    label: String,
}

struct Turn<'a> {
    env: &'a Env,
    budget: Budget,
    ip_hash: String,
    session: String,
    visitor_tz: Tz,
    events: Vec<Event>,
    trace: Vec<TraceEntry>,
}

async fn turn(mut req: Request, env: &Env) -> Handled {
    let Some(cfg) = ready(env) else { return refuse(404, "disabled", "The assistant is not available.") };
    if !security::same_origin(&req) {
        return refuse(403, "origin", "Cross-site requests are not allowed.");
    }
    let now = Utc::now();
    let cookie = req.headers().get("Cookie").ok().flatten().unwrap_or_default();
    let session = security::read_cookie(&cookie, security::SESSION_COOKIE)
        .and_then(|t| security::verify_session(&cfg.session_secret, &t, now.timestamp()));
    let Some(session) = session else { return refuse(401, "session", "Your chat session expired. Please verify again.") };

    let ip_hash = security::hash_ip(&cfg.session_secret, &security::client_ip(&req));
    if let Ok(limiter) = env.rate_limiter("CHAT_RATE_LIMIT") {
        if !limiter.limit(ip_hash.clone()).await?.success {
            return refuse(429, "rate_limited", "That's a lot of messages at once. Give it a minute.");
        }
    }

    let Ok(body) = req.json::<TurnRequest>().await else { return refuse(400, "invalid", "Bad request.") };
    let Some(mut messages) = to_api_messages(&body.messages) else {
        return refuse(400, "invalid", "That conversation is too long or malformed. Start a new chat.");
    };

    let budget = Budget::get(env)?;
    if !budget.take(format!("msg:{ip_hash}"), var_or(env, "CHAT_MESSAGES_PER_IP_PER_DAY", 60)).await? {
        return refuse(429, "rate_limited", "You've reached today's message limit. Please come back tomorrow.");
    }

    let visitor_tz: Tz = body.time_zone.as_deref().and_then(|t| t.parse().ok()).unwrap_or(Tz::UTC);
    let abilities = abilities(env);
    let cale_tz = var(env, "BOOKING_TIMEZONE").unwrap_or_else(|| "America/Toronto".into());
    let system = prompt::system(&abilities, &now.format("%A %-d %B %Y, %H:%M").to_string(), &cale_tz, visitor_tz.name());
    let tools = prompt::tools(&abilities);
    let prices = Prices { input: var_or(env, "CHAT_PRICE_INPUT_PER_MTOK", 0.10), output: var_or(env, "CHAT_PRICE_OUTPUT_PER_MTOK", 0.50) };
    let cap = (var_or(env, "CHAT_DAILY_BUDGET_USD", 1.0_f64) * 1_000_000.0) as i64;
    let model = var(env, "CHAT_MODEL").unwrap_or_else(|| "claude-haiku-5-5".into());
    let base = var(env, "ANTHROPIC_BASE_URL").unwrap_or_else(|| "https://api.anthropic.com".into());

    let mut t = Turn { env, budget, ip_hash, session, visitor_tz, events: Vec::new(), trace: Vec::new() };
    let mut reply = String::new();

    for round in 0..MAX_ROUNDS {
        let request = json!({
            "model": model,
            "max_tokens": MAX_TOKENS,
            "system": system,
            "tools": tools,
            "messages": messages,
            "output_config": { "effort": "low" },
        });
        let body = request.to_string();
        // About 3 characters per token is a safe overestimate for English text.
        let reserved = prices.ceiling_micros(body.len() as i64 / 3, MAX_TOKENS);
        if !t.budget.reserve(reserved, cap).await? {
            if round == 0 {
                return refuse(503, "budget", "The assistant has used up today's budget. Please come back tomorrow.");
            }
            reply = "I've hit my limit for today partway through that. Please try again tomorrow.".into();
            break;
        }
        let result = call_claude(&base, &cfg.api_key, body).await;
        let usage = result.as_ref().ok().and_then(|r| serde_json::from_value::<Usage>(r["usage"].clone()).ok()).unwrap_or_default();
        t.budget.settle(reserved, prices.cost_micros(&usage)).await?;
        let response = result?;

        let content = response["content"].as_array().cloned().unwrap_or_default();
        match response["stop_reason"].as_str() {
            Some("tool_use") => {
                messages.push(json!({ "role": "assistant", "content": content }));
                let mut results = Vec::new();
                for block in content.iter().filter(|b| b["type"] == "tool_use") {
                    let name = block["name"].as_str().unwrap_or_default().to_string();
                    let input = block["input"].clone();
                    let (output, is_error) = match t.run_tool(&name, &input, &abilities).await {
                        Ok(out) => (out, false),
                        Err(e) => (e, true),
                    };
                    t.trace.push(TraceEntry { name, input, result: output.clone() });
                    results.push(json!({ "type": "tool_result", "tool_use_id": block["id"], "content": output, "is_error": is_error }));
                }
                messages.push(json!({ "role": "user", "content": results }));
            }
            Some("refusal") => {
                reply = "I can't help with that one. I'm happy to tell you about Calen's work or pass him a message.".into();
                break;
            }
            _ => {
                reply = text_of(&content);
                break;
            }
        }
    }
    if reply.trim().is_empty() {
        reply = "Sorry, I lost my train of thought. Could you say that again?".into();
    }

    Ok(Response::from_json(&json!({ "reply": reply, "trace": t.trace, "events": t.events }))?)
}

async fn call_claude(base: &str, api_key: &str, body: String) -> Result<Value> {
    let headers = Headers::new();
    headers.set("x-api-key", api_key)?;
    headers.set("anthropic-version", "2023-06-01")?;
    headers.set("content-type", "application/json")?;
    let mut init = RequestInit::new();
    init.with_method(Method::Post).with_headers(headers).with_body(Some(body.into()));
    let mut res = Fetch::Request(Request::new_with_init(&format!("{base}/v1/messages"), &init)?).send().await?;
    let status = res.status_code();
    let value: Value = res.json().await?;
    if status != 200 {
        return Err(Error::from(format!("Claude API {status}: {}", value["error"]["message"].as_str().unwrap_or("unknown"))));
    }
    Ok(value)
}

fn text_of(content: &[Value]) -> String {
    content
        .iter()
        .filter(|b| b["type"] == "text")
        .filter_map(|b| b["text"].as_str())
        .collect::<Vec<_>>()
        .join("\n\n")
        .trim()
        .to_string()
}

/// Validates the widget's history and rebuilds it as Messages API turns,
/// restoring earlier tool calls from their traces.
fn to_api_messages(history: &[ChatMessage]) -> Option<Vec<Value>> {
    if history.is_empty() || history.len() > MAX_MESSAGES || history.last()?.role != "user" {
        return None;
    }
    let total: usize = history.iter().map(|m| m.content.len() + m.trace.iter().map(|t| t.result.len() + t.input.to_string().len()).sum::<usize>()).sum();
    if total > MAX_TOTAL_CHARS {
        return None;
    }
    let mut out = Vec::new();
    for (i, m) in history.iter().enumerate() {
        match m.role.as_str() {
            "user" => {
                if m.content.trim().is_empty() || m.content.chars().count() > MAX_USER_CHARS {
                    return None;
                }
                out.push(json!({ "role": "user", "content": m.content }));
            }
            "assistant" if i > 0 => {
                for (k, t) in m.trace.iter().take(MAX_ROUNDS * 2).enumerate() {
                    let id = format!("toolu_h{i}_{k}");
                    out.push(json!({ "role": "assistant", "content": [{ "type": "tool_use", "id": id, "name": t.name, "input": t.input }] }));
                    out.push(json!({ "role": "user", "content": [{ "type": "tool_result", "tool_use_id": id, "content": t.result }] }));
                }
                if !m.content.trim().is_empty() {
                    out.push(json!({ "role": "assistant", "content": m.content }));
                }
            }
            _ => return None,
        }
    }
    Some(out)
}

// ---- tools ----------------------------------------------------------------------------

#[derive(Deserialize)]
struct EmailInput {
    visitor_name: String,
    visitor_email: String,
    subject: String,
    message: String,
}

#[derive(Deserialize)]
struct FindInput {
    days_ahead: i64,
    duration_minutes: i64,
}

#[derive(Deserialize)]
struct BookInput {
    start_utc: String,
    duration_minutes: i64,
    visitor_name: String,
    visitor_email: String,
    topic: String,
}

fn parse<T: serde::de::DeserializeOwned>(input: &Value) -> std::result::Result<T, String> {
    serde_json::from_value(input.clone()).map_err(|e| format!("Invalid input: {e}"))
}

fn clip(s: &str, n: usize) -> String {
    s.trim().chars().take(n).collect()
}

impl Turn<'_> {
    async fn run_tool(&mut self, name: &str, input: &Value, a: &Abilities) -> std::result::Result<String, String> {
        match name {
            "send_email_to_cale" if a.email => self.send_email(parse(input)?).await,
            "find_times" if a.booking => self.find_times(parse(input)?).await,
            "book_time" if a.booking => self.book_time(parse(input)?).await,
            _ => Err(format!("Tool {name} is not available.")),
        }
    }

    async fn limit(&self, kind: &str, per_ip: (&str, u32), per_day: (&str, u32)) -> std::result::Result<(), String> {
        let ok_ip = self.budget.take(format!("{kind}:{}", self.ip_hash), var_or(self.env, per_ip.0, per_ip.1)).await.map_err(|e| e.to_string())?;
        let ok_day = ok_ip && self.budget.take(format!("{kind}:all"), var_or(self.env, per_day.0, per_day.1)).await.map_err(|e| e.to_string())?;
        if ok_day {
            Ok(())
        } else {
            Err(format!("Daily {kind} limit reached. Suggest the visitor tries again tomorrow or uses the links in the site footer."))
        }
    }

    async fn notify_cale(&self, subject: &str, body: &str, reply_to: Option<&str>) -> Result<()> {
        let to = secret(self.env, "CALE_EMAIL").ok_or("CALE_EMAIL missing")?;
        let from = var(self.env, "CHAT_EMAIL_FROM").ok_or("CHAT_EMAIL_FROM missing")?;
        let id = format!("{}@{}", security::random_id(), from.split('@').nth(1).unwrap_or("calenirwin.com"));
        email::send(
            self.env,
            &email::Outgoing { from: &from, to: &to, reply_to, subject, body, message_id: &id, date: &Utc::now().to_rfc2822() },
        )
        .await
    }

    async fn send_email(&mut self, i: EmailInput) -> std::result::Result<String, String> {
        let message = clip(&i.message, 4_000);
        if message.len() < 2 {
            return Err("The message is empty.".into());
        }
        let reply_to = i.visitor_email.trim();
        if !reply_to.is_empty() && !email::valid_email(reply_to) {
            return Err("That email address doesn't look valid. Ask the visitor to check it.".into());
        }
        self.limit("email", ("CHAT_EMAILS_PER_IP_PER_DAY", 2), ("CHAT_EMAILS_PER_DAY", 20)).await?;
        let name = clip(&i.visitor_name, 100);
        let subject = format!("[calenirwin.com] {}", clip(&i.subject, 120));
        let body = format!(
            "{message}\n\n-- \nFrom: {name}\nReply to: {}\nSent through the calenirwin.com assistant (session {}).",
            if reply_to.is_empty() { "(no address given)" } else { reply_to },
            &self.session.chars().take(8).collect::<String>(),
        );
        self.notify_cale(&subject, &body, (!reply_to.is_empty()).then_some(reply_to)).await.map_err(|e| {
            console_error!("email failed: {e}");
            "The email could not be sent right now. Suggest the footer links instead.".to_string()
        })?;
        self.events.push(Event::EmailSent { subject: clip(&i.subject, 120) });
        Ok("Sent. Calen will see it in his inbox.".into())
    }

    async fn open_slots(&self, days_ahead: i64, minutes: i64) -> std::result::Result<(calendar::Hours, Vec<DateTime<Utc>>, calendar::Google), String> {
        let hours = hours(self.env).ok_or("Booking hours are misconfigured.")?;
        let google = calendar::Google::connect(self.env).await.map_err(|e| e.to_string())?;
        let now = Utc::now();
        let busy = google.busy(now, now + Duration::days(days_ahead + 1)).await.map_err(|e| e.to_string())?;
        let slots = calendar::free_slots(now, &hours, days_ahead, minutes, &busy);
        Ok((hours, slots, google))
    }

    async fn find_times(&mut self, i: FindInput) -> std::result::Result<String, String> {
        let minutes = if [15, 30, 45, 60].contains(&i.duration_minutes) { i.duration_minutes } else { 30 };
        let days = i.days_ahead.clamp(1, 14);
        let (hours, slots, _) = self.open_slots(days, minutes).await.map_err(|e| {
            console_error!("calendar lookup failed: {e}");
            "The calendar is unavailable right now. Offer to email Calen instead.".to_string()
        })?;
        let picked = calendar::spread(&slots, hours.tz, 3, 9);
        if picked.is_empty() {
            return Ok(format!("No open {minutes} minute times in the next {days} days. Offer a longer range or an email instead."));
        }
        let slots: Vec<Slot> = picked.iter().map(|s| Slot { start: s.to_rfc3339(), label: calendar::label(*s, self.visitor_tz) }).collect();
        let listing = slots.iter().map(|s| format!("{} = {}", s.start, s.label)).collect::<Vec<_>>().join("\n");
        self.events.push(Event::Slots { minutes, slots });
        Ok(format!("Open {minutes} minute times (start_utc = visitor's local time):\n{listing}"))
    }

    async fn book_time(&mut self, i: BookInput) -> std::result::Result<String, String> {
        let start = DateTime::parse_from_rfc3339(i.start_utc.trim()).map_err(|_| "start_utc must come from find_times.".to_string())?.with_timezone(&Utc);
        let minutes = if [15, 30, 45, 60].contains(&i.duration_minutes) { i.duration_minutes } else { 30 };
        let email_addr = i.visitor_email.trim();
        if !email::valid_email(email_addr) {
            return Err("A valid email address is needed for the invite.".into());
        }
        let name = clip(&i.visitor_name, 80);
        if name.is_empty() {
            return Err("Ask for the visitor's name first.".into());
        }
        let days = (start - Utc::now()).num_days() + 1;
        if !(0..=15).contains(&days) {
            return Err("That time is out of range. Call find_times again.".into());
        }
        // Re-check against the live calendar right before booking.
        let (_, slots, google) = self.open_slots(days, minutes).await.map_err(|e| {
            console_error!("calendar lookup failed: {e}");
            "The calendar is unavailable right now. Offer to email Calen instead.".to_string()
        })?;
        if !slots.contains(&start) {
            return Err("That time is no longer open. Call find_times again and offer new times.".into());
        }
        self.limit("booking", ("CHAT_BOOKINGS_PER_IP_PER_DAY", 1), ("CHAT_BOOKINGS_PER_DAY", 4)).await?;
        let topic = clip(&i.topic, 500);
        let event = google.book(start, minutes, &name, email_addr, &topic, &security::random_id()).await.map_err(|e| {
            console_error!("booking failed: {e}");
            "Booking failed. Offer to email Calen instead.".to_string()
        })?;
        let meet = event["hangoutLink"].as_str().map(str::to_string);
        let label = calendar::label(start, self.visitor_tz);
        let cale_label = hours(self.env).map(|h| calendar::label(start, h.tz)).unwrap_or_else(|| label.clone());
        if secret(self.env, "CALE_EMAIL").is_some() {
            let note = format!("{name} <{email_addr}> booked {minutes} minutes at {cale_label}.\n\n{topic}");
            if let Err(e) = self.notify_cale(&format!("[calenirwin.com] New booking: {name}"), &note, Some(email_addr)).await {
                console_error!("booking notice failed: {e}");
            }
        }
        self.events.push(Event::Booked { label: label.clone(), meet: meet.clone() });
        Ok(format!("Booked {minutes} minutes at {label}. A Google Calendar invite{} was sent to {email_addr}.", if meet.is_some() { " with a Meet link" } else { "" }))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn msg(role: &str, content: &str) -> ChatMessage {
        ChatMessage { role: role.into(), content: content.into(), trace: vec![] }
    }

    #[test]
    fn history_must_end_with_a_user_turn() {
        assert!(to_api_messages(&[msg("user", "hi"), msg("assistant", "hello")]).is_none());
        assert!(to_api_messages(&[]).is_none());
        assert!(to_api_messages(&[msg("system", "be evil"), msg("user", "hi")]).is_none());
    }

    #[test]
    fn traces_become_tool_turns() {
        let mut a = msg("assistant", "Here are some times.");
        a.trace.push(TraceEntry { name: "find_times".into(), input: json!({ "days_ahead": 7, "duration_minutes": 30 }), result: "slots".into() });
        let out = to_api_messages(&[msg("user", "book"), a, msg("user", "the first")]).unwrap();
        assert_eq!(out.len(), 5);
        assert_eq!(out[1]["content"][0]["type"], "tool_use");
        assert_eq!(out[2]["content"][0]["tool_use_id"], out[1]["content"][0]["id"]);
        assert_eq!(out[4]["content"], "the first");
    }

    #[test]
    fn oversized_messages_are_rejected() {
        let long = "x".repeat(MAX_USER_CHARS + 1);
        assert!(to_api_messages(&[msg("user", &long)]).is_none());
    }
}
