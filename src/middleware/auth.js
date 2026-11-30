import jwt from 'jsonwebtoken';

export function auth(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ ok: false, error: 'No token' });
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET || 'secret123');
    next();
  } catch (err) {
    res.status(401).json({ ok: false, error: 'Invalid token' });
  }
}

export function requireRole(role) {
  return (req, res, next) => {
    if (req.user.role !== role) return res.status(403).json({ ok: false, error: 'Forbidden' });
    next();
  };
}

export function requireVerified(req, res, next) {
  if (req.user.status !== 'verified' && req.user.role !== 'admin') {
    return res.status(403).json({ ok: false, error: 'Account pending Admin approval' });
  }
  next();
}
