//! Booking against Cale's Google Calendar: free/busy lookup and event insert,
//! using an OAuth refresh token for Cale's own account (service accounts cannot
//! invite attendees on a personal Google account).

use chrono::{DateTime, Datelike, Duration, NaiveTime, TimeZone, Utc, Weekday};
use chrono_tz::Tz;
use serde::Deserialize;
use serde_json::{json, Value};
use worker::*;

#[derive(Clone, Debug)]
pub struct Hours {
    pub tz: Tz,
    pub start_hour: u32,
    pub end_hour: u32,
    pub weekdays: Vec<Weekday>,
    /// Minimum notice before a slot can be booked.
    pub lead: Duration,
}

impl Hours {
    /// `hours` like "10-16", `days` like "mon,tue,wed,thu,fri".
    pub fn parse(tz: &str, hours: &str, days: &str, lead_hours: i64) -> Option<Self> {
        let tz: Tz = tz.parse().ok()?;
        let (a, b) = hours.split_once('-')?;
        let (start_hour, end_hour) = (a.trim().parse().ok()?, b.trim().parse().ok()?);
        let weekdays = days
            .split(',')
            .filter_map(|d| d.trim().parse::<Weekday>().ok())
            .collect::<Vec<_>>();
        (start_hour < end_hour && end_hour <= 24 && !weekdays.is_empty()).then(|| Self {
            tz,
            start_hour,
            end_hour,
            weekdays,
            lead: Duration::hours(lead_hours),
        })
    }
}

pub type Busy = Vec<(DateTime<Utc>, DateTime<Utc>)>;

/// Every free slot start, on a 30 minute grid, inside Cale's hours.
pub fn free_slots(now: DateTime<Utc>, hours: &Hours, days_ahead: i64, minutes: i64, busy: &Busy) -> Vec<DateTime<Utc>> {
    let mut out = Vec::new();
    let length = Duration::minutes(minutes);
    let earliest = now + hours.lead;
    let today = now.with_timezone(&hours.tz).date_naive();
    for offset in 0..=days_ahead {
        let date = today + Duration::days(offset);
        if !hours.weekdays.contains(&date.weekday()) {
            continue;
        }
        let mut minute = hours.start_hour * 60;
        while minute + minutes as u32 <= hours.end_hour * 60 {
            let time = NaiveTime::from_hms_opt(minute / 60, minute % 60, 0).unwrap();
            minute += 30;
            let Some(local) = hours.tz.from_local_datetime(&date.and_time(time)).single() else { continue };
            let start = local.with_timezone(&Utc);
            let end = start + length;
            if start < earliest || busy.iter().any(|(b0, b1)| start < *b1 && *b0 < end) {
                continue;
            }
            out.push(start);
        }
    }
    out
}

/// A short, even spread so the model offers a few choices per day.
pub fn spread(slots: &[DateTime<Utc>], tz: Tz, per_day: usize, total: usize) -> Vec<DateTime<Utc>> {
    let mut out = Vec::new();
    let mut i = 0;
    while i < slots.len() && out.len() < total {
        let day = slots[i].with_timezone(&tz).date_naive();
        let j = slots[i..].iter().position(|s| s.with_timezone(&tz).date_naive() != day).map_or(slots.len(), |p| i + p);
        let group = &slots[i..j];
        let take = per_day.min(group.len());
        for k in 0..take {
            out.push(group[k * group.len() / take]);
        }
        i = j;
    }
    out.truncate(total);
    out
}

pub fn label(t: DateTime<Utc>, tz: Tz) -> String {
    t.with_timezone(&tz).format("%a %-d %b, %-I:%M %p %Z").to_string()
}

// ---- Google APIs --------------------------------------------------------------

pub struct Google {
    token: String,
    calendar: String,
}

#[derive(Deserialize)]
struct Token {
    access_token: String,
}

async fn send_json(url: &str, method: Method, headers: Headers, body: Option<String>) -> Result<Value> {
    let mut init = RequestInit::new();
    init.with_method(method).with_headers(headers).with_body(body.map(Into::into));
    let mut res = Fetch::Request(Request::new_with_init(url, &init)?).send().await?;
    let status = res.status_code();
    let text = res.text().await?;
    if !(200..300).contains(&status) {
        return Err(Error::from(format!("Google API {status}: {}", text.chars().take(300).collect::<String>())));
    }
    serde_json::from_str(&text).map_err(|e| Error::from(e.to_string()))
}

impl Google {
    pub async fn connect(env: &Env) -> Result<Self> {
        let form = format!(
            "client_id={}&client_secret={}&refresh_token={}&grant_type=refresh_token",
            urlencode(&env.secret("GOOGLE_CLIENT_ID")?.to_string()),
            urlencode(&env.secret("GOOGLE_CLIENT_SECRET")?.to_string()),
            urlencode(&env.secret("GOOGLE_REFRESH_TOKEN")?.to_string()),
        );
        let headers = Headers::new();
        headers.set("Content-Type", "application/x-www-form-urlencoded")?;
        let v = send_json("https://oauth2.googleapis.com/token", Method::Post, headers, Some(form)).await?;
        let token: Token = serde_json::from_value(v).map_err(|e| Error::from(e.to_string()))?;
        let calendar = env.var("GOOGLE_CALENDAR_ID").map(|v| v.to_string()).unwrap_or_else(|_| "primary".into());
        Ok(Self { token: token.access_token, calendar })
    }

