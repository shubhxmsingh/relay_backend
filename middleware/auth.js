// Authentication middleware to validate JWT from cookie or Authorization header
// Adds the decoded user payload to req.user on success
const jwt = require("jsonwebtoken");

module.exports = (req, res, next) => {
  const authHeader = req.headers && req.headers.authorization;
  const tokenFromHeader =
    authHeader && authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;

  const token = (req.cookies && req.cookies.token) || tokenFromHeader;
  if (!token) {
    return res.status(401).json({ message: "Not authenticated" });
  }

  const JWT_SECRET = process.env.JWT_SECRET;
  if (!JWT_SECRET) {
    return res.status(500).json({ message: "Server misconfigured" });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ message: "Invalid token" });
  }
};
