module.exports = async function (req, res) {
  if (req.method !== "POST") return res.status(405).end();
  const b = req.body || {};
  const text = "💬 " + String(b.name || "Tamu").slice(0, 40) + ": " + String(b.text || "").slice(0, 500) +
    (process.env.ADMIN_URL ? "\n\nBalas: " + process.env.ADMIN_URL : "");
  try {
    await fetch("https://api.telegram.org/bot" + process.env.TG_TOKEN + "/sendMessage", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: process.env.TG_CHAT, text })
    });
  } catch (e) {}
  res.status(200).json({ ok: true });
};
