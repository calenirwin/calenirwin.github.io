//! Email to Cale through a Cloudflare Email Routing `send_email` binding.
//! The binding can only deliver to verified destination addresses on the
//! account, and the recipient comes from the CALE_EMAIL secret, so a visitor
//! can never choose who receives mail.

use base64::{engine::general_purpose::STANDARD as B64, Engine};
use worker::*;

pub struct Outgoing<'a> {
    pub from: &'a str,
    pub to: &'a str,
    pub reply_to: Option<&'a str>,
    pub subject: &'a str,
    pub body: &'a str,
    pub message_id: &'a str,
    pub date: &'a str,
}

/// Keep header values on one line so visitor text cannot add headers.
fn header_safe(s: &str) -> String {
    s.chars().filter(|c| !c.is_control()).collect::<String>().trim().to_string()
}

fn encode_word(s: &str) -> String {
    let s = header_safe(s);
    if s.is_ascii() {
        s
    } else {
        format!("=?UTF-8?B?{}?=", B64.encode(s))
    }
}

pub fn valid_email(s: &str) -> bool {
    let s = s.trim();
    let Some((local, domain)) = s.split_once('@') else { return false };
    s.len() <= 254
        && !local.is_empty()
        && domain.contains('.')
        && !domain.starts_with('.')
        && !domain.ends_with('.')
        && s.chars().all(|c| c.is_ascii_graphic() && !"<>()[],;:\\\"".contains(c))
}

/// RFC 5322 message with a base64 UTF-8 text body.
pub fn build_mime(m: &Outgoing) -> String {
    let mut out = String::new();
    out.push_str(&format!("From: \"calenirwin.com assistant\" <{}>\r\n", header_safe(m.from)));
    out.push_str(&format!("To: <{}>\r\n", header_safe(m.to)));
    if let Some(r) = m.reply_to.filter(|r| valid_email(r)) {
        out.push_str(&format!("Reply-To: <{}>\r\n", header_safe(r)));
    }
    out.push_str(&format!("Subject: {}\r\n", encode_word(m.subject)));
    out.push_str(&format!("Message-ID: <{}>\r\n", header_safe(m.message_id)));
    out.push_str(&format!("Date: {}\r\n", header_safe(m.date)));
    out.push_str("MIME-Version: 1.0\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n");
    let encoded = B64.encode(m.body);
    for chunk in encoded.as_bytes().chunks(76) {
        out.push_str(std::str::from_utf8(chunk).unwrap_or_default());
        out.push_str("\r\n");
    }
    out
}

pub async fn send(env: &Env, m: &Outgoing<'_>) -> Result<()> {
    let binding = env.send_email("EMAIL")?;
    let raw = build_mime(m);
    let message = EmailMessage::new(m.from, m.to, &raw).map_err(|e| Error::from(format!("{e:?}")))?;
    binding
        .send(&message)
        .await
        .map_err(|e| Error::from(format!("email send failed: {e:?}")))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mime_resists_header_injection() {
        let raw = build_mime(&Outgoing {
            from: "assistant@calenirwin.com",
            to: "cale@example.com",
            reply_to: Some("visitor@example.org"),
            subject: "Hi\r\nBcc: evil@example.com",
            body: "Héllo",
            message_id: "1@calenirwin.com",
            date: "Sun, 06 Dec 2026 12:00:00 +0000",
        });
        assert!(!raw.contains("\r\nBcc:"));
        assert!(raw.contains("Reply-To: <visitor@example.org>"));
        assert!(raw.contains(&B64.encode("Héllo")));
    }

    #[test]
    fn bad_reply_to_is_dropped() {
        let raw = build_mime(&Outgoing {
            from: "a@calenirwin.com",
            to: "c@example.com",
            reply_to: Some("not an email"),
            subject: "Café",
            body: "x",
            message_id: "1@calenirwin.com",
            date: "d",
        });
        assert!(!raw.contains("Reply-To"));
        assert!(raw.contains("=?UTF-8?B?"));
    }

    #[test]
    fn email_validation() {
        assert!(valid_email("a.b@example.co.uk"));
        assert!(!valid_email("a@b"));
        assert!(!valid_email("a b@example.com"));
        assert!(!valid_email("<a@example.com>"));
    }
}
