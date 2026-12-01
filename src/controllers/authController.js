const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');

const prisma = new PrismaClient();

exports.register = async (req, res) => {
    try {
        // 1. Get data from frontend
        const { name, tradeLicense, tinNumber, role, city, phone, password } = req.body;

        // 2. Clean strings (remove accidental spaces)
        const cleanName = String(name).trim();
        const cleanTradeLicense = String(tradeLicense).trim();
        const cleanTin = String(tinNumber).trim();
        const cleanPhone = String(phone).trim();

        // 3. STRICT VALIDATION: TIN must be exactly 10 digits
        const tinRegex = /^\d{10}$/; 
        if (!tinRegex.test(cleanTin)) {
            return res.status(400).json({ 
                error: "Registration failed: TIN must be exactly 10 digits." 
            });
        }

        // 4. Validate Trade License (Minimum 5 characters)
        if (cleanTradeLicense.length < 5) {
            return res.status(400).json({ 
                error: "Registration failed: Trade License number is too short." 
            });
        }

        // 5. Check for duplicates in Database
        const existingUser = await prisma.user.findFirst({
            where: {
                OR: [
                    { tinNumber: cleanTin },
                    { phone: cleanPhone }
                ]
            }
        });

        if (existingUser) {
            return res.status(400).json({ 
                error: "Registration failed: This TIN or Phone number is already registered." 
            });
        }

        // 6. Hash the password for security
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        // 7. Save to Database
        await prisma.user.create({
            data: {
                name: cleanName,
                tradeLicense: cleanTradeLicense,
                tinNumber: cleanTin,
                role: role || "Buyer",
                city: city,
                phone: cleanPhone,
                password: hashedPassword
            }
        });

        // 8. Success response
        res.status(201).json({ message: "Registration successful!" });

    } catch (error) {
        console.error("Registration Error:", error);
        res.status(500).json({ 
            error: "Internal server error. Please try again later." 
        });
    }
};
