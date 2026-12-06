//! Cloudflare Access verification for owner-only routes.
//!
//! Access sits in front of the private paths and signs every request it lets
//! through with a JWT (`Cf-Access-Jwt-Assertion` header, or the
//! `CF_Authorization` cookie on same-origin requests outside the protected
//! paths). The Worker never trusts the header blindly: it checks the RS256
//! signature against the team's published keys, the audience, the issuer, the
//! expiry and that the email is the configured owner. Without this, anyone
//! could reach the Worker on its workers.dev hostname and forge the header.
//!
//! Vars: ACCESS_TEAM_DOMAIN (e.g. `cale.cloudflareaccess.com`), ACCESS_AUD,
//! OWNER_EMAIL. For local development only, ACCESS_DEV_BYPASS = "true" is
//! honoured when the request host is localhost or 127.0.0.1.

use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use serde::Deserialize;
use worker::js_sys::{self, Array, Function, Object, Promise, Reflect, Uint8Array};
use worker::wasm_bindgen::{JsCast, JsValue};
use worker::wasm_bindgen_futures::JsFuture;
use worker::*;

#[derive(Deserialize)]
struct JwtHeader {
    alg: String,
    kid: String,
}

#[derive(Deserialize)]
struct JwtClaims {
    #[serde(default)]
    aud: Audience,
    #[serde(default)]
    email: String,
    #[serde(default)]
    iss: String,
    exp: f64,
}

#[derive(Deserialize, Default)]
#[serde(untagged)]
enum Audience {
    One(String),
    Many(Vec<String>),
    #[default]
    None,
}

impl Audience {
    fn contains(&self, aud: &str) -> bool {
        match self {
            Audience::One(a) => a == aud,
            Audience::Many(list) => list.iter().any(|a| a == aud),
            Audience::None => false,
        }
    }
}

/// True when the request comes from the site owner through Cloudflare Access.
pub async fn is_owner(req: &Request, env: &Env) -> bool {
    match verify(req, env).await {
        Ok(ok) => ok,
        Err(err) => {
            console_warn!("access check failed: {err}");
            false
        }
    }
}

/// 401 unless the request is the owner's.
pub async fn require_owner(req: &Request, env: &Env) -> std::result::Result<(), Response> {
    if is_owner(req, env).await {
        Ok(())
    } else {
        Err(Response::error("Unauthorized", 401).unwrap())
    }
}

fn var(env: &Env, name: &str) -> Option<String> {
    env.var(name).ok().map(|v| v.to_string()).filter(|v| !v.is_empty())
}

fn dev_bypass(req: &Request, env: &Env) -> bool {
    if var(env, "ACCESS_DEV_BYPASS").as_deref() != Some("true") {
        return false;
    }
    let host = req.url().ok().and_then(|u| u.host_str().map(str::to_owned));
    matches!(host.as_deref(), Some("localhost") | Some("127.0.0.1"))
}

fn token(req: &Request) -> Option<String> {
    let headers = req.headers();
    if let Ok(Some(t)) = headers.get("Cf-Access-Jwt-Assertion") {
        return Some(t);
    }
    let cookies = headers.get("Cookie").ok().flatten()?;
    cookies.split(';').find_map(|c| {
        let (k, v) = c.trim().split_once('=')?;
        (k == "CF_Authorization").then(|| v.to_string())
    })
}

async fn verify(req: &Request, env: &Env) -> Result<bool> {
    if dev_bypass(req, env) {
        return Ok(true);
    }
    let (Some(team), Some(aud), Some(owner)) = (
        var(env, "ACCESS_TEAM_DOMAIN"),
        var(env, "ACCESS_AUD"),
        var(env, "OWNER_EMAIL"),
    ) else {
        return Ok(false);
    };
    let Some(token) = token(req) else { return Ok(false) };
    let mut parts = token.split('.');
    let (Some(h), Some(p), Some(s), None) = (parts.next(), parts.next(), parts.next(), parts.next()) else {
        return Ok(false);
    };
    let decode = |part: &str| URL_SAFE_NO_PAD.decode(part).map_err(|e| Error::RustError(e.to_string()));
    let header: JwtHeader = serde_json::from_slice(&decode(h)?)?;
    let claims: JwtClaims = serde_json::from_slice(&decode(p)?)?;
    let signature = decode(s)?;

    if header.alg != "RS256" {
        return Ok(false);
    }
    let now = Date::now().as_millis() as f64 / 1000.0;
    if claims.exp < now
        || !claims.aud.contains(&aud)
        || claims.iss.trim_end_matches('/') != format!("https://{team}")
        || !claims.email.eq_ignore_ascii_case(&owner)
    {
        return Ok(false);
    }

    let Some(jwk) = find_key(&team, &header.kid).await? else { return Ok(false) };
    let signed = format!("{h}.{p}");
    rs256_verify(&jwk, signed.as_bytes(), &signature).await
}

async fn find_key(team: &str, kid: &str) -> Result<Option<JsValue>> {
    let url = format!("https://{team}/cdn-cgi/access/certs");
    let mut init = RequestInit::new();
    init.with_cf_properties(CfProperties { cache_ttl: Some(3600), ..Default::default() });
    let mut res = Fetch::Request(Request::new_with_init(&url, &init)?).send().await?;
    let body: serde_json::Value = res.json().await?;
    let key = body["keys"]
        .as_array()
        .and_then(|keys| keys.iter().find(|k| k["kid"] == kid))
        .cloned();
    Ok(key.map(|k| js_sys::JSON::parse(&k.to_string()).unwrap_or(JsValue::NULL)))
}

fn method(target: &JsValue, name: &str) -> Result<Function> {
    Reflect::get(target, &name.into())?
        .dyn_into::<Function>()
        .map_err(|_| Error::RustError(format!("{name} is not a function")))
}

async fn rs256_verify(jwk: &JsValue, data: &[u8], signature: &[u8]) -> Result<bool> {
    let crypto = Reflect::get(&js_sys::global(), &"crypto".into())?;
    let subtle = Reflect::get(&crypto, &"subtle".into())?;

    let algorithm = Object::new();
    Reflect::set(&algorithm, &"name".into(), &"RSASSA-PKCS1-v1_5".into())?;
    Reflect::set(&algorithm, &"hash".into(), &"SHA-256".into())?;
    let usages = Array::of1(&"verify".into());

    let import_args = Array::of5(&"jwk".into(), jwk, &algorithm, &JsValue::FALSE, &usages);
    let promise: Promise = method(&subtle, "importKey")?.apply(&subtle, &import_args)?.dyn_into()?;
    let key = JsFuture::from(promise).await?;

    let verify_args = Array::of4(
        &"RSASSA-PKCS1-v1_5".into(),
        &key,
        &Uint8Array::from(signature).into(),
        &Uint8Array::from(data).into(),
    );
    let promise: Promise = method(&subtle, "verify")?.apply(&subtle, &verify_args)?.dyn_into()?;
    Ok(JsFuture::from(promise).await?.as_bool().unwrap_or(false))
}
