const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
    console.error("FATAL ERROR: JWT_SECRET is not defined in .env");
    process.exit(1);
}

// 1. Check if user is logged in
const requireAuth = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: "Access denied. Please log in." });
    }

    const token = authHeader.split(' ')[1];
    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        req.user = decoded; // Attaches { userId, role }
        next(); 
    } catch (error) {
        res.status(401).json({ error: "Invalid or expired token." });
    }
};

// 2. Check if user has the correct role
const requireRole = (role) => {
    return (req, res, next) => {
        requireAuth(req, res, () => {
            if (req.user.role !== role) {
                return res.status(403).json({ error: "Forbidden. Insufficient permissions." });
            }
            next();
        });
    };
};

module.exports = { requireAuth, requireRole };
