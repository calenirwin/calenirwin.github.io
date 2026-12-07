//! Bulletin storage: one tldraw document for the owner, a public slice derived
//! from items marked public, and images in R2.
//!
//! Routes
//! - GET  /api/bulletin/public        public items, read-only, cacheable
//! - GET  /api/bulletin/me            owner: full tldraw document snapshot
//! - PUT  /api/bulletin/me            owner: save snapshot + public slice
//! - POST /api/bulletin/me/media      owner: upload an image, returns its src
//! - GET  /api/bulletin/media/:key    image; public ones for anyone, the rest owner only

use serde::{Deserialize, Serialize};
use serde_json::Value;
use worker::*;

use crate::access;

const DOC_ID: &str = "me";
/// D1 caps a single value at about 2 MB; images live in R2, so a document this
/// size already holds thousands of items.
const MAX_SNAPSHOT_BYTES: usize = 1_800_000;
const MAX_UPLOAD_BYTES: usize = 15 * 1024 * 1024;
const MAX_PUBLIC_ITEMS: usize = 500;
const MEDIA_PREFIX: &str = "/api/bulletin/media/";
const ALLOWED_IMAGE_TYPES: &[&str] = &["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];

pub fn routes(router: Router<'_, ()>) -> Router<'_, ()> {
    router
        .get_async("/api/bulletin/public", |_req, ctx| async move { get_public(&ctx.env).await })
        .get_async("/api/bulletin/me", |req, ctx| async move {
            if let Err(res) = access::require_owner(&req, &ctx.env).await {
                return Ok(res);
            }
            get_document(&ctx.env).await
        })
        .put_async("/api/bulletin/me", |mut req, ctx| async move {
            if let Err(res) = access::require_owner(&req, &ctx.env).await {
                return Ok(res);
            }
            put_document(&mut req, &ctx.env).await
        })
        .post_async("/api/bulletin/me/media", |mut req, ctx| async move {
            if let Err(res) = access::require_owner(&req, &ctx.env).await {
                return Ok(res);
            }
            upload_media(&mut req, &ctx.env).await
        })
        .get_async("/api/bulletin/media/:key", |req, ctx| async move {
            let key = ctx.param("key").cloned().unwrap_or_default();
            get_media(&req, &ctx.env, &key).await
        })
}

/// One item of the public slice. The browser computes it from shapes marked
/// public; the Worker re-validates every field because the public page renders it.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PublicItem {
    pub id: String,
    pub kind: String,
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
    #[serde(default)]
    pub rotation: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub text: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tone: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub src: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub caption: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SaveBody {
    snapshot: Value,
    #[serde(default)]
    public_items: Vec<PublicItem>,
    /// Revision the browser last loaded; a stale one means another tab or
    /// device saved in between, and the save is refused rather than clobbering it.
    revision: i64,
}

fn clamp_text(value: Option<String>, max: usize) -> Option<String> {
    value.map(|v| v.chars().take(max).collect())
}

/// The media key from a src the bulletin produced, if it is one.
pub fn media_key(src: &str) -> Option<&str> {
    let key = src.strip_prefix(MEDIA_PREFIX)?;
    let valid = !key.is_empty() && key.len() <= 64 && key.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'.');
    (valid && !key.contains("..")).then_some(key)
}

/// Validate and normalise the public slice. Unknown kinds and foreign image
/// URLs are dropped, text is length-capped, numbers must be finite.
pub fn sanitize_items(items: Vec<PublicItem>) -> Vec<PublicItem> {
    items
        .into_iter()
        .take(MAX_PUBLIC_ITEMS)
        .filter(|i| [i.x, i.y, i.w, i.h, i.rotation].iter().all(|n| n.is_finite()))
        .filter(|i| i.w > 0.0 && i.h > 0.0 && i.w < 10_000.0 && i.h < 10_000.0)
        .filter_map(|mut i| {
            i.id = i.id.chars().filter(|c| c.is_ascii_alphanumeric() || matches!(c, ':' | '_' | '-')).take(64).collect();
            i.title = clamp_text(i.title, 200);
            i.text = clamp_text(i.text, 5_000);
            i.caption = clamp_text(i.caption, 300);
            i.tone = i.tone.filter(|t| t.len() <= 16 && t.bytes().all(|b| b.is_ascii_alphabetic()));
            match i.kind.as_str() {
                "note" | "message" => {
                    i.src = None;
                    Some(i)
                }
                "image" => {
                    let src = i.src.as_deref().and_then(media_key).map(|k| format!("{MEDIA_PREFIX}{k}"))?;
                    i.src = Some(src);
                    Some(i)
                }
                _ => None,
            }
        })
        .collect()
}

fn db(env: &Env) -> Result<D1Database> {
    env.d1("DB")
}

fn json_no_store<T: Serialize>(value: &T) -> Result<Response> {
    let res = Response::from_json(value)?;
    res.headers().set("Cache-Control", "private, no-store")?;
    Ok(res)
}

#[derive(Deserialize)]
struct DocRow {
    snapshot: String,
    public_items: String,
    revision: i64,
    updated_at: i64,
}

async fn load_row(env: &Env) -> Result<Option<DocRow>> {
    db(env)?
        .prepare("SELECT snapshot, public_items, revision, updated_at FROM bulletin_document WHERE id = ?1")
        .bind(&[DOC_ID.into()])?
        .first::<DocRow>(None)
        .await
}

async fn get_public(env: &Env) -> Result<Response> {
    let row = load_row(env).await?;
    let (items, updated_at) = match row {
        Some(r) => (serde_json::from_str::<Value>(&r.public_items).unwrap_or(Value::Array(vec![])), r.updated_at),
        None => (Value::Array(vec![]), 0),
    };
    let res = Response::from_json(&serde_json::json!({ "items": items, "updatedAt": updated_at }))?;
    res.headers().set("Cache-Control", "public, max-age=60, stale-while-revalidate=600")?;
    Ok(res)
}

async fn get_document(env: &Env) -> Result<Response> {
    let body = match load_row(env).await? {
        Some(r) => serde_json::json!({
            "snapshot": serde_json::from_str::<Value>(&r.snapshot).unwrap_or(Value::Null),
            "revision": r.revision,
            "updatedAt": r.updated_at,
        }),
        None => serde_json::json!({ "snapshot": null, "revision": 0, "updatedAt": 0 }),
    };
    json_no_store(&body)
}

async fn put_document(req: &mut Request, env: &Env) -> Result<Response> {
    let raw = req.text().await?;
    if raw.len() > MAX_SNAPSHOT_BYTES + 200_000 {
        return Response::error("Bulletin is too large to save", 413);
    }
    let body: SaveBody = match serde_json::from_str(&raw) {
        Ok(b) => b,
        Err(_) => return Response::error("Invalid bulletin payload", 400),
    };
    if !body.snapshot.is_object() {
        return Response::error("Snapshot must be an object", 400);
    }
    let snapshot = body.snapshot.to_string();
    if snapshot.len() > MAX_SNAPSHOT_BYTES {
        return Response::error("Bulletin is too large to save", 413);
    }
    let items = sanitize_items(body.public_items);
    let public_keys: Vec<String> = items
        .iter()
        .filter_map(|i| i.src.as_deref().and_then(media_key).map(str::to_owned))
        .collect();
    let items_json = serde_json::to_string(&items)?;
    let now = Date::now().as_millis() as i64;
    let next = body.revision + 1;

    let db = db(env)?;
    // Insert the first document, or update only if nobody saved since the
    // revision the browser loaded.
    let result = db
        .prepare(
            "INSERT INTO bulletin_document (id, snapshot, public_items, revision, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(id) DO UPDATE SET snapshot = excluded.snapshot,
               public_items = excluded.public_items, revision = excluded.revision,
               updated_at = excluded.updated_at
             WHERE bulletin_document.revision = ?6",
        )
        .bind(&[DOC_ID.into(), snapshot.into(), items_json.into(), (next as f64).into(), (now as f64).into(), (body.revision as f64).into()])?
        .run()
        .await?;
    let changed = result.meta()?.and_then(|m| m.changes).unwrap_or(0);
    if changed == 0 {
        let current = load_row(env).await?.map(|r| r.revision).unwrap_or(0);
        let res = Response::from_json(&serde_json::json!({ "error": "conflict", "revision": current }))?;
        return Ok(res.with_status(409));
    }

    // Keep the media visibility flags in step with the public slice.
    let mut statements = vec![db.prepare("UPDATE bulletin_media SET is_public = 0 WHERE is_public = 1")];
    for key in &public_keys {
        statements.push(db.prepare("UPDATE bulletin_media SET is_public = 1 WHERE key = ?1").bind(&[key.as_str().into()])?);
    }
    db.batch(statements).await?;

    json_no_store(&serde_json::json!({ "revision": next, "updatedAt": now, "publicItems": items.len() }))
}

fn random_key(extension: &str) -> Result<String> {
    let mut bytes = [0u8; 16];
    let crypto = js_sys::Reflect::get(&js_sys::global(), &"crypto".into())?;
    let array = js_sys::Uint8Array::new_with_length(16);
    let get_random = js_sys::Reflect::get(&crypto, &"getRandomValues".into())?;
    let get_random: js_sys::Function = wasm_bindgen::JsCast::dyn_into(get_random).map_err(|_| Error::RustError("no getRandomValues".into()))?;
    get_random.call1(&crypto, &array)?;
    array.copy_to(&mut bytes);
    let hex: String = bytes.iter().map(|b| format!("{b:02x}")).collect();
    Ok(format!("{hex}.{extension}"))
}

fn extension_for(content_type: &str) -> Option<&'static str> {
    Some(match content_type {
        "image/jpeg" => "jpg",
        "image/png" => "png",
        "image/webp" => "webp",
        "image/gif" => "gif",
        "image/avif" => "avif",
        _ => return None,
    })
}

