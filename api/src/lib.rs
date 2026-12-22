//! calenirwin.com API Worker.
//!
//! The Worker runs in front of the static site for `/api/*` only (see
//! `run_worker_first` in the root `wrangler.jsonc`); every other path is served
//! straight from the built assets. Each app owns one module that registers its
//! routes on the shared router: `chat` (site assistant), `bulletin`, `breadcrumbs`.

use worker::*;

mod access;
mod analytics;
mod bulletin;
mod breadcrumbs;
mod chat;

#[event(start)]
fn start() {
    console_error_panic_hook::set_once();
}

#[event(fetch)]
async fn fetch(req: Request, env: Env, _ctx: Context) -> Result<Response> {
    let router = Router::new();
    let router = analytics::routes(router);
    let router = chat::routes(router);
    let router = bulletin::routes(router);
    let router = breadcrumbs::routes(router);
    router
        .get("/api/health", |_, _| Response::ok("ok"))
        .run(req, env)
        .await
}
