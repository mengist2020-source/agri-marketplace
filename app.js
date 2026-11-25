const express = require('express');
const { Sequelize, DataTypes } = require('sequelize');
const app = express();

// ==========================================
// 1. DATABASE CONNECTION
// ==========================================
if (!process.env.DATABASE_URL) {
  console.error("❌ ERROR: DATABASE_URL environment variable is missing!");
}

const sequelize = new Sequelize(process.env.DATABASE_URL, {
  dialect: 'postgres',
  logging: false, // Set to console.log if you want to see SQL queries
  dialectOptions: {
    ssl: {
      require: true,
      rejectUnauthorized: false
    }
  }
});

// ==========================================
// 2. DEFINE MODELS (DATABASE TABLES)
// ==========================================
const Branch = sequelize.define('Branch', { 
  name: DataTypes.STRING, 
  is_main: DataTypes.BOOLEAN 
});

const User = sequelize.define('User', { 
  name: DataTypes.STRING, 
  role: DataTypes.STRING, 
  branch_id: DataTypes.INTEGER 
});

const Listing = sequelize.define('Listing', { 
  code: DataTypes.STRING, 
  commodity: DataTypes.STRING, 
  price: DataTypes.FLOAT, 
  seller_id: DataTypes.INTEGER, 
  status: DataTypes.STRING 
});

const Negotiation = sequelize.define('Negotiation', { 
  code: DataTypes.STRING, 
  listing_code: DataTypes.STRING, 
  price: DataTypes.FLOAT, 
  buyer_id: DataTypes.INTEGER, 
  status: DataTypes.STRING 
});

const Agreement = sequelize.define('Agreement', { 
  code: DataTypes.STRING, 
  total: DataTypes.FLOAT, 
  buyer_comm: DataTypes.FLOAT, 
  seller_comm: DataTypes.FLOAT, 
  ecx_payin: DataTypes.FLOAT 
});

// Helper function to generate random codes (e.g., LST-1234)
function makeCode(prefix) {
  return prefix + '-' + Math.floor(1000 + Math.random() * 9000);
}

// ==========================================
// 3. API ROUTES
// ==========================================

// Health Check Route
app.get('/', (req, res) => {
  res.send('<h2>🌾 Agri-Marketplace API is LIVE!</h2><p>Go to <b>/setup</b> to start the demo.</p>');
});

// Route 1: Setup Database
app.get('/setup', async (req, res) => {
  try {
    await sequelize.sync({ force: true }); // Wipes old data and creates fresh tables
    
    await Branch.bulkCreate([
      { name: 'Adama Head Office', is_main: true },
      { name: 'Addis Ababa Branch', is_main: false },
      { name: 'Hawassa Branch', is_main: false },
      { name: 'Bahir Dar Branch', is_main: false },
      { name: 'Gondar Branch', is_main: false }
    ]);
    
    await User.create({ name: 'Abebe', role: 'seller', branch_id: 1 });
    await User.create({ name: 'Sara', role: 'buyer', branch_id: 1 });
    
    res.send('<h3>✅ Database Reset Successfully!</h3><p>5 Branches, 1 Seller (Abebe), 1 Buyer (Sara) created.</p><p>Next step: Go to <b>/post</b></p>');
  } catch (error) {
    res.status(500).send(`<h3>❌ Database Error</h3><p>${error.message}</p>`);
  }
});

// Route 2: Seller Posts Commodity
app.get('/post', async (req, res) => {
  try {
    const listing = await Listing.create({
      code: makeCode('LST'),
      commodity: 'White Teff (Grade 1)',
      price: 8000,
      seller_id: 1,
      status: 'active'
    });
    res.send(`<h3>🌾 Seller Posted!</h3><p>Item: ${listing.commodity}</p><p>Price: ${listing.price} ETB</p><p>Code: <b>${listing.code}</b></p><p>Next step: Go to <b>/browse</b></p>`);
  } catch (error) {
    res.status(500).send(`<h3>❌ Error Posting</h3><p>${error.message}</p>`);
  }
});

