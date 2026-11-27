import express from 'express';
import cors from 'cors';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';

const app = express();
const prisma = new PrismaClient();

// Middleware
app.use(cors());
app.use(express.json());

// --- BASE ROUTES ---
app.get('/', (req, res) => res.send('Agri-Marketplace API is running!'));
app.get('/health', (req, res) => res.send('OK'));

// --- AUTH ROUTES (Real Database Logic) ---

// 1. Register (Buyer, Supplier, or Admin)
app.post('/api/auth/register', async (req, res) => {
  try {
    const { email, password, name, role } = req.body;
    
    // Check if user already exists
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) return res.status(400).json({ error: "Email already in use" });

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);
    
    // Save to database
    const user = await prisma.user.create({
      data: { 
        email, 
        password: hashedPassword, 
        name, 
        role: role || "BUYER" // Default to BUYER if not provided
      }
    });
    
    res.status(201).json({ message: "User created successfully", userId: user.id });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Registration failed. Check server logs." });
  }
});

// 2. Login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await prisma.user.findUnique({ where: { email } });
    
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    const token = jwt.sign(
      { userId: user.id, role: user.role }, 
      process.env.JWT_SECRET || 'super_secret_key', 
      { expiresIn: '1d' }
    );
    
    res.json({ message: "Login successful", token, role: user.role });
  } catch (error) {
    res.status(500).json({ error: "Login failed" });
  }
});

// --- ITEM ROUTES (Supplier) ---

// 3. Post an Item (Saves to DB)
app.post('/api/items', async (req, res) => {
  try {
    const { itemType, price, grade, localArea, supplierId } = req.body;
    
    const newItem = await prisma.item.create({
      data: {
        supplierId: parseInt(supplierId),
        itemType,
        price: parseFloat(price),
        grade,
        localArea
      }
    });
    
    res.status(201).json({ message: "Item posted successfully!", item: newItem });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to post item" });
  }
});

// 4. Browse Items
app.get('/api/items', async (req, res) => {
  try {
    const items = await prisma.item.findMany();
    res.json(items);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch items" });
  }
});

// --- BUYER ROUTES ---

// 5. Create Buyer Request (Saves to DB)
app.post('/api/buyer-requests', async (req, res) => {
  try {
    const { itemType, quantity, quality, place, ecxStatus, buyerId } = req.body;
    
    const newRequest = await prisma.buyerRequest.create({
      data: {
        buyerId: parseInt(buyerId),
        itemType,
        quantity: parseFloat(quantity),
        quality,
        place,
        ecxStatus
      }
    });
    
    res.status(201).json({ message: "Buyer request created!", request: newRequest });
  } catch (error) {
    res.status(500).json({ error: "Failed to create request" });
  }
});

// 6. Browse Buyer Requests
app.get('/api/buyer-requests', async (req, res) => {
  try {
    const requests = await prisma.buyerRequest.findMany();
    res.json(requests);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch requests" });
  }
});

// --- START SERVER ---
const PORT = process.env.PORT || 4000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
});
