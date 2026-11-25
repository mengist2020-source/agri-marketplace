const express = require('express');
const { Sequelize, DataTypes } = require('sequelize');
const app = express();

// ==========================================
// 1. DATABASE CONNECTION
// ==========================================
const sequelize = new Sequelize(process.env.DATABASE_URL, {
  dialect: 'postgres',
  logging: false,
  dialectOptions: { ssl: { require: true, rejectUnauthorized: false } }
});

// ==========================================
// 2. DEFINE MODELS
// ==========================================
const Branch = sequelize.define('Branch', { name: DataTypes.STRING, is_main: DataTypes.BOOLEAN });
const User = sequelize.define('User', { name: DataTypes.STRING, role: DataTypes.STRING, branch_id: DataTypes.INTEGER });

const Listing = sequelize.define('Listing', { 
  code: DataTypes.STRING, 
  commodity: DataTypes.STRING, 
  price: DataTypes.FLOAT, 
  seller_id: DataTypes.INTEGER, 
  status: DataTypes.STRING,
  is_exportable: DataTypes.BOOLEAN,
  is_ecx_mandatory: DataTypes.BOOLEAN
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
  ecx_payin: DataTypes.FLOAT,
  deal_type: DataTypes.STRING // 'ECX' or 'LOCAL'
});

function makeCode(prefix) { return prefix + '-' + Math.floor(1000 + Math.random() * 9000); }

// ==========================================
// 3. API ROUTES
// ==========================================

app.get('/', (req, res) => res.send('<h2>🌾 Agri-Marketplace API is LIVE!</h2><p>Go to <b>/setup</b> to start.</p>'));

// Route 1: Setup
app.get('/setup', async (req, res) => {
  try {
    await sequelize.sync({ force: true });
    await Branch.bulkCreate([
      { name: 'Adama Head Office', is_main: true },
      { name: 'Addis Ababa Branch', is_main: false },
      { name: 'Hawassa Branch', is_main: false },
      { name: 'Bahir Dar Branch', is_main: false },
      { name: 'Gondar Branch', is_main: false }
    ]);
    await User.create({ name: 'Abebe', role: 'seller', branch_id: 1 });
    await User.create({ name: 'Sara', role: 'buyer', branch_id: 1 });
    res.send('<h3>✅ Database Reset!</h3><p>Next step: Go to <b>/post</b> (for Coffee/ECX) or <b>/post-local</b> (for Onions/Local).</p>');
  } catch (error) {
    res.status(500).send(`<h3>❌ Database Error</h3><p>${error.message}</p>`);
  }
});

// Route 2A: Post ECX Commodity (Exportable)
app.get('/post', async (req, res) => {
  try {
    const listing = await Listing.create({
      code: makeCode('LST'),
      commodity: 'Yirgacheffe Coffee (Export Grade)',
      price: 12000,
      seller_id: 1,
      status: 'active',
      is_exportable: true,
      is_ecx_mandatory: true
    });
    res.send(`<h3>☕ Seller Posted Coffee!</h3><p>Code: <b>${listing.code}</b></p><p>⚠️ <b>ECX Mandatory & Exportable</b></p><p>Next step: Go to <b>/browse</b></p>`);
  } catch (error) {
    res.status(500).send(`<h3>❌ Error</h3><p>${error.message}</p>`);
  }
});

// Route 2B: Post Local Commodity (Non-ECX)
app.get('/post-local', async (req, res) => {
  try {
    const listing = await Listing.create({
      code: makeCode('LST'),
      commodity: 'Red Onions (Local)',
      price: 4000,
      seller_id: 1,
      status: 'active',
      is_exportable: false,
      is_ecx_mandatory: false
    });
    res.send(`<h3>🧅 Seller Posted Onions!</h3><p>Code: <b>${listing.code}</b></p><p>✅ <b>Local Trade (Non-ECX)</b></p><p>Next step: Go to <b>/browse</b></p>`);
  } catch (error) {
    res.status(500).send(`<h3>❌ Error</h3><p>${error.message}</p>`);
  }
});

// Route 3: Browse
app.get('/browse', async (req, res) => {
  try {
    const listings = await Listing.findAll({ where: { status: 'active' } });
    if (listings.length === 0) return res.send('<h3>📋 No active listings.</h3><p>Go to /post or /post-local first.</p>');
    
    let html = '<h3>📋 Active Listings</h3>';
    listings.forEach(l => {
      const ecxTag = l.is_ecx_mandatory ? '⚠️ ECX Mandatory' : '✅ Local Trade';
      html += `<p>Code: <b>${l.code}</b> | ${l.commodity} | ${l.price} ETB<br><small>${ecxTag}</small></p>`;
    });
    html += '<p>Next step: Go to <b>/offer</b>.</p>';
    res.send(html);
  } catch (error) {
    res.status(500).send(`<h3>❌ Error</h3><p>${error.message}</p>`);
  }
});

