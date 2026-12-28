// The "resend" package is loaded only when the admin login code is emailed.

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

  const { Resend } = require("resend");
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

// Sends an admin's reply to the job seeker who opened a support ticket.
async function sendSupportReplyEmail({ ticket, message }) {
  if (process.env.EMAIL_DRY_RUN === "true" && process.env.NODE_ENV !== "production") {
    console.log(`[EMAIL_DRY_RUN] Support reply for ${ticket.ticketNumber} to ${ticket.email}`);
    return;
  }

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) {
    const error = new Error("RESEND_API_KEY and EMAIL_FROM must be set.");
    error.code = "EMAIL_CONFIG_MISSING";
    throw error;
  }

  const replyTo = String(process.env.SUPPORT_REPLY_TO || "").trim();
  const text = [
    `Hi ${ticket.name},`,
    "",
    message,
    "",
    `Ticket: ${ticket.ticketNumber}`,
    "You can also read this reply under Support tickets on VentrixCareerOS.",
    "",
    "Ventrix support"
  ].join("\n");
  const html = `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px;color:#172033;line-height:1.6">
        <p>Hi ${escapeHtml(ticket.name)},</p>
        <div style="white-space:pre-wrap">${escapeHtml(message)}</div>
        <hr style="border:0;border-top:1px solid #e4e7ec;margin:20px 0">
        <p style="color:#667085;font-size:13px">Ticket ${escapeHtml(ticket.ticketNumber)}: ${escapeHtml(ticket.subject)}<br>
        You can also read this reply under Support tickets on VentrixCareerOS.</p>
      </div>`;

  // Resend's HTTP API, so the admin API needs no extra package.
  let response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [ticket.email],
        ...(replyTo ? { reply_to: replyTo } : {}),
        subject: `Re: ${ticket.subject} [${ticket.ticketNumber}]`,
        text,
        html
      })
    });
  } catch (error) {
    const sendError = new Error(`Email service unreachable: ${error.message}`);
    sendError.code = "EMAIL_SEND_FAILED";
    throw sendError;
  }

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const sendError = new Error(body.message || `Email sending failed (${response.status})`);
    sendError.code = "EMAIL_SEND_FAILED";
    throw sendError;
  }
}

module.exports = { sendAdminOtpEmail, sendSupportReplyEmail };
