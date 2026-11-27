import express from 'express';
const router = express.Router();

router.post('/register', (req, res) => {
  res.json({ message: "Registration endpoint working" });
});

router.post('/login', (req, res) => {
  res.json({ message: "Login endpoint working" });
});

export default router;
