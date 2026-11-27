import express from 'express';
import cors from 'cors';
import productRoutes from './routes/productRoutes.js'; // Make sure this path is exactly correct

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

// API Routes
app.use('/api/products', productRoutes);

// Start Server 
// The '0.0.0.0' is CRITICAL for Render to detect the open port
const PORT = process.env.PORT || 4000;

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
});
