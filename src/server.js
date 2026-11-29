// src/app.js
const express = require('express');
const path = require('path');
const cors = require('cors');

const app = express();

// 1. Middleware
app.use(cors()); // Allows your frontend to talk to the backend
app.use(express.json()); // Parses incoming JSON data (e.g., new bookings)

// 2. Serve your 5 HTML Apps (The Frontend)
// Since app.js is in the 'src' folder, we go up ('..') then into 'public'
app.use(express.static(path.join(__dirname, '../public')));

// 3. API Routes (The Backend Logic)
// This is where your HTML apps will send data to the database

// Example: Revenue API
app.get('/api/revenue', async (req, res) => {
  try {
    // Here is where you would use Prisma to get today's revenue from the DB
    // const revenue = await prisma.revenue.findMany();
    res.status(200).json({ success: true, todayRevenue: 12500 });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Example: Booking API
app.post('/api/bookings', async (req, res) => {
  try {
    const { vehicleId, driverId, cost } = req.body;
    // Here is where you would use Prisma to save a new booking:
    // const newBooking = await prisma.booking.create({ data: { vehicleId, driverId, cost } });
    
    res.status(201).json({ success: true, message: 'Booking created!' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// 4. Catch-all route to serve the Launcher (index.html)
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

module.exports = app;
