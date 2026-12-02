const bcrypt = require('bcrypt'); // 🟢 FIXED: Using 'bcrypt', NOT 'bcryptjs'
const jwt = require('jsonwebtoken');
const prisma = require('../db');

const JWT_SECRET = process.env.JWT_SECRET;

// ==========================================
// 1. LOGIN
// ==========================================
exports.login = async (req, res) => {
    try {
        const { phone, password } = req.body;
        const user = await prisma.user.findUnique({ where: { phone: String(phone).trim() } });
        
        if (!user || !(await bcrypt.compare(password, user.password))) {
            return res.status(401).json({ error: "Invalid credentials." });
        }

        // Allow Admins to bypass the Pending check
        if (user.status === 'Pending' && user.role !== 'Admin') {
            return res.status(403).json({ error: "Your account is pending Admin approval. Please check back later." });
        }
        
        const token = jwt.sign(
            { userId: user.id, role: user.role, codedId: user.codedId }, 
            JWT_SECRET, 
            { expiresIn: '1d' }
        );
        
        res.status(200).json({ 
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
// 2. FETCH USERS
// ==========================================
exports.getUsers = async (req, res) => {
    try {
        const users = await prisma.user.findMany({ orderBy: { createdAt: 'desc' } });
        res.status(200).json(users);
    } catch (error) { 
        res.status(500).json({ error: "Failed to fetch users." }); 
    }
};

// ==========================================
// 3. APPROVE USER & GENERATE ID
// ==========================================
exports.approveUser = async (req, res) => {
    try {
        const user = await prisma.user.findUnique({ where: { id: Number(req.params.id) } });
        if (!user) return res.status(404).json({ error: "User not found" });

        // Assign the correct prefix based on role
        let prefix = 'B'; // Default to Buyer
        if (user.role === 'Seller') prefix = 'S';
        if (user.role === 'Admin') prefix = 'A'; 

        // Loop through numbers until we find an unused ID (Collision Proof)
        let nextNum = 1;
        let codedId = "";
        let isUnique = false;
        
        while (!isUnique) {
            codedId = `${prefix}-${String(nextNum).padStart(4, '0')}`;
            const existing = await prisma.user.findUnique({ where: { codedId } });
            if (!existing) {
                isUnique = true;
            } else {
                nextNum++;
            }
        }

        const updated = await prisma.user.update({
            where: { id: user.id },
            data: { status: 'Approved', codedId }
        });
        res.json({ ok: true, data: updated });
    } catch (error) { 
        console.error("Approve User Error:", error);
        res.status(500).json({ error: error.message }); 
    }
};

// ==========================================
// 4. FETCH POSTS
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
// 5. APPROVE POST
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
// 6. FETCH DEALS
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
// 7. APPROVE DEAL OFFER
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
