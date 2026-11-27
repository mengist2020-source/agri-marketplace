import express from 'express';
const router = express.Router();

router.get('/', (req, res) => {
  res.json({ message: "Products API is working!" });
});

// This line is required!
export default router; 
