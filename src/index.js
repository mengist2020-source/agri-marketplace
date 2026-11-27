import express from 'express';
import cors from 'cors';

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// --- BASE ROUTES ---
app.get('/', (req, res) => {
  res.send('Agri-Marketplace API is running!');
});

app.get('/health', (req, res) => {
  res.send('OK');
});

// --- AUTH ROUTES ---
app.post('/api/auth/register', (req, res) => {
  res.json({ message: "Registration endpoint working" });
});

app.post('/api/auth/login', (req, res) => {
  res.json({ message: "Login endpoint working" });
});

// --- ITEM ROUTES (Supplier) ---
app.get('/api/items', (req, res) => {
  res.json({ message: "Browse all supplier items" });
});

app.post('/api/items', (req, res) => {
  res.json({ message: "Post a new item (Supplier)" });
});

// --- BUYER ROUTES ---
app.get('/api/buyer-requests', (req, res) => {
  res.json({ message: "Browse all buyer requests" });
});

app.post('/api/buyer-requests', (req, res) => {
  res.json({ message: "Create a buyer request" });
});

// --- DEAL & TRANSACTION ROUTES ---
app.post('/api/deals/offer', (req, res) => {
  res.json({ message: "Buyer makes an offer" });
});

app.post('/api/deals/agree', (req, res) => {
  res.json({ message: "Supplier accepts offer and creates 10% guarantee" });
});

app.post('/api/deals/complete', (req, res) => {
  res.json({ message: "Transaction complete" });
});

// --- START SERVER ---
const PORT = process.env.PORT || 4000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
});
