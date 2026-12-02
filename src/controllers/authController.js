const bcrypt = require('bcryptjs'); // Make sure you installed this: npm install bcryptjs
const jwt = require('jsonwebtoken');
const prisma = require('../db'); // This imports your database connection from src/db.js

// ==========================================
// 1. REGISTER USER
// ==========================================
const register = async (req, res) => {
    try {
        const { phone, password, role } = req.body;

        // Validation
        if (!phone || !password) {
            return res.status(400).json({ message: "Phone and password are required." });
        }

        // Check if user already exists
        const existingUser = await prisma.user.findUnique({ 
            where: { phone: phone } 
        });
        
        if (existingUser) {
            return res.status(400).json({ message: "This phone number is already registered." });
        }

        // Hash the password (using bcryptjs for Render compatibility)
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        // Create the user in the database
        const newUser = await prisma.user.create({
            data: {
                phone: phone,
                password: hashedPassword,
                role: role || "BUYER" // Defaults to BUYER if not provided
            }
        });

        res.status(201).json({ 
            message: "User registered successfully!", 
            userId: newUser.id 
        });

    } catch (error) {
        console.error("REGISTER ERROR:", error);
        res.status(500).json({ message: "Server error during registration." });
    }
};

// ==========================================
// 2. LOGIN USER
// ==========================================
const login = async (req, res) => {
    try {
        const { phone, password } = req.body;

        // Validation
        if (!phone || !password) {
            return res.status(400).json({ message: "Phone and password are required." });
        }

        // Find the user in the database
        const user = await prisma.user.findUnique({ 
            where: { phone: phone } 
        });

        // If user doesn't exist, send generic error (security best practice)
        if (!user) {
            console.log(`Login failed: No user found with phone ${phone}`);
            return res.status(401).json({ message: "Login failed. Check your credentials." });
        }

        // Compare the entered password with the hashed password in the database
        const isMatch = await bcrypt.compare(password, user.password);

        if (!isMatch) {
            console.log(`Login failed: Incorrect password for phone ${phone}`);
            return res.status(401).json({ message: "Login failed. Check your credentials." });
        }

        // Generate JWT Token (Valid for 1 day)
        const token = jwt.sign(
            { id: user.id, role: user.role },
            process.env.JWT_SECRET || 'fallback_secret_key_change_this', // Uses .env on Render
            { expiresIn: '1d' }
        );

        // Send success response with token
        res.status(200).json({
            message: "Login successful",
            token: token,
            user: { 
                id: user.id, 
                phone: user.phone, 
                role: user.role 
            }
        });

    } catch (error) {
        console.error("LOGIN ERROR:", error);
        res.status(500).json({ message: "Server error during login. Please try again later." });
    }
};

// ==========================================
// EXPORT FUNCTIONS
// ==========================================
module.exports = { 
    register, 
    login 
};
