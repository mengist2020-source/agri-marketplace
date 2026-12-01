const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_fallback_key';

module.exports = (req, res, next) => {
    // Look for token in the header
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: "Access denied. Please log in." });
    }

    const token = authHeader.split(' ')[1];

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        req.user = decoded; // Attach user data to the request
        next(); // Move to the next function (getUsers)
    } catch (error) {
        res.status(401).json({ error: "Invalid or expired token. Please log in again." });
    }
};
