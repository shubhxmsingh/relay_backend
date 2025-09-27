// Authentication middleware to validate JWT from cookie or Authorization header
// Adds the decoded user payload to req.user on success
const { verifyToken } = require("../utils/jwt");

module.exports = (req, res, next) => {
  const authHeader = req.headers && req.headers.authorization;
  const tokenFromHeader =
    authHeader && authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;

  const token = (req.cookies && req.cookies.token) || tokenFromHeader;
  if (!token) {
    return res.status(401).json({ message: "Not authenticated" });
  }

  try {
    const decoded = verifyToken(token);
    // Ensure consistent user object structure
    req.user = decoded.user || decoded;
    next();
  } catch (err) {
    console.error("Auth middleware error:", err.message);
    return res.status(401).json({ message: "Invalid token" });
  }
};
