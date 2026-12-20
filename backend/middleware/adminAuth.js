const jwt = require("jsonwebtoken");

const TOKEN_TYPE = "admin-panel";
const TOKEN_LIFETIME = "8h";

function secret() {
  return process.env.ADMIN_JWT_SECRET;
}

// Tokens are signed with ADMIN_JWT_SECRET (not the main site's secret), so a token
// from the public website can never open the admin panel and vice versa.
function signAdminToken(userId) {
  return jwt.sign({ typ: TOKEN_TYPE, role: "ADMIN" }, secret(), {
    subject: userId,
    expiresIn: TOKEN_LIFETIME
  });
}

function authenticateAdminToken(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Authentication required. Please log in."
    });
  }

  try {
    const payload = jwt.verify(token, secret());
    if (payload.typ !== TOKEN_TYPE || !payload.sub) throw new Error("wrong token");
    req.auth = { userId: payload.sub };
    return next();
  } catch {
    return res.status(401).json({
      success: false,
      message: "Your session has expired. Please log in again."
    });
  }
}

module.exports = { signAdminToken, authenticateAdminToken };
