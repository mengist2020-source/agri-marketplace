const express = require('express');
const { Sequelize, DataTypes } = require('sequelize');
const app = express();
app.use(express.json());

// 1. CONNECT TO RENDER DATABASE
// (Render will automatically inject the DATABASE_URL environment variable)
const sequelize = new Sequelize(process.env.DATABASE_URL, {
  dialect: 'postgres',
  logging: false,
  dialectOptions: { ssl: { require: true, rejectUnauthorized: false } }
});

// 2. DATABASE TABLES
const User = sequelize.define('User', { name: String, role: String });
const Listing = sequelize.define('Listing', { code: String, commodity: String, price: Number, seller_id: Number });
const Negotiation = sequelize.define('Negotiation', { code: String, listing_code: String, price: Number, status: String });
const Agreement = sequelize.define('Agreement', { code: String, listing_code: String, total: Number, buyer_comm: Number, seller_comm: Number, ecx_payin: Number });

// 3. ECX MATH CALCULATOR
function calculateECX(price, qty) {
  const total = price * qty;
  const buyerComm = total * 0.005; // 0.5%
  const sellerComm = total * 0.005; // 0.5%
  const ecxFee = total * 0.0002; // 0.02%
  return {
    total,
    buyerComm: buyerComm.toFixed(2),
    sellerComm: sellerComm.toFixed(2),
    ecxPayin: (total + ecxFee).toFixed(2)
  };
}

// 4. API ENDPOINTS (Testing via Browser)

app.get('/', (req, res) => res.send('Agri Marketplace Backend is Running!'));

// Create a Seller & Buyer
app.get('/setup', async (req, res) => {
  await sequelize.sync({ force: true });
  await User.create({ name: 'Abebe (Seller)', role: 'seller' }); // id: 1
  await User.create({ name: 'Sara (Buyer)', role: 'buyer' });   // id: 2
  res.send('<h2>✅ Database Reset! Created 1 Seller (Abebe) and 1 Buyer (Sara).</h2>');
});

// Seller Posts a Commodity
app.get('/post', async (req, res) => {
  const listing = await Listing.create({
    code: 'LST-' + Math.floor(1000 + Math.random() * 9000),
    commodity: 'White Teff (Grade 1)',
    price: 8000,
    seller_id: 1
  });
  res.send(`<h2>🌾 Seller Posted: ${listing.commodity} at 8000 ETB</h2><p>Listing Code: <b>${listing.code}</b></p>`);
});

// Buyer Makes an Offer (Deal or No Deal starts)
app.get('/offer', async (req, res) => {
  const listing = await Listing.findOne({ where: { seller_id: 1 } });
  const neg = await Negotiation.create({
    code: 'NEG-' + Math.floor(1000 + Math.random() * 9000),
    listing_code: listing.code,
    price: 7500, // Buyer offers 7500
    status: 'open'
  });
  res.send(`<h2>🛒 Buyer Offered: 7500 ETB for ${listing.code}</h2><p>Negotiation Code: <b>${neg.code}</b></p>`);
});

// Seller Says "DEAL" (Generates ECX Agreement)
app.get('/deal', async (req, res) => {
  const neg = await Negotiation.findOne({ where: { status: 'open' } });
  await neg.update({ status: 'deal_agreed' });
  
  const math = calculateECX(neg.price, 100); // Assume 100 quintals
  const agr = await Agreement.create({
    code: 'AGR-' + Math.floor(1000 + Math.random() * 9000),
    listing_code: neg.listing_code,
    total: math.total,
    buyer_comm: math.buyerComm,
    seller_comm: math.sellerComm,
    ecx_payin: math.ecxPayin
  });

  res.send(`
    <h2>✅ DEAL AGREED!</h2>
    <h3>ECX Agreement Generated: ${agr.code}</h3>
    <ul>
      <li><b>Commodity:</b> White Teff (100 Quintals)</li>
      <li><b>Agreed Price:</b> 7,500 ETB/q</li>
      <li><b>Total Value:</b> ${agr.total} ETB</li>
      <hr>
      <li><b>Buyer Commission (0.5%):</b> ${agr.buyer_comm} ETB</li>
      <li><b>Seller Commission (0.5%):</b> ${agr.seller_comm} ETB</li>
      <li><b>ECX Pay-in Required:</b> ${agr.ecx_payin} ETB</li>
    </ul>
    <p><i>Go to /setup to start again.</i></p>
  `);
});

// START SERVER FOR RENDER
const PORT = process.env.PORT || 3000;
sequelize.sync().then(() => {
  app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
});