// Route 3: Buyer Browses
app.get('/browse', async (req, res) => {
  try {
    const listings = await Listing.findAll({ where: { status: 'active' } });
    
    if (listings.length === 0) {
      return res.send('<h3>📋 No active listings found.</h3><p>Go to <b>/post</b> first.</p>');
    }

    let html = '<h3>📋 Active Listings</h3>';
    listings.forEach(l => {
      html += `<p>Code: <b>${l.code}</b> | ${l.commodity} | ${l.price} ETB</p>`;
    });
    html += '<p>Next step: Go to <b>/offer</b> to make an offer.</p>';
    res.send(html);
  } catch (error) {
    res.status(500).send(`<h3>❌ Error Browsing</h3><p>${error.message}</p>`);
  }
});

// Route 4: Buyer Makes Offer
app.get('/offer', async (req, res) => {
  try {
    const listing = await Listing.findOne({ where: { status: 'active' } });
    if (!listing) return res.send('<h3>❌ No active listings to offer on.</h3><p>Run <b>/setup</b> then <b>/post</b> first.</p>');
    
    const neg = await Negotiation.create({
      code: makeCode('NEG'),
      listing_code: listing.code,
      price: 7500, // Buyer offers a lower price
      buyer_id: 2,
      status: 'open'
    });
    
    await listing.update({ status: 'negotiating' });
    
    res.send(`<h3>🛒 Buyer (Sara) Offered 7500 ETB for ${listing.code}</h3><p>Next step: Go to <b>/deal</b> to accept.</p>`);
  } catch (error) {
    res.status(500).send(`<h3>❌ Error Offering</h3><p>${error.message}</p>`);
  }
});

// Route 5: Seller Says DEAL (ECX Math)
app.get('/deal', async (req, res) => {
  try {
    const neg = await Negotiation.findOne({ where: { status: 'open' } });
    if (!neg) return res.send('<h3>❌ No open negotiations.</h3><p>Run <b>/setup</b> -> <b>/post</b> -> <b>/offer</b> first.</p>');
    
    await neg.update({ status: 'deal_agreed' });
    
    // --- ECX CALCULATIONS ---
    const qty = 100; // Assume 100 Quintals
    const total = neg.price * qty; 
    const buyerComm = total * 0.005;   // 0.5%
    const sellerComm = total * 0.005;  // 0.5%
    const ecxFee = total * 0.0002;     // 0.02%
    const payin = total + ecxFee;

    const agr = await Agreement.create({
      code: makeCode('AGR'),
      total: total,
      buyer_comm: buyerComm,
      seller_comm: sellerComm,
      ecx_payin: payin
    });

    res.send(`
      <h2 style="color: green;">✅ DEAL AGREED!</h2>
      <h3>ECX Agreement: ${agr.code}</h3>
      <ul>
        <li><b>Quantity:</b> ${qty} Quintals</li>
        <li><b>Price per Quintal:</b> ${neg.price} ETB</li>
        <li><b>Total Value:</b> ${total.toLocaleString()} ETB</li>
        <hr>
        <li>Buyer Commission (0.5%): ${buyerComm.toLocaleString()} ETB</li>
        <li>Seller Commission (0.5%): ${sellerComm.toLocaleString()} ETB</li>
        <li>ECX Fee (0.02%): ${ecxFee.toLocaleString()} ETB</li>
        <hr>
        <li style="color: darkblue; font-size: 1.2em;"><b>🏦 ECX Pay-in Required: ${payin.toLocaleString()} ETB</b></li>
      </ul>
      <p>Demo Complete! Go to <b>/setup</b> to run it again.</p>
    `);
  } catch (error) {
    res.status(500).send(`<h3>❌ Error Finalizing Deal</h3><p>${error.message}</p>`);
  }
});

// ==========================================
// 4. START SERVER
// ==========================================
const PORT = process.env.PORT || 3000;

// Test connection, then start listening
sequelize.authenticate()
  .then(() => {
    console.log('✅ Database connected successfully.');
    app.listen(PORT, () => {
      console.log(`🚀 API running on port ${PORT}`);
    });
  })
  .catch(err => {
    console.error('❌ Unable to connect to the database:', err);
    // We still start the server so you can see the errors in the browser!
    app.listen(PORT, () => {
      console.log(`⚠️ Server started on port ${PORT} WITHOUT database connection.`);
    });
  });
