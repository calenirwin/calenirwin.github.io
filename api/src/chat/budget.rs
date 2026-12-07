//! A single Durable Object that holds today's spend and abuse counters, so the
//! daily cap is exact across every Worker isolate. All state resets at 00:00 UTC.

use serde::{Deserialize, Serialize};
use worker::*;

#[derive(Serialize, Deserialize)]
#[serde(tag = "op", rename_all = "snake_case")]
pub enum Op {
    /// Hold `micros` against today's cap before calling the model.
    Reserve { micros: i64, cap: i64 },
    /// Replace a hold with what the call actually cost.
    Settle { reserved: i64, actual: i64 },
    /// Count one use of `key`, refusing once `limit` is reached today.
    Take { key: String, limit: u32 },
}

#[derive(Serialize, Deserialize, Default)]
pub struct Outcome {
    pub ok: bool,
    pub spent: i64,
}

/// USD prices per million tokens, so one token costs `price` micro-dollars.
#[derive(Clone, Copy)]
pub struct Prices {
    pub input: f64,
    pub output: f64,
}

#[derive(Deserialize, Default)]
pub struct Usage {
    #[serde(default)]
    pub input_tokens: i64,
    #[serde(default)]
    pub output_tokens: i64,
    #[serde(default)]
    pub cache_creation_input_tokens: i64,
    #[serde(default)]
    pub cache_read_input_tokens: i64,
}

impl Prices {
    pub fn cost_micros(&self, u: &Usage) -> i64 {
        let input = u.input_tokens as f64 + u.cache_creation_input_tokens as f64 * 1.25 + u.cache_read_input_tokens as f64 * 0.1;
        (input * self.input + u.output_tokens as f64 * self.output).ceil() as i64
    }

    /// Worst case for one request: every output token used.
    pub fn ceiling_micros(&self, input_tokens: i64, max_tokens: i64) -> i64 {
        (input_tokens as f64 * self.input + max_tokens as f64 * self.output).ceil() as i64
    }
}

#[durable_object]
pub struct ChatBudget {
    state: State,
}

impl DurableObject for ChatBudget {
    fn new(state: State, _env: Env) -> Self {
        Self { state }
    }

    async fn fetch(&self, mut req: Request) -> Result<Response> {
        let op: Op = req.json().await?;
        let storage = self.state.storage();
        let today = chrono::Utc::now().format("%Y-%m-%d").to_string();
        if storage.get::<String>("day").await?.as_deref() != Some(today.as_str()) {
            storage.delete_all().await?;
            storage.put("day", &today).await?;
        }
        let spent = storage.get::<i64>("spent").await?.unwrap_or(0);
        let outcome = match op {
            Op::Reserve { micros, cap } => {
                let ok = spent + micros <= cap;
                if ok {
                    storage.put("spent", spent + micros).await?;
                }
                Outcome { ok, spent: spent + if ok { micros } else { 0 } }
            }
            Op::Settle { reserved, actual } => {
                let next = (spent - reserved + actual).max(0);
                storage.put("spent", next).await?;
                Outcome { ok: true, spent: next }
            }
            Op::Take { key, limit } => {
                let key = format!("c:{key}");
                let count = storage.get::<u32>(&key).await?.unwrap_or(0);
                let ok = count < limit;
                if ok {
                    storage.put(&key, count + 1).await?;
                }
                Outcome { ok, spent }
            }
        };
        Response::from_json(&outcome)
    }
}

/// Client for the one global budget object.
pub struct Budget(Stub);

impl Budget {
    pub fn get(env: &Env) -> Result<Self> {
        Ok(Self(env.durable_object("CHAT_BUDGET")?.id_from_name("global")?.get_stub()?))
    }

    async fn call(&self, op: &Op) -> Result<Outcome> {
        let headers = Headers::new();
        headers.set("Content-Type", "application/json")?;
        let mut init = RequestInit::new();
        init.with_method(Method::Post)
            .with_headers(headers)
            .with_body(Some(serde_json::to_string(op)?.into()));
        let req = Request::new_with_init("https://chat-budget/op", &init)?;
        self.0.fetch_with_request(req).await?.json().await
    }

    pub async fn reserve(&self, micros: i64, cap: i64) -> Result<bool> {
        Ok(self.call(&Op::Reserve { micros, cap }).await?.ok)
    }

    pub async fn settle(&self, reserved: i64, actual: i64) -> Result<()> {
        self.call(&Op::Settle { reserved, actual }).await.map(|_| ())
    }

    pub async fn take(&self, key: impl Into<String>, limit: u32) -> Result<bool> {
        Ok(self.call(&Op::Take { key: key.into(), limit }).await?.ok)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn haiku_costs_in_micro_dollars() {
        let p = Prices { input: 0.10, output: 0.50 };
        let u = Usage { input_tokens: 2_000, output_tokens: 400, ..Default::default() };
        assert_eq!(p.cost_micros(&u), 400); // $0.0004
        assert_eq!(p.ceiling_micros(2_000, 2_048), 1_224);
    }

    #[test]
    fn ops_serialize_with_tags() {
        let s = serde_json::to_string(&Op::Take { key: "email:x".into(), limit: 2 }).unwrap();
        assert_eq!(s, r#"{"op":"take","key":"email:x","limit":2}"#);
    }
}
