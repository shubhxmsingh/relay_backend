const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  // Do not throw to avoid crashing dev, but log loudly
  console.warn('JWT_SECRET is not set. Please configure it in environment variables.');
}

function signToken(payload, options = {}) {
  const expiresIn = options.expiresIn || '1h';
  return jwt.sign(payload, JWT_SECRET, { expiresIn });
}

function verifyToken(token) {
  return jwt.verify(token, JWT_SECRET);
}

function decodeToken(token) {
  return jwt.decode(token);
}

module.exports = { signToken, verifyToken, decodeToken };