async fn upload_media(req: &mut Request, env: &Env) -> Result<Response> {
    let content_type = req.headers().get("Content-Type")?.unwrap_or_default();
    let content_type = content_type.split(';').next().unwrap_or("").trim().to_ascii_lowercase();
    let Some(ext) = extension_for(&content_type).filter(|_| ALLOWED_IMAGE_TYPES.contains(&content_type.as_str())) else {
        return Response::error("Only JPEG, PNG, WebP, GIF and AVIF images are supported", 415);
    };
    let bytes = req.bytes().await?;
    if bytes.is_empty() {
        return Response::error("Empty upload", 400);
    }
    if bytes.len() > MAX_UPLOAD_BYTES {
        return Response::error("Images must be under 15 MB", 413);
    }
    let key = random_key(ext)?;
    let size = bytes.len();
    env.bucket("MEDIA")?
        .put(format!("bulletin/{key}"), bytes)
        .http_metadata(HttpMetadata { content_type: Some(content_type.clone()), ..Default::default() })
        .execute()
        .await?;
    db(env)?
        .prepare("INSERT INTO bulletin_media (key, content_type, size, is_public, created_at) VALUES (?1, ?2, ?3, 0, ?4)")
        .bind(&[key.as_str().into(), content_type.into(), (size as f64).into(), (Date::now().as_millis() as f64).into()])?
        .run()
        .await?;
    json_no_store(&serde_json::json!({ "src": format!("{MEDIA_PREFIX}{key}") }))
}

