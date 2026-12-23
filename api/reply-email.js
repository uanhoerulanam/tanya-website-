const admin = require("firebase-admin");
const nodemailer = require("nodemailer");

const ADMIN_EMAIL = "akunbebas083836@gmail.com";
const ALLOWED_ORIGIN = "https://inginbertanyaataurequestapp.vercel.app";

function getAdminApp() {
  if (admin.apps.length) return admin.app();
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT belum diatur");
  const serviceAccount = JSON.parse(raw);
  return admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));
}

module.exports = async function (req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Method tidak diizinkan" });
  }
  if (req.headers.origin && req.headers.origin !== ALLOWED_ORIGIN) {
    return res.status(403).json({ ok: false, error: "Origin tidak diizinkan" });
  }

  try {
    const body = req.body || {};
    const { idToken, commentId, reply } = body;
    if (typeof idToken !== "string" || typeof commentId !== "string" ||
        typeof reply !== "string" || !/^[A-Za-z0-9]{20,40}$/.test(commentId) ||
        !reply.trim() || reply.length > 500) {
      return res.status(400).json({ ok: false, error: "Data tidak valid" });
    }

    const app = getAdminApp();
    const decoded = await admin.auth(app).verifyIdToken(idToken);
    if (decoded.email !== ADMIN_EMAIL || decoded.email_verified !== true) {
      return res.status(403).json({ ok: false, error: "Akses admin ditolak" });
    }

    // Alamat penerima dibaca dari koleksi privat di server, bukan dipercaya dari browser.
    const privateDoc = await admin.firestore(app).collection("privateEmails").doc(commentId).get();
    if (!privateDoc.exists || !privateDoc.data().email) {
      return res.status(404).json({ ok: false, error: "Email pengunjung tidak tersedia" });
    }
    const email = privateDoc.data().email;
    if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ ok: false, error: "Alamat email tidak valid" });
    }

    const user = process.env.GMAIL_USER;
    const appPassword = process.env.GMAIL_APP_PASSWORD;
    if (!user || !appPassword) {
      return res.status(500).json({ ok: false, error: "Konfigurasi Gmail belum lengkap" });
    }

    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user, pass: appPassword }
    });
    const siteUrl = ALLOWED_ORIGIN + "/?comment=" + encodeURIComponent(commentId);
    const safeReply = escapeHtml(reply).replace(/\n/g, "<br>");

    await transporter.sendMail({
      from: `ANKRAIXMOTION <${user}>`,
      to: email,
      subject: "Komentar kamu sudah dibalas",
      text: `Admin sudah membalas komentar kamu.\n\n${reply}\n\nLihat website: ${siteUrl}`,
      html: `<!doctype html><html lang="id"><body style="margin:0;padding:24px;background:#f4f5f7;font-family:Arial,sans-serif;color:#20242b"><div style="max-width:520px;margin:auto;background:#fff;border:1px solid #e3e5e8;border-radius:10px;padding:24px"><h2 style="font-size:19px;margin:0 0 14px">Komentar kamu sudah dibalas</h2><p style="line-height:1.6">Admin ANKRAIXMOTION sudah membalas pesan yang kamu kirim.</p><div style="padding:14px;background:#f6f7f8;border-radius:7px;line-height:1.6">${safeReply}</div><p style="margin:22px 0"><a href="${siteUrl}" style="display:inline-block;padding:11px 16px;background:#285b91;color:#fff;text-decoration:none;border-radius:7px">Lihat balasan di website</a></p><p style="font-size:12px;color:#747b85">Email otomatis dari website ANKRAIXMOTION. Tidak perlu membalas email ini.</p></div></body></html>`
    });

    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error("reply-email error:", error && error.message);
    return res.status(500).json({ ok: false, error: "Email gagal dikirim. Periksa konfigurasi server." });
  }
};