// Route 4: Offer
app.get('/offer', async (req, res) => {
  try {
    const listing = await Listing.findOne({ where: { status: 'active' } });
    if (!listing) return res.send('<h3>❌ No active listings.</h3>');
    
    await Negotiation.create({
      code: makeCode('NEG'),
      listing_code: listing.code,
      price: listing.price - 500, // Buyer offers slightly lower
      buyer_id: 2,
      status: 'open'
    });
    await listing.update({ status: 'negotiating' });
    
    res.send(`<h3>🛒 Buyer (Sara) Offered ${listing.price - 500} ETB for ${listing.code}</h3><p>Next step: Go to <b>/deal</b> to accept and sign.</p>`);
  } catch (error) {
    res.status(500).send(`<h3>❌ Error</h3><p>${error.message}</p>`);
  }
});

// Route 5: Deal Signed (Smart Routing based on ECX rules)
app.get('/deal', async (req, res) => {
  try {
    const neg = await Negotiation.findOne({ where: { status: 'open' } });
    if (!neg) return res.send('<h3>❌ No open negotiations.</h3><p>Run /setup -> /post (or /post-local) -> /offer first.</p>');
    
    const listing = await Listing.findOne({ where: { code: neg.listing_code } });
    await neg.update({ status: 'deal_agreed' });

    const qty = 100; // Quintals
    const total = neg.price * qty; 

    // 🔀 SMART ROUTING LOGIC
    if (listing.is_ecx_mandatory || listing.is_exportable) {
      // Route A: Exportable / ECX Mandatory
      const buyerComm = total * 0.005;
      const sellerComm = total * 0.005;
      const ecxFee = total * 0.0002;
      const payin = total + ecxFee;

      await Agreement.create({
        code: makeCode('AGR'), total, buyer_comm: buyerComm, seller_comm: sellerComm, ecx_payin: payin, deal_type: 'ECX'
      });

      res.send(`
        <h2 style="color: blue;">🤝 DEAL SIGNED - ECX CLEARANCE REQUIRED</h2>
        <p>This commodity is <b>Exportable / ECX Mandatory</b>.</p>
        <h3>ECX Agreement Generated</h3>
        <ul>
          <li>Commodity: ${listing.commodity}</li>
          <li>Total Value: ${total.toLocaleString()} ETB</li>
          <li>Buyer Commission (0.5%): ${buyerComm.toLocaleString()} ETB</li>
          <li>Seller Commission (0.5%): ${sellerComm.toLocaleString()} ETB</li>
          <li style="color: darkblue;"><b>🏦 Go to ECX: Pay-in Required ${payin.toLocaleString()} ETB</b></li>
        </ul>
        <p>Demo Complete! Go to <b>/setup</b> to run again.</p>
      `);
    } else {
      // Route B: Local Trade (No ECX)
      await Agreement.create({
        code: makeCode('AGR'), total, buyer_comm: 0, seller_comm: 0, ecx_payin: 0, deal_type: 'LOCAL'
      });

      res.send(`
        <h2 style="color: green;">🤝 DEAL SIGNED - LOCAL TRADE</h2>
        <p>This commodity is <b>Not Exportable / Local Trade</b>.</p>
        <h3>Direct Agreement Generated</h3>
        <ul>
          <li>Commodity: ${listing.commodity}</li>
          <li>Total Value: ${total.toLocaleString()} ETB</li>
          <li style="color: green;"><b>✅ No ECX Fees. Proceed with direct payment to seller.</b></li>
        </ul>
        <p>Demo Complete! Go to <b>/setup</b> to run again.</p>
      `);
    }
  } catch (error) {
    res.status(500).send(`<h3>❌ Error Finalizing Deal</h3><p>${error.message}</p>`);
  }
});

// ==========================================
// 4. START SERVER
// ==========================================
const PORT = process.env.PORT || 3000;
sequelize.authenticate()
  .then(() => {
    console.log('✅ Database connected.');
    app.listen(PORT, () => console.log(`🚀 API running on port ${PORT}`));
  })
  .catch(err => {
    console.error('❌ DB connection error:', err);
    app.listen(PORT, () => console.log(`⚠️ Server started WITHOUT database.`));
  });