async fn get_media(req: &Request, env: &Env, key: &str) -> Result<Response> {
    let src = format!("{MEDIA_PREFIX}{key}");
    let Some(key) = media_key(&src) else { return Response::error("Not found", 404) };
    let is_public = db(env)?
        .prepare("SELECT is_public FROM bulletin_media WHERE key = ?1")
        .bind(&[key.into()])?
        .first::<i64>(Some("is_public"))
        .await?;
    let Some(is_public) = is_public else { return Response::error("Not found", 404) };
    if is_public == 0 && !access::is_owner(req, env).await {
        // Same answer as a missing key, so private keys cannot be probed.
        return Response::error("Not found", 404);
    }
    let Some(object) = env.bucket("MEDIA")?.get(format!("bulletin/{key}")).execute().await? else {
        return Response::error("Not found", 404);
    };
    let headers = Headers::new();
    object.write_http_metadata(headers.clone())?;
    headers.set("ETag", &object.http_etag())?;
    headers.set("X-Content-Type-Options", "nosniff")?;
    // Keys are random and immutable; public ones can sit in shared caches.
    headers.set(
        "Cache-Control",
        if is_public == 1 { "public, max-age=31536000, immutable" } else { "private, max-age=31536000, immutable" },
    )?;
    let Some(body) = object.body() else { return Response::error("Not found", 404) };
    Ok(Response::from_body(body.response_body()?)?.with_headers(headers))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn item(kind: &str) -> PublicItem {
        PublicItem {
            id: "shape:abc".into(),
            kind: kind.into(),
            x: 0.0,
            y: 0.0,
            w: 200.0,
            h: 120.0,
            rotation: 0.0,
            title: None,
            text: Some("Keep going".into()),
            tone: Some("sage".into()),
            src: None,
            caption: None,
        }
    }

    #[test]
    fn media_keys_must_be_local_and_simple() {
        assert_eq!(media_key("/api/bulletin/media/ab12.png"), Some("ab12.png"));
        assert_eq!(media_key("https://evil.example/x.png"), None);
        assert_eq!(media_key("/api/bulletin/media/../secret"), None);
        assert_eq!(media_key("/api/bulletin/media/a/b.png"), None);
        assert_eq!(media_key("/api/bulletin/media/"), None);
    }

    #[test]
    fn drops_unknown_kinds_and_foreign_images() {
        let mut foreign = item("image");
        foreign.src = Some("https://tracker.example/pixel.gif".into());
        let mut local = item("image");
        local.src = Some("/api/bulletin/media/ff00.webp".into());
        let out = sanitize_items(vec![item("note"), item("script"), foreign, local, item("message")]);
        let kinds: Vec<_> = out.iter().map(|i| i.kind.as_str()).collect();
        assert_eq!(kinds, ["note", "image", "message"]);
        assert_eq!(out[1].src.as_deref(), Some("/api/bulletin/media/ff00.webp"));
    }

    #[test]
    fn caps_text_and_rejects_bad_numbers() {
        let mut long = item("note");
        long.text = Some("x".repeat(9_000));
        long.tone = Some("<script>".into());
        let mut nan = item("note");
        nan.x = f64::NAN;
        let out = sanitize_items(vec![long, nan]);
        assert_eq!(out.len(), 1);
        assert_eq!(out[0].text.as_ref().unwrap().len(), 5_000);
        assert_eq!(out[0].tone, None);
    }
}
