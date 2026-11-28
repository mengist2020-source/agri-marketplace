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

// --- SECURITY MIDDLEWARE ---

// 1. Verify if the user is logged in (has a valid token)
const verifyToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  // Expecting format: "Bearer <token>"
  const token = authHeader && authHeader.split(' ')[1]; 

  if (!token) return res.status(403).json({ error: "Access denied. No token provided." });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'super_secret_key');
    req.user = decoded; // Adds { userId, role } to the request
    next();
  } catch (error) {
    res.status(401).json({ error: "Invalid or expired token." });
  }
};

// 2. Check if the user has the correct role
const requireRole = (role) => {
  return (req, res, next) => {
    if (req.user.role !== role) {
      return res.status(403).json({ error: `Access denied. Requires ${role} role.` });
    }
    next();
  };
};

// --- BASE ROUTES ---
app.get('/', (req, res) => res.send('Agri-Marketplace API is running!'));
app.get('/health', (req, res) => res.send('OK'));

// --- AUTH ROUTES (Public) ---
app.post('/api/auth/register', async (req, res) => {
  try {
    const { email, password, name, role } = req.body;
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) return res.status(400).json({ error: "Email already in use" });

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: { email, password: hashedPassword, name, role: role || "BUYER" }
    });
    
    res.status(201).json({ message: "User created successfully", userId: user.id });
  } catch (error) {
    res.status(500).json({ error: "Registration failed." });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await prisma.user.findUnique({ where: { email } });
    
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    // Create Token
    const token = jwt.sign(
      { userId: user.id, role: user.role }, 
      process.env.JWT_SECRET || 'super_secret_key', 
      { expiresIn: '1d' }
    );
    
    res.json({ message: "Login successful", token, role: user.role, userId: user.id });
  } catch (error) {
    res.status(500).json({ error: "Login failed" });
  }
});

// --- ITEM ROUTES ---

// ONLY SUPPLIERS can post items
app.post('/api/items', verifyToken, requireRole('SUPPLIER'), async (req, res) => {
  try {
    const { itemType, price, grade, localArea } = req.body;
    
    // We get the supplierId directly from the token (secure!)
    const supplierId = req.user.userId; 

    const newItem = await prisma.item.create({
      data: { supplierId, itemType, price: parseFloat(price), grade, localArea }
    });
    res.status(201).json({ message: "Item posted successfully!", item: newItem });
  } catch (error) {
    res.status(500).json({ error: "Failed to post item" });
  }
});

// ANY logged-in user can browse items
app.get('/api/items', verifyToken, async (req, res) => {
  try {
    const items = await prisma.item.findMany();
    res.json(items);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch items" });
  }
});

// --- BUYER ROUTES ---

// ONLY BUYERS can create requests
app.post('/api/buyer-requests', verifyToken, requireRole('BUYER'), async (req, res) => {
  try {
    const { itemType, quantity, quality, place, ecxStatus } = req.body;
    
    // We get the buyerId directly from the token (secure!)
    const buyerId = req.user.userId;

    const newRequest = await prisma.buyerRequest.create({
      data: { buyerId, itemType, quantity: parseFloat(quantity), quality, place, ecxStatus }
    });
    res.status(201).json({ message: "Buyer request created!", request: newRequest });
  } catch (error) {
    res.status(500).json({ error: "Failed to create request" });
  }
});

app.get('/api/buyer-requests', verifyToken, async (req, res) => {
  try {
    const requests = await prisma.buyerRequest.findMany();
    res.json(requests);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch requests" });
  }
});

// --- DEAL & TRANSACTION ROUTES ---

// ONLY BUYERS can make an offer
app.post('/api/deals/offer', verifyToken, requireRole('BUYER'), async (req, res) => {
  try {
    const { itemId, offeredPrice } = req.body;
    const buyerId = req.user.userId; // Secure!

    const deal = await prisma.deal.create({
      data: { itemId: parseInt(itemId), buyerId, agreedPrice: parseFloat(offeredPrice), status: "PENDING" }
    });
    res.status(201).json({ message: "Offer sent to supplier", deal });
  } catch (error) {
    res.status(500).json({ error: "Failed to make offer" });
  }
});

// ONLY SUPPLIERS can agree to a deal
app.post('/api/deals/agree', verifyToken, requireRole('SUPPLIER'), async (req, res) => {
  try {
    const { dealId } = req.body;
    const deal = await prisma.deal.findUnique({ 
      where: { id: parseInt(dealId) },
      include: { item: true } // Need item info to check supplier
    });

    if (!deal) return res.status(404).json({ error: "Deal not found" });
    
    // SECURITY CHECK: Ensure this supplier actually owns the item in the deal
    if (deal.item.supplierId !== req.user.userId) {
      return res.status(403).json({ error: "You can only agree to deals for your own items." });
    }

    const guaranteeAmount = deal.agreedPrice * 0.10;

    const result = await prisma.$transaction([
      prisma.deal.update({ where: { id: parseInt(dealId) }, data: { status: "AGREED" } }),
      prisma.transaction.create({ data: { dealId: parseInt(dealId), guaranteeAmount, status: "HELD" } })
    ]);

    res.json({ message: "Agreement reached! 10% guarantee created.", deal: result[0], guarantee: result[1] });
  } catch (error) {
    res.status(500).json({ error: "Failed to agree to deal" });
  }
});

app.post('/api/deals/complete', verifyToken, async (req, res) => {
  try {
    const { dealId } = req.body;

    const result = await prisma.$transaction([
      prisma.deal.update({ where: { id: parseInt(dealId) }, data: { status: "COMPLETED" } }),
      prisma.transaction.update({ where: { dealId: parseInt(dealId) }, data: { status: "RELEASED" } })
    ]);

    res.json({ message: "Transaction complete. Guarantee released.", result });
  } catch (error) {
    res.status(500).json({ error: "Failed to complete transaction" });
  }
});

// --- START SERVER ---
const PORT = process.env.PORT || 4000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
});
