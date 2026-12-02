const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const prisma = require('../db'); // Uses the singleton

const JWT_SECRET = process.env.JWT_SECRET;

// ==========================================
// 1. LOGIN (For Both Admins and Regular Users)
// ==========================================
exports.login = async (req, res) => {
    try {
        const { phone, password } = req.body;
        const cleanPhone = String(phone).trim();

        // 1. Find the user
        const user = await prisma.user.findUnique({ where: { phone: cleanPhone } });
        
        // 2. Check credentials
        if (!user || !(await bcrypt.compare(password, user.password))) {
            return res.status(401).json({ error: "Invalid phone number or password." });
        }

        // 🛑 3. Block Pending Users
        if (user.status === 'Pending') {
            return res.status(403).json({ error: "Your account is pending Admin approval. Please check back later." });
        }
        
        // 4. Generate Token
        const token = jwt.sign(
            { userId: user.id, role: user.role, codedId: user.codedId }, 
            JWT_SECRET, 
            { expiresIn: '1d' }
        );
        
        // 🟢 5. Send name, role, and codedId back to the frontend
        res.status(200).json({ 
            message: "Login successful",
            token, 
            role: user.role,
            name: user.name,
            codedId: user.codedId 
        });
    } catch (error) { 
        console.error("Login Error:", error);
        res.status(500).json({ error: "Internal server error." }); 
    }
};

// ==========================================
// 2. FETCH USERS (For Admin Dashboard)
// ==========================================
exports.getUsers = async (req, res) => {
    try {
        const users = await prisma.user.findMany({ 
            orderBy: { createdAt: 'desc' } 
        });
        res.status(200).json(users);
    } catch (error) {
        res.status(500).json({ error: "Failed to fetch users." });
    }
};

// ==========================================
// 3. APPROVE USER & GENERATE ID (S-0001 / B-0001)
// ==========================================
exports.approveUser = async (req, res) => {
    try {
        const user = await prisma.user.findUnique({ where: { id: Number(req.params.id) } });
        if (!user) return res.status(404).json({ error: "User not found" });

        // Only generate ID if they don't already have one
        let codedId = user.codedId;
        
        if (!codedId) {
            const prefix = user.role === 'Seller' ? 'S' : 'B';
            // Count how many approved users with this role exist to get the next number
            const count = await prisma.user.count({ 
                where: { role: user.role, status: 'Approved' } 
            });
            codedId = `${prefix}-${String(count + 1).padStart(4, '0')}`;
        }

        const updatedUser = await prisma.user.update({
            where: { id: user.id },
            data: { status: 'Approved', codedId }
        });
        
        res.json({ ok: true, data: updatedUser });
    } catch (error) { 
        console.error("Approve User Error:", error);
        res.status(500).json({ error: error.message }); 
    }
};

// ==========================================
// 4. FETCH POSTS (For Admin Dashboard)
// ==========================================
exports.getPosts = async (req, res) => {
    try {
        const posts = await prisma.post.findMany({ 
            include: { seller: { select: { name: true, codedId: true } } },
            orderBy: { createdAt: 'desc' } 
        });
        res.status(200).json(posts);
    } catch (error) { 
        res.status(500).json({ error: "Failed to fetch posts." }); 
    }
};

// ==========================================
// 5. APPROVE POST (Set status to live)
// ==========================================
exports.approvePost = async (req, res) => {
    try {
        const post = await prisma.post.update({
            where: { id: Number(req.params.id) },
            data: { status: 'live' }
        });
        res.json({ ok: true, data: post });
    } catch (error) { 
        res.status(500).json({ error: error.message }); 
    }
};

// ==========================================
// 6. FETCH DEALS (For Admin Dashboard)
// ==========================================
exports.getDeals = async (req, res) => {
    try {
        const deals = await prisma.dealRequest.findMany({
            include: { 
                post: { select: { product: true } },
                buyer: { select: { name: true, codedId: true } }
            },
            orderBy: { createdAt: 'desc' }
        });
        res.status(200).json(deals);
    } catch (error) { 
        res.status(500).json({ error: "Failed to fetch deals." }); 
    }
};

// ==========================================
// 7. APPROVE DEAL OFFER (Allows Buyer to pay escrow)
// ==========================================
exports.approveDeal = async (req, res) => {
    try {
        const deal = await prisma.dealRequest.update({
            where: { id: Number(req.params.id) },
            data: { adminApproved: true }
        });
        res.json({ ok: true, data: deal });
    } catch (error) { 
        res.status(500).json({ error: error.message }); 
    }
};
