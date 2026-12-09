const PROJECT = "chat-46bd7";
const BASE = "https://firestore.googleapis.com/v1/projects/" + PROJECT + "/databases/(default)/documents/comments/";
const SITE = "https://inginbertanyaataurequestapp.vercel.app/#admin";

async function ambil(id) {
  const r = await fetch(BASE + encodeURIComponent(id));
  return r.ok ? r.json() : null;
}
const str = (d, k) => (d && d.fields && d.fields[k] && d.fields[k].stringValue) || "";

module.exports = async function (req, res) {
  if (req.method !== "POST") return res.status(405).json({ ok: false });

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) return res.status(500).json({ ok: false, error: "env belum diisi" });

  const id = req.body && req.body.id;
  if (typeof id !== "string" || !/^[A-Za-z0-9]{10,40}$/.test(id)) {
    return res.status(400).json({ ok: false, error: "id tidak valid" });
  }

  try {
    const c = await ambil(id);
    if (!c) return res.status(404).json({ ok: false, error: "komentar tidak ditemukan" });

    /* hanya komentar baru (maks 3 menit) dan bukan dari admin */
    if (Date.now() - new Date(c.createTime).getTime() > 3 * 60 * 1000) {
      return res.status(200).json({ ok: true, skip: "lama" });
    }
    if (c.fields && c.fields.admin && c.fields.admin.booleanValue === true) {
      return res.status(200).json({ ok: true, skip: "admin" });
    }

    const nama = str(c, "name") || "Tamu";
    const isi = str(c, "text").slice(0, 500);
    const parentId = str(c, "parent");

    let teks;
    if (parentId) {
      const p = await ambil(parentId);
      const pn = str(p, "name") || "Tamu";
      const pt = str(p, "text").slice(0, 120);
      teks = "↩️ Balasan baru\n" + nama + ": " + isi + "\n\nMembalas " + pn + ": " + pt;
    } else {
      teks = "💬 Komentar baru\n" + nama + ": " + isi;
    }
    teks += "\n\nBuka: " + SITE;

    const t = await fetch("https://api.telegram.org/bot" + token + "/sendMessage", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chat, text: teks })
    });
    if (!t.ok) {
      console.error("Telegram menolak, status", t.status);
      return res.status(502).json({ ok: false, error: "telegram " + t.status });
    }
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error("notify gagal:", e && e.message);
    return res.status(500).json({ ok: false });
  }
};
