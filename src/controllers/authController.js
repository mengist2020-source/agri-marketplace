const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../db'); 

const login = async (req, res) => {
    try {
        const { phone, password } = req.body;
        
        console.log(`\n--- NEW LOGIN ATTEMPT ---`);
        console.log(`1. Phone received: ${phone}`);
        console.log(`2. Password received: ${password ? '******' : 'MISSING'}`);

        if (!phone || !password) {
            console.log("❌ FAIL: Missing phone or password in request.");
            return res.status(400).json({ message: "Phone and password are required." });
        }

        // Find user
        const user = await prisma.user.findUnique({ where: { phone } });
        
        if (!user) {
            console.log(`❌ FAIL: User with phone ${phone} does NOT exist in the database.`);
            return res.status(401).json({ message: "Login failed. Check your credentials." });
        }
        console.log(`✅ User found in DB. Role: ${user.role}`);

        // Compare password
        const isMatch = await bcrypt.compare(password, user.password);
        
        if (!isMatch) {
            console.log(`❌ FAIL: Password mismatch.`);
            console.log(`- Entered: ${password}`);
            console.log(`- DB Hash: ${user.password}`);
            return res.status(401).json({ message: "Login failed. Check your credentials." });
        }
        console.log(`✅ Password matched.`);

        // Generate Token
        const token = jwt.sign(
            { id: user.id, role: user.role },
            process.env.JWT_SECRET || 'default_fallback_secret',
            { expiresIn: '1d' }
        );

        console.log(`✅ Login Successful. Token generated.`);
        res.status(200).json({
            message: "Login successful",
            token,
            user: { id: user.id, phone: user.phone, role: user.role }
        });

    } catch (error) {
        console.error("🚨 SERVER ERROR DURING LOGIN:", error);
        res.status(500).json({ message: "Server error. Please try again." });
    }
};

// Register function (Keep this to create new users)
const register = async (req, res) => {
    try {
        const { phone, password, role } = req.body;
        
        const existingUser = await prisma.user.findUnique({ where: { phone } });
        if (existingUser) {
            return res.status(400).json({ message: "Phone number already registered." });
        }

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        const newUser = await prisma.user.create({
            data: { phone, password: hashedPassword, role: role || "BUYER" }
        });

        res.status(201).json({ message: "User registered successfully!", userId: newUser.id });
    } catch (error) {
        console.error("REGISTER ERROR:", error);
        res.status(500).json({ message: "Server error during registration." });
    }
};

module.exports = { login, register };
