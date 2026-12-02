const bcrypt = require('bcrypt');
const prisma = require('../db');

exports.register = async (req, res) => {
    try {
        const { name, tradeLicense, tinNumber, role, city, phone, password } = req.body;

        // 1. Clean inputs
        const cleanName = String(name).trim();
        const cleanTradeLicense = String(tradeLicense).trim();
        const cleanTin = String(tinNumber).trim();
        const cleanPhone = String(phone).trim();

        // 2. Strict TIN Validation (Exactly 10 digits)
        if (!/^\d{10}$/.test(cleanTin)) {
            return res.status(400).json({ error: "TIN must be exactly 10 digits." });
        }

        // 3. Trade License Validation (Minimum 5 characters)
        if (cleanTradeLicense.length < 5) {
            return res.status(400).json({ error: "Trade License number is too short." });
        }

        // 4. Password Validation (Optional but recommended)
        if (password.length < 6) {
            return res.status(400).json({ error: "Password must be at least 6 characters." });
        }

        // 5. Check for duplicates (TIN or Phone)
        const existingUser = await prisma.user.findFirst({
            where: {
                OR: [
                    { tinNumber: cleanTin },
                    { phone: cleanPhone }
                ]
            }
        });

        if (existingUser) {
            return res.status(400).json({ error: "This TIN or Phone number is already registered." });
        }

        // 6. Hash the password
        const hashedPassword = await bcrypt.hash(password, 10);

        // 7. Create the User with Pending Status
        await prisma.user.create({
            data: {
                name: cleanName,
                tradeLicense: cleanTradeLicense,
                tinNumber: cleanTin,
                role: ["Buyer", "Seller"].includes(role) ? role : "Buyer", // Prevent Admin creation
                city: city,
                phone: cleanPhone,
                password: hashedPassword,
                status: 'Pending' // 🟢 FORCED PENDING STATUS
            }
        });

        // 8. Success Response
        res.status(201).json({ 
            message: "Registration successful! Your account is pending Admin approval." 
        });

    } catch (error) {
        console.error("Registration Error:", error);
        res.status(500).json({ error: "Internal server error. Please try again later." });
    }
};
