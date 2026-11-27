import express from 'express';
import cors from 'cors';
import productRoutes from './routes/products.js'; // <-- Imports your new route

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Basic Routes
app.get('/', (req, res) => res.send('Adama AgriBridge API is running'));
app.get('/health', (req, res) => res.json({ status: 'OK' }));

// API Routes
app.use('/api/products', productRoutes); // <-- Connects the route to /api/products

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
