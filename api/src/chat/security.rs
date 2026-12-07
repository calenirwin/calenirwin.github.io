//! Session tokens, Turnstile verification and small request guards.

use base64::{engine::general_purpose::URL_SAFE_NO_PAD as B64, Engine};
use hmac::{Hmac, Mac};
use serde::Deserialize;
use sha2::{Digest, Sha256};
use worker::*;

type HmacSha256 = Hmac<Sha256>;

pub const SESSION_COOKIE: &str = "chat_session";
pub const SESSION_SECONDS: i64 = 60 * 60;

/// A signed `expiry.session_id.signature` token, kept in an HttpOnly cookie.
pub fn sign_session(secret: &str, session_id: &str, expires_at: i64) -> String {
    let payload = format!("{expires_at}.{session_id}");
    format!("{payload}.{}", B64.encode(mac(secret, &payload)))
}

/// Returns the session id when the token is authentic and unexpired.
pub fn verify_session(secret: &str, token: &str, now: i64) -> Option<String> {
    let (payload, signature) = token.rsplit_once('.')?;
    let signature = B64.decode(signature).ok()?;
    let mut m = HmacSha256::new_from_slice(secret.as_bytes()).ok()?;
    m.update(payload.as_bytes());
    m.verify_slice(&signature).ok()?;
    let (expires_at, session_id) = payload.split_once('.')?;
    (expires_at.parse::<i64>().ok()? > now).then(|| session_id.to_string())
}

fn mac(secret: &str, payload: &str) -> Vec<u8> {
    let mut m = HmacSha256::new_from_slice(secret.as_bytes()).expect("HMAC accepts any key length");
    m.update(payload.as_bytes());
    m.finalize().into_bytes().to_vec()
}

/// Salted hash so counters never store a raw IP address.
pub fn hash_ip(secret: &str, ip: &str) -> String {
    let mut h = Sha256::new();
    h.update(secret.as_bytes());
    h.update(b"|ip|");
    h.update(ip.as_bytes());
    B64.encode(&h.finalize()[..12])
}

pub fn read_cookie(header: &str, name: &str) -> Option<String> {
    header.split(';').find_map(|part| {
        let (k, v) = part.trim().split_once('=')?;
        (k == name).then(|| v.to_string())
    })
}

pub fn session_cookie(token: &str, secure: bool) -> String {
    format!(
        "{SESSION_COOKIE}={token}; Path=/api/chat; Max-Age={SESSION_SECONDS}; HttpOnly; SameSite=Strict{}",
        if secure { "; Secure" } else { "" }
    )
}

/// Browsers send Origin on POST; reject cross-site callers outright.
pub fn same_origin(req: &Request) -> bool {
    let Ok(url) = req.url() else { return false };
    match req.headers().get("Origin").ok().flatten() {
        Some(origin) => origin == url.origin().ascii_serialization(),
        None => false,
    }
}

pub fn client_ip(req: &Request) -> String {
    req.headers()
        .get("CF-Connecting-IP")
        .ok()
        .flatten()
        .unwrap_or_else(|| "local".into())
}

#[derive(Deserialize)]
struct SiteVerify {
    success: bool,
}

pub async fn verify_turnstile(secret: &str, token: &str, ip: &str) -> Result<bool> {
    if token.is_empty() || token.len() > 2048 {
        return Ok(false);
    }
    // Cloudflare's documented always-pass test secret: skip the network for local dev.
    if secret == "1x0000000000000000000000000000000AA" {
        return Ok(true);
    }
    let body = serde_json::json!({ "secret": secret, "response": token, "remoteip": ip });
    let headers = Headers::new();
    headers.set("Content-Type", "application/json")?;
    let mut init = RequestInit::new();
    init.with_method(Method::Post)
        .with_headers(headers)
        .with_body(Some(body.to_string().into()));
    let req = Request::new_with_init(
        "https://challenges.cloudflare.com/turnstile/v0/siteverify",
        &init,
    )?;
    let mut res = Fetch::Request(req).send().await?;
    Ok(res.json::<SiteVerify>().await.map(|v| v.success).unwrap_or(false))
}

/// Unguessable id from the runtime's Web Crypto.
pub fn random_id() -> String {
    use worker::js_sys::{Function, Reflect};
    let global = worker::js_sys::global();
    Reflect::get(&global, &"crypto".into())
        .ok()
        .and_then(|crypto| {
            let f: Function = Reflect::get(&crypto, &"randomUUID".into()).ok()?.into();
            f.call0(&crypto).ok()?.as_string()
        })
        .unwrap_or_else(|| format!("{:x}", chrono::Utc::now().timestamp_micros()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn session_round_trip() {
        let token = sign_session("s3cret", "abc", 2_000);
        assert_eq!(verify_session("s3cret", &token, 1_000).as_deref(), Some("abc"));
        assert_eq!(verify_session("s3cret", &token, 2_000), None, "expired");
        assert_eq!(verify_session("other", &token, 1_000), None, "wrong key");
        let forged = token.replacen("2000", "9999", 1);
        assert_eq!(verify_session("s3cret", &forged, 1_000), None, "tampered expiry");
    }

    #[test]
    fn cookies_parse() {
        let h = "a=1; chat_session=x.y.z; b=2";
        assert_eq!(read_cookie(h, SESSION_COOKIE).as_deref(), Some("x.y.z"));
        assert_eq!(read_cookie(h, "missing"), None);
    }

    #[test]
    fn ip_hash_is_stable_and_salted() {
        assert_eq!(hash_ip("k", "1.2.3.4"), hash_ip("k", "1.2.3.4"));
        assert_ne!(hash_ip("k", "1.2.3.4"), hash_ip("j", "1.2.3.4"));
    }
}
