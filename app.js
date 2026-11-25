const express = require('express');
const { Sequelize, DataTypes } = require('sequelize');
const TelegramBot = require('node-telegram-bot-api');

const app = express();
const PORT = process.env.PORT || 3000;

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
const Listing = sequelize.define('Listing', { 
  code: DataTypes.STRING, 
  commodity: DataTypes.STRING, 
  price: DataTypes.FLOAT, 
  seller_chat_id: DataTypes.STRING, 
  status: DataTypes.STRING,
  is_exportable: DataTypes.BOOLEAN,
  is_ecx_mandatory: DataTypes.BOOLEAN
});

const Negotiation = sequelize.define('Negotiation', { 
  code: DataTypes.STRING, 
  listing_code: DataTypes.STRING, 
  price: DataTypes.FLOAT, 
  buyer_chat_id: DataTypes.STRING, 
  status: DataTypes.STRING 
});

const Agreement = sequelize.define('Agreement', { 
  code: DataTypes.STRING, 
  total: DataTypes.FLOAT, 
  deal_type: DataTypes.STRING
});

const makeCode = (prefix) => prefix + '-' + Math.floor(1000 + Math.random() * 9000);

// ==========================================
// 3. START EXPRESS (Keeps Render Awake)
// ==========================================
app.get('/', (req, res) => res.send('🤖 Agri Telegram Bot is running!'));
app.listen(PORT, () => console.log(`Web server running on port ${PORT}`));

