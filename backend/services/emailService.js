const { Resend } = require("resend");

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));
}

async function sendAdminOtpEmail(email, otp) {
  // Local testing only: show the code in the terminal. Never active in production.
  if (process.env.EMAIL_DRY_RUN === "true" && process.env.NODE_ENV !== "production") {
    console.log(`[EMAIL_DRY_RUN] Admin login code for ${email}: ${otp}`);
    return;
  }

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) {
    const error = new Error("RESEND_API_KEY and EMAIL_FROM must be set.");
    error.code = "EMAIL_CONFIG_MISSING";
    throw error;
  }

  const { error } = await new Resend(apiKey).emails.send({
    from,
    to: [email],
    subject: "Your VentrixCarros admin login code",
    text: `Your admin login code is ${otp}. It expires in 10 minutes. If this wasn't you, change your password.`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#172033">
        <h2>Admin login verification</h2>
        <p>Use this code to finish signing in to the VentrixCarros admin panel:</p>
        <div style="font-size:32px;font-weight:bold;letter-spacing:8px;padding:18px;background:#f1f5f9;text-align:center;border-radius:8px">${escapeHtml(otp)}</div>
        <p>This code expires in 10 minutes. If you did not try to sign in, change your password.</p>
      </div>`
  });

  if (error) {
    const sendError = new Error(error.message || "Email sending failed");
    sendError.code = "EMAIL_SEND_FAILED";
    throw sendError;
  }
}

module.exports = { sendAdminOtpEmail };
