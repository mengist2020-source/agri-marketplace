import express from 'express';
import cors from 'cors';

// Import Routes (We will create these files next)
import authRoutes from './routes/authRoutes.js';
import itemRoutes from './routes/itemRoutes.js';
import buyerRoutes from './routes/buyerRoutes.js';
import dealRoutes from './routes/dealRoutes.js';

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Base Route
app.get('/', (req, res) => {
  res.send('Agri-Marketplace API is running!');
});

app.get('/health', (req, res) => {
  res.send('OK');
});

// Connect Routes
app.use('/api/auth', authRoutes);
app.use('/api/items', itemRoutes);
app.use('/api/buyer-requests', buyerRoutes);
app.use('/api/deals', dealRoutes);

// Start Server (CRITICAL for Render to detect the port)
const PORT = process.env.PORT || 4000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
});
