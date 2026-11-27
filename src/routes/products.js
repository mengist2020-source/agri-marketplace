import express from 'express';
import { PrismaClient } from '@prisma/client';
import { productSchema } from '../validators/productValidator.js'; // This imports the file you just made!

const router = express.Router();
const prisma = new PrismaClient();

router.get('/', async (req, res) => {
  try {
    const products = await prisma.product.findMany();
    res.json(products);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch products" });
  }
});

router.post('/', async (req, res) => {
  try {
    const validatedData = productSchema.parse(req.body);
    const newProduct = await prisma.product.create({
      data: validatedData
    });
    res.status(201).json(newProduct);
  } catch (error) {
    if (error.name === 'ZodError') {
      return res.status(400).json({ errors: error.errors });
    }
    res.status(500).json({ error: "Failed to create product" });
  }
});

export default router;
