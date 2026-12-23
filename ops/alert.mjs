const REPEAT_AFTER_MS = 15 * 60 * 1000;
const sentAt = new Map();

export async function alert(text) {
  console.error(`ALERT ${text}`);
  const url = process.env.ALERT_WEBHOOK_URL;
  if (!url) return;
  const last = sentAt.get(text) ?? 0;
  if (Date.now() - last < REPEAT_AFTER_MS) return;
  sentAt.set(text, Date.now());
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text, content: text }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) console.error(`alert webhook answered ${res.status}`);
  } catch (e) {
    console.error(`alert webhook failed: ${e.message}`);
  }
}
