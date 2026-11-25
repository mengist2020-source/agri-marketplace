const express = require('express');
const { Sequelize, DataTypes } = require('sequelize');
const app = express();
app.use(express.json());

// 1. CONNECT TO DATABASE
const sequelize = new Sequelize(process.env.DATABASE_URL, {
  dialect: 'postgres',
  logging: false,
  dialectOptions: { ssl: { require: true, rejectUnauthorized: false } }
});

// 2. DEFINE MODELS
const Branch = sequelize.define('Branch', { name: String, is_main: Boolean });
const User = sequelize.define('User', { name: String, role: String, branch_id: Number });
const Listing = sequelize.define('Listing', { code: String, commodity: String, price: Number, seller_id: Number, status: String });
const Negotiation = sequelize.define('Negotiation', { code: String, listing_code: String, price: Number, buyer_id: Number, status: String });
const Agreement = sequelize.define('Agreement', { code: String, total: Number, buyer_comm: Number, seller_comm: Number, ecx_payin: Number });

// 3. HELPER FUNCTIONS
function makeCode(prefix) {
  return prefix + '-' + Math.floor(1000 + Math.random() * 9000);
}

// 4. ROUTES (Test these in your browser!)

// Setup: Create branches and users
app.get('/setup', async (req, res) => {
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
  res.send('<h3>✅ Database Reset!</h3><p>5 Branches, 1 Seller (Abebe), 1 Buyer (Sara) created.</p><p>Next: Go to /post</p>');
});

// Seller Posts Commodity
app.get('/post', async (req, res) => {
  const listing = await Listing.create({
    code: makeCode('LST'),
    commodity: 'White Teff (Grade 1)',
    price: 8000,
    seller_id: 1,
    status: 'active'
  });
  res.send(`<h3>🌾 Seller Posted!</h3><p>Item: ${listing.commodity}</p><p>Code: <b>${listing.code}</b></p><p>Next: Go to /browse</p>`);
});

// Buyer Browses
app.get('/browse', async (req, res) => {
  const listings = await Listing.findAll({ where: { status: 'active' } });
  let html = '<h3>📋 Active Listings</h3>';
  listings.forEach(l => {
    html += `<p>Code: <b>${l.code}</b> | ${l.commodity} | ${l.price} ETB</p>`;
  });
  html += '<p>Next: Go to /offer</p>';
  res.send(html);
});

// Buyer Makes Offer
app.get('/offer', async (req, res) => {
  const listing = await Listing.findOne({ where: { status: 'active' } });
  if (!listing) return res.send('No active listings.');
  
  const neg = await Negotiation.create({
    code: makeCode('NEG'),
    listing_code: listing.code,
    price: 7500, // Buyer offers 7500
    buyer_id: 2,
    status: 'open'
  });
  await listing.update({ status: 'negotiating' });
  res.send(`<h3>🛒 Buyer Offered 7500 ETB for ${listing.code}</h3><p>Next: Go to /deal</p>`);
});

// Seller Says DEAL
app.get('/deal', async (req, res) => {
  const neg = await Negotiation.findOne({ where: { status: 'open' } });
  if (!neg) return res.send('No open negotiations.');
  
  await neg.update({ status: 'deal_agreed' });
  
  // ECX MATH
  const total = neg.price * 100; // Assume 100 quintals
  const buyerComm = total * 0.005;
  const sellerComm = total * 0.005;
  const ecxFee = total * 0.0002;
  const payin = total + ecxFee;

  const agr = await Agreement.create({
    code: makeCode('AGR'),
    total: total,
    buyer_comm: buyerComm,
    seller_comm: sellerComm,
    ecx_payin: payin
  });

  res.send(`
    <h2>✅ DEAL AGREED!</h2>
    <h3>ECX Agreement: ${agr.code}</h3>
    <ul>
      <li>Total Value: ${total} ETB</li>
      <li>Buyer Commission (0.5%): ${buyerComm} ETB</li>
      <li>Seller Commission (0.5%): ${sellerComm} ETB</li>
      <li><b>ECX Pay-in Required: ${payin} ETB</b></li>
    </ul>
    <p>Go to /setup to start again.</p>
  `);
});

// START SERVER
const PORT = process.env.PORT || 3000;
sequelize.sync().then(() => {
  console.log('Database connected.');
  app.listen(PORT, () => console.log(`API running on port ${PORT}`));
});
