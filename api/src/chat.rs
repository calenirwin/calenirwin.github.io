//! Site chat assistant. Filled in by the chat thread.
use worker::*;

pub fn routes(router: Router<'_, ()>) -> Router<'_, ()> {
    router.get("/api/chat/config", |_, _| Response::from_json(&serde_json::json!({ "enabled": false })))
}
