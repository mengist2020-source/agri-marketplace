import express from 'express';
import cors from 'cors';
import productRoutes from './routes/productRoutes.js';

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Basic Routes
app.get('/', (req, res) => {
  res.send('Agri-Marketplace API is running!');
});

app.get('/health', (req, res) => {
  res.send('OK');
});

// --- NEW ROUTES (To match your WhatsApp links) ---

app.get('/setup', (req, res) => {
  res.send('<h1>Setup Page</h1><p>Welcome to the setup page.</p>');
});

app.get('/post', (req, res) => {
  res.send('<h1>Post Page</h1><p>Here you can post a new product.</p>');
});

app.get('/browse', (req, res) => {
  res.send('<h1>Browse Page</h1><p>Browse available products here.</p>');
});

app.get('/offer', (req, res) => {
  res.send('<h1>Offer Page</h1><p>Make an offer here.</p>');
});

app.get('/deal', (req, res) => {
  res.send('<h1>Deal Page</h1><p>View your deals here.</p>');
});

// API Routes
app.use('/api/products', productRoutes);

// Start Server (CRITICAL for Render)
const PORT = process.env.PORT || 4000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
});
