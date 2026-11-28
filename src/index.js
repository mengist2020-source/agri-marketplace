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

// --- AUTH ROUTES ---

// 1. Register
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

// 3. Post an Item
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

// 5. Create Buyer Request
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

// --- DEAL & TRANSACTION ROUTES ---

// 7. Buyer makes an offer
app.post('/api/deals/offer', async (req, res) => {
  try {
    const { itemId, buyerId, offeredPrice } = req.body;
    
    const deal = await prisma.deal.create({
      data: {
        itemId: parseInt(itemId),
        buyerId: parseInt(buyerId),
        agreedPrice: parseFloat(offeredPrice),
        status: "PENDING"
      }
    });
    
    res.status(201).json({ message: "Offer sent to supplier", deal });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to make offer" });
  }
});

// 8. Supplier agrees and creates the 10% Guarantee
app.post('/api/deals/agree', async (req, res) => {
  try {
    const { dealId } = req.body;
    const deal = await prisma.deal.findUnique({ where: { id: parseInt(dealId) } });
    if (!deal) return res.status(404).json({ error: "Deal not found" });

    // Calculate 10% Guarantee
    const guaranteeAmount = deal.agreedPrice * 0.10; 

    const result = await prisma.$transaction([
      prisma.deal.update({
        where: { id: parseInt(dealId) },
        data: { status: "AGREED" }
      }),
      prisma.transaction.create({
        data: {
          dealId: parseInt(dealId),
          guaranteeAmount: guaranteeAmount,
          status: "HELD" 
        }
      })
    ]);

    res.json({ 
      message: "Agreement reached! 10% guarantee created.", 
      deal: result[0], 
      guarantee: result[1] 
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to agree to deal" });
  }
});

// 9. Complete Transaction (Release Guarantee)
app.post('/api/deals/complete', async (req, res) => {
  try {
    const { dealId } = req.body;

    const result = await prisma.$transaction([
      prisma.deal.update({
        where: { id: parseInt(dealId) },
        data: { status: "COMPLETED" }
      }),
      prisma.transaction.update({
        where: { dealId: parseInt(dealId) },
        data: { status: "RELEASED" }
      })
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
