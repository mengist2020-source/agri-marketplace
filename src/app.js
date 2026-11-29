// src/app.js
const express = require('express');
const path = require('path');
const cors = require('cors');

// Import your routes (adjust paths if necessary)
const authRoutes = require('./routes/authRoutes');
const adminRoutes = require('./routes/adminRoutes');
const itemRoutes = require('./routes/itemRoutes');

// Import your error handler middleware
const { errorHandler } = require('./middleware/errorHandler');

const app = express();

// --- MIDDLEWARE ---
app.use(cors()); // Allows your frontend to talk to your backend
app.use(express.json()); // Parses incoming JSON payloads
app.use(express.urlencoded({ extended: true })); // Parses URL-encoded data

// --- STATIC FILES ---
// This serves your HTML and image files from the "public" folder
app.use(express.static(path.join(__dirname, '../public')));

// --- ROUTES ---
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/items', itemRoutes);

// Basic route for testing
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

// --- ERROR HANDLING ---
// This must be the LAST piece of middleware
app.use(errorHandler);

module.exports = app;