// ==========================================
// 4. TELEGRAM BOT LOGIC
// ==========================================
if (!process.env.TELEGRAM_TOKEN) {
  console.log("⚠️ ERROR: TELEGRAM_TOKEN is missing in Render Environment Variables!");
} else {
  const bot = new TelegramBot(process.env.TELEGRAM_TOKEN, { polling: true });

  bot.onText(/\/start/, (msg) => {
    bot.sendMessage(msg.chat.id, `🌾 *Welcome to AgriMarket Adama* 🌾\n\n` +
      `📌 *Commands:*\n` +
      `☕ /post - Sell Exportable/ECX Commodity\n` +
      `🧅 /postlocal - Sell Local Commodity\n` +
      `🛒 /browse - View Active Listings\n` +
      `⚖️ /offer [CODE] [PRICE] - Make an Offer`,
      { parse_mode: 'Markdown' });
  });

  // Post ECX Commodity (Coffee)
  bot.onText(/\/post/, async (msg) => {
    try {
      const l = await Listing.create({
        code: makeCode('LST'), commodity: 'Yirgacheffe Coffee', price: 12000, 
        seller_chat_id: String(msg.chat.id), status: 'active', is_exportable: true, is_ecx_mandatory: true
      });
      bot.sendMessage(msg.chat.id, `☕ *Posted!* \nCode: *${l.code}*\n⚠️ *ECX Mandatory / Exportable*`, { parse_mode: 'Markdown' });
    } catch (e) { bot.sendMessage(msg.chat.id, "❌ Database error."); }
  });

  // Post Local Commodity (Onions)
  bot.onText(/\/postlocal/, async (msg) => {
    try {
      const l = await Listing.create({
        code: makeCode('LST'), commodity: 'Red Onions', price: 4000, 
        seller_chat_id: String(msg.chat.id), status: 'active', is_exportable: false, is_ecx_mandatory: false
      });
      bot.sendMessage(msg.chat.id, `🧅 *Posted!* \nCode: *${l.code}*\n✅ *Local Trade (Non-ECX)*`, { parse_mode: 'Markdown' });
    } catch (e) { bot.sendMessage(msg.chat.id, "❌ Database error."); }
  });

  // Browse
  bot.onText(/\/browse/, async (msg) => {
    try {
      const items = await Listing.findAll({ where: { status: 'active' } });
      if (items.length === 0) return bot.sendMessage(msg.chat.id, "No active listings right now.");
      
      let text = "📋 *Available Commodities:*\n\n";
      items.forEach(i => {
        const tag = i.is_ecx_mandatory ? '⚠️ ECX' : '✅ Local';
        text += `🔹 *${i.code}* - ${i.commodity}\n💰 ${i.price} ETB (${tag})\n\n`;
      });
      text += `To offer, type:\n\`/offer [CODE] [YOUR_PRICE]\``;
      bot.sendMessage(msg.chat.id, text, { parse_mode: 'Markdown' });
    } catch (e) { bot.sendMessage(msg.chat.id, "❌ Database error."); }
  });

  // Offer
  bot.onText(/\/offer (\S+) (\S+)/, async (msg, match) => {
    const code = match[1];
    const price = parseFloat(match[2]);
    if (isNaN(price)) return bot.sendMessage(msg.chat.id, "❌ Invalid price format.");

    try {
      const item = await Listing.findOne({ where: { code, status: 'active' } });
      if (!item) return bot.sendMessage(msg.chat.id, "❌ Code not found or already sold.");
      if (item.seller_chat_id === String(msg.chat.id)) return bot.sendMessage(msg.chat.id, "❌ You cannot buy your own item.");

      const neg = await Negotiation.create({
        code: makeCode('NEG'), listing_code: code, price, buyer_chat_id: String(msg.chat.id), status: 'open'
      });
      await item.update({ status: 'negotiating' });

      bot.sendMessage(msg.chat.id, `⏳ Offer of ${price} ETB sent for ${code}.`);

      bot.sendMessage(item.seller_chat_id, 
        `🔔 *NEW OFFER*\nItem: ${item.commodity} (${code})\nBuyer Offers: *${price} ETB*`,
        { parse_mode: 'Markdown', reply_markup: { inline_keyboard: [[
          { text: '✅ DEAL', callback_data: `deal_${neg.id}` },
          { text: '❌ NO DEAL', callback_data: `nodeal_${neg.id}` }
        ]] } });
    } catch (e) { bot.sendMessage(msg.chat.id, "❌ Database error."); }
  });

  // Callback Query (Deal or No Deal)
  bot.on('callback_query', async (query) => {
    const action = query.data.split('_')[0];
    const negId = query.data.split('_')[1];
    
    try {
      const neg = await Negotiation.findByPk(negId);
      if (!neg || neg.status !== 'open') return bot.answerCallbackQuery(query.id, { text: "Already handled." });
      
      const item = await Listing.findOne({ where: { code: neg.listing_code } });
      const qty = 100;
      const total = neg.price * qty;

      if (action === 'deal') {
        await neg.update({ status: 'deal_agreed' });
        
        // 🔀 SMART ROUTING LOGIC
        if (item.is_ecx_mandatory || item.is_exportable) {
          const buyerComm = total * 0.005;
          const sellerComm = total * 0.005;
          const ecxFee = total * 0.0002;
          const payin = total + ecxFee;
          
          await Agreement.create({ code: makeCode('AGR'), total, deal_type: 'ECX' });

          const txt = `🤝 *DEAL SIGNED - ECX CLEARANCE REQUIRED*\n\n` +
            `Item: ${item.commodity}\nPrice: ${neg.price} ETB x 100 Qt\n` +
            `Total: *${total.toLocaleString()} ETB*\n\n` +
            `Buyer Comm: ${buyerComm.toLocaleString()} ETB\nSeller Comm: ${sellerComm.toLocaleString()} ETB\n` +
            `🏦 *Go to ECX: Pay-in Required ${payin.toLocaleString()} ETB*`;
          
          bot.sendMessage(neg.buyer_chat_id, txt, { parse_mode: 'Markdown' });
          bot.sendMessage(query.message.chat.id, txt, { parse_mode: 'Markdown' });
          bot.editMessageText(`✅ *DEAL AGREED (ECX)*`, { chat_id: query.message.chat.id, message_id: query.message.message_id });

        } else {
          await Agreement.create({ code: makeCode('AGR'), total, deal_type: 'LOCAL' });
          
          const txt = `🤝 *DEAL SIGNED - LOCAL TRADE*\n\n` +
            `Item: ${item.commodity}\nPrice: ${neg.price} ETB x 100 Qt\n` +
            `Total: *${total.toLocaleString()} ETB*\n\n` +
            `✅ *No ECX Fees. Proceed with direct payment to seller.*`;
            
          bot.sendMessage(neg.buyer_chat_id, txt, { parse_mode: 'Markdown' });
          bot.sendMessage(query.message.chat.id, txt, { parse_mode: 'Markdown' });
          bot.editMessageText(`✅ *DEAL AGREED (LOCAL)*`, { chat_id: query.message.chat.id, message_id: query.message.message_id });
        }

      } else {
        await neg.update({ status: 'rejected' });
        await item.update({ status: 'active' }); // Put item back on market
        bot.sendMessage(neg.buyer_chat_id, `❌ Seller rejected your offer of ${neg.price} ETB.`);
        bot.editMessageText(`❌ *NO DEAL*`, { chat_id: query.message.chat.id, message_id: query.message.message_id });
      }
      bot.answerCallbackQuery(query.id);
    } catch (e) { console.error(e); }
  });

  bot.on('polling_error', (error) => console.log('Polling error:', error.message));
}

// ==========================================
// 5. START DATABASE
// ==========================================
sequelize.sync()
  .then(() => console.log('✅ Database connected.'))
  .catch((err) => console.log('❌ DB Error:', err.message));
