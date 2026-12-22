/**
 * PreyLang-AI Gmail relay (Google Apps Script). Sends password-reset emails from this Gmail account
 * over HTTPS, for hosts that block SMTP ports (Render free plan). About 100 emails a day on free Gmail.
 *
 * Setup: script.google.com → New project → paste this file → set SECRET → Deploy → New deployment →
 * type "Web app", Execute as "Me", Who has access "Anyone" → Deploy → allow access → copy the Web app URL.
 * On the backend host set MAIL_RELAY_URL = that URL and MAIL_RELAY_SECRET = the same SECRET.
 */
const SECRET = "PUT-A-LONG-RANDOM-SECRET-HERE";

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    if (body.secret !== SECRET) return reply({ ok: false, error: "forbidden" });
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(body.to || "")) return reply({ ok: false, error: "bad recipient" });
    MailApp.sendEmail({
      to: body.to,
      subject: String(body.subject || "PreyLang-AI").slice(0, 200),
      body: String(body.text || ""),
      htmlBody: String(body.html || ""),
      name: String(body.name || "PreyLang-AI").slice(0, 60),
    });
    return reply({ ok: true });
  } catch (err) {
    return reply({ ok: false, error: String(err).slice(0, 120) });
  }
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
