// src/index.js
const express = require('express');
const app = express();
const path = require('path');

// 1. KEEP YOUR EXISTING IMPORTS HERE (You probably already have these)
const authController = require('./controllers/authController');
const adminController = require('./controllers/adminController');
const postController = require('./controllers/postController');

// 2. ADD THIS NEW IMPORT FOR THE DEAL/ESCROW FLOW
const dealController = require('./controllers/dealController');

app.use(express.json());
app.use(express.static(path.join(__dirname, '../public'))); 

// --- YOUR EXISTING ROUTES (KEEP THESE AS THEY ARE) ---
// Example: 
// app.post('/api/login', authController.login);
// app.post('/api/register', authController.register);
// app.get('/api/posts', postController.getPosts);
// app.get('/api/admin/users', adminController.getUsers);


// --- 3. ADD THESE NEW ROUTES FOR THE ESCROW & DEAL FLOW ---
app.get('/api/deals/:id', dealController.getDeal);
app.post('/api/deals/:id/submit-escrow', dealController.submitEscrow);
app.post('/api/admin/deals/:id/verify-escrow', dealController.verifyEscrowAndFixTime);
app.post('/api/admin/deals/:id/complete-signing', dealController.completeSigning);
app.post('/api/deals/:id/final-payment', dealController.submitFinalPayment);


// 4. START SERVER (Keep your existing port setup)
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