    fn headers(&self) -> Result<Headers> {
        let h = Headers::new();
        h.set("Authorization", &format!("Bearer {}", self.token))?;
        h.set("Content-Type", "application/json")?;
        Ok(h)
    }

    pub async fn busy(&self, from: DateTime<Utc>, to: DateTime<Utc>) -> Result<Busy> {
        let body = json!({
            "timeMin": from.to_rfc3339(),
            "timeMax": to.to_rfc3339(),
            "items": [{ "id": self.calendar }],
        });
        let v = send_json("https://www.googleapis.com/calendar/v3/freeBusy", Method::Post, self.headers()?, Some(body.to_string())).await?;
        let periods = v["calendars"][&self.calendar]["busy"].as_array().cloned().unwrap_or_default();
        Ok(periods
            .iter()
            .filter_map(|p| {
                let s = DateTime::parse_from_rfc3339(p["start"].as_str()?).ok()?;
                let e = DateTime::parse_from_rfc3339(p["end"].as_str()?).ok()?;
                Some((s.with_timezone(&Utc), e.with_timezone(&Utc)))
            })
            .collect())
    }

    /// Creates the event with a Meet link and invites the visitor.
    pub async fn book(&self, start: DateTime<Utc>, minutes: i64, name: &str, email: &str, topic: &str, request_id: &str) -> Result<Value> {
        let body = json!({
            "summary": format!("{name} / Calen Irwin"),
            "description": format!("{topic}\n\nBooked by {name} <{email}> through the calenirwin.com assistant."),
            "start": { "dateTime": start.to_rfc3339() },
            "end": { "dateTime": (start + Duration::minutes(minutes)).to_rfc3339() },
            "attendees": [{ "email": email, "displayName": name }],
            "conferenceData": { "createRequest": { "requestId": request_id, "conferenceSolutionKey": { "type": "hangoutsMeet" } } },
            "reminders": { "useDefault": true },
        });
        let url = format!(
            "https://www.googleapis.com/calendar/v3/calendars/{}/events?sendUpdates=all&conferenceDataVersion=1",
            urlencode(&self.calendar)
        );
        send_json(&url, Method::Post, self.headers()?, Some(body.to_string())).await
    }
}

fn urlencode(s: &str) -> String {
    s.bytes()
        .map(|b| match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => (b as char).to_string(),
            _ => format!("%{b:02X}"),
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn hours() -> Hours {
        Hours::parse("America/Toronto", "10-16", "mon,tue,wed,thu,fri", 12).unwrap()
    }

    #[test]
    fn slots_respect_hours_lead_time_and_busy() {
        // Sunday 6 Dec 2026, 12:00 UTC (07:00 in Toronto).
        let now = Utc.with_ymd_and_hms(2026, 12, 6, 12, 0, 0).unwrap();
        // Monday 10:00-11:00 Toronto (15:00-16:00 UTC) is busy.
        let busy = vec![(
            Utc.with_ymd_and_hms(2026, 12, 7, 15, 0, 0).unwrap(),
            Utc.with_ymd_and_hms(2026, 12, 7, 16, 0, 0).unwrap(),
        )];
        let slots = free_slots(now, &hours(), 1, 30, &busy);
        let labels: Vec<_> = slots.iter().map(|s| label(*s, hours().tz)).collect();
        assert_eq!(labels.first().unwrap(), "Mon 7 Dec, 11:00 AM EST");
        assert_eq!(labels.last().unwrap(), "Mon 7 Dec, 3:30 PM EST");
        assert_eq!(slots.len(), 10, "{labels:?}");
    }

    #[test]
    fn lead_time_and_weekends_are_skipped() {
        let now = Utc.with_ymd_and_hms(2026, 12, 11, 14, 0, 0).unwrap(); // Fri 09:00 Toronto
        let slots = free_slots(now, &hours(), 2, 60, &vec![]);
        assert!(slots.is_empty(), "Friday is inside the lead time and the weekend is closed");
    }

    #[test]
    fn spread_limits_per_day() {
        let now = Utc.with_ymd_and_hms(2026, 12, 6, 12, 0, 0).unwrap();
        let slots = free_slots(now, &hours(), 7, 30, &vec![]);
        let picked = spread(&slots, hours().tz, 3, 9);
        assert_eq!(picked.len(), 9);
        assert_eq!(label(picked[0], hours().tz), "Mon 7 Dec, 10:00 AM EST");
    }

    #[test]
    fn parse_rejects_bad_config() {
        assert!(Hours::parse("Nowhere/City", "10-16", "mon", 0).is_none());
        assert!(Hours::parse("UTC", "16-10", "mon", 0).is_none());
    }
}
