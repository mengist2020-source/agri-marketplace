const express = require('express');
const { Sequelize, DataTypes } = require('sequelize');
const TelegramBot = require('node-telegram-bot-api');

const app = express();
const PORT = process.env.PORT || 3000;

// 1. EXPRESS MIDDLEWARE (Must be outside the if/else block)
app.use(express.json());

// ==========================================
// 2. DATABASE CONNECTION
// ==========================================
const sequelize = new Sequelize(process.env.DATABASE_URL, {
  dialect: 'postgres',
  logging: false,
  dialectOptions: { ssl: { require: true, rejectUnauthorized: false } }
});

// ==========================================
// 3. DEFINE MODELS
// ==========================================
const User = sequelize.define('User', { 
  chat_id: { type: DataTypes.STRING, unique: true }, 
  role: DataTypes.STRING // 'buyer', 'seller', 'admin'
});

const Listing = sequelize.define('Listing', { 
  code: { type: DataTypes.STRING, unique: true }, 
  commodity: DataTypes.STRING, 
  price: DataTypes.FLOAT, 
  quantity: { type: DataTypes.FLOAT, defaultValue: 1 }, 
  seller_chat_id: DataTypes.STRING, 
  status: DataTypes.STRING,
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
  code: { type: DataTypes.STRING, unique: true }, 
  listing_code: DataTypes.STRING,
  total: DataTypes.FLOAT, 
  deal_type: DataTypes.STRING,
  payin: DataTypes.FLOAT
});

const makeCode = (prefix) => prefix + '-' + Math.floor(1000 + Math.random() * 9000);

// ==========================================
// 4. TELEGRAM BOT LOGIC
// ==========================================
if (!process.env.AGRI_TOKEN) {
  console.log("⚠️ ERROR: AGRI_TOKEN environment variable is missing!");
} else {
  const bot = new TelegramBot(process.env.AGRI_TOKEN, { polling: false });

  // FIXED: Changed single quotes to backticks here
  app.post(`/bot${process.env.AGRI_TOKEN}`, (req, res) => {
    bot.processUpdate(req.body);
    res.sendStatus(200);
  });

  async function getUser(chatId) {
    return await User.findOne({ where: { chat_id: String(chatId) } });
  }

  bot.onText(/\/start/, async (msg) => {
    const chatId = String(msg.chat.id);
    const existingUser = await getUser(chatId);

    if (existingUser) {
      return bot.sendMessage(chatId, `Welcome back! You are logged in as: *${existingUser.role.toUpperCase()}*.\n\nType /help to see your commands.`, { parse_mode: 'Markdown' });
    }

    bot.sendMessage(chatId, "👋 Welcome to AgriBridge!\n\nPlease select your role to continue:", {
      reply_markup: {
        inline_keyboard: [
          [{ text: "🛒 I am a Buyer", callback_data: "role_buyer" }],
          [{ text: "🌾 I am a Seller", callback_data: "role_seller" }],
          [{ text: "🛡️ I am an Admin", callback_data: "role_admin" }]
        ]
      }
    });
  });

  bot.on('callback_query', async (query) => {
    const chatId = String(query.message.chat.id);
    
    // A. Handle Role Selection
    if (query.data.startsWith('role_')) {
      const role = query.data.split('_')[1];
      
      // FIXED: Added check to ensure ADMIN_CHAT_ID exists in .env
      if (role === 'admin' && chatId !== String(process.env.ADMIN_CHAT_ID)) {
        return bot.answerCallbackQuery(query.id, { text: "❌ Access Denied. You are not an admin.", show_alert: true });
      }

      const [user, created] = await User.findOrCreate({ 
        where: { chat_id: chatId },
        defaults: { role: role }
      });
      
      if (!created) await user.update({ role: role });
      
      bot.editMessageText(`✅ You are now registered as a *${role.toUpperCase()}*!`, {
        chat_id: chatId, message_id: query.message.message_id, parse_mode: 'Markdown'
      });
      bot.sendMessage(chatId, "Type /help to see what you can do.");
      return bot.answerCallbackQuery(query.id);
    }

    // B. Handle Deal/No Deal
    if (query.data.startsWith('deal_') || query.data.startsWith('nodeal_')) {
      const action = query.data.split('_')[0];
      const negId = query.data.split('_')[1];
      
      const t = await sequelize.transaction();

      try {
        const neg = await Negotiation.findByPk(negId, { transaction: t, lock: true });
        
        if (!neg || neg.status !== 'open') {
          await t.rollback();
          return bot.answerCallbackQuery(query.id, { text: "Already handled." });
        }
        
        const item = await Listing.findOne({ where: { code: neg.listing_code }, transaction: t });
        const quantity = item.quantity || 1; 
        const total = neg.price * quantity; 

        if (action === 'deal') {
          await neg.update({ status: 'deal_agreed' }, { transaction: t });
          
          let txtSeller, txtBuyer, agType, payinAmt;
          
          if (item.is_ecx_mandatory) {
            const ecxFee = total * 0.017; 
            payinAmt = total + ecxFee;
            agType = 'ECX';
            txtSeller = `🤝 *DEAL SIGNED - ECX CLEARANCE*\n\nTotal: *${total.toLocaleString()} ETB*\n🏦 *ECX Pay-in: ${payinAmt.toLocaleString()} ETB*`;
            txtBuyer = `✅ *SELLER ACCEPTED*\n\nYou agreed to buy ${item.commodity} for *${total.toLocaleString()} ETB*.\nAn ECX agreement has been generated.`;
          } else {
            payinAmt = total;
            agType = 'LOCAL';
            txtSeller = `🤝 *DEAL SIGNED - LOCAL*\n\nTotal: *${total.toLocaleString()} ETB*\n✅ *No ECX Fees.*`;
            txtBuyer = `✅ *SELLER ACCEPTED*\n\nYou agreed to buy ${item.commodity} for *${total.toLocaleString()} ETB*.`;
          }

          const agrCode = makeCode('AGR');
          await Agreement.create({ code: agrCode, listing_code: item.code, total, deal_type: agType, payin: payinAmt }, { transaction: t });
          await item.update({ status: 'sold' }, { transaction: t }); // Good practice to mark item as sold
          
          await t.commit();

          bot.sendMessage(chatId, txtSeller, { parse_mode: 'Markdown' }); 
          bot.sendMessage(neg.buyer_chat_id, `${txtBuyer}\nAgreement: *${agrCode}*`, { parse_mode: 'Markdown' }); 
          bot.editMessageText(`✅ *DEAL AGREED*`, { chat_id: chatId, message_id: query.message.message_id });

        } else {
          await neg.update({ status: 'rejected' }, { transaction: t });
          await item.update({ status: 'active' }, { transaction: t });
          await t.commit();

          bot.editMessageText(`❌ *NO DEAL*`, { chat_id: chatId, message_id: query.message.message_id });
          bot.sendMessage(neg.buyer_chat_id, `❌ Seller rejected your offer for ${item.commodity}.`);
        }
        bot.answerCallbackQuery(query.id);
      } catch (e) { 
        await t.rollback();
        console.error("Deal Error:", e); 
      }
    }
  });

  bot.onText(/\/help/, async (msg) => {
    const user = await getUser(msg.chat.id);
    if (!user) return bot.sendMessage(msg.chat.id, "Please type /start to register first.");

    let text = `🛡️ *Your Role:* ${user.role.toUpperCase()}\n\n`;
    if (user.role === 'seller') text += `🌾 /post - Post ECX Commodity\n🧅 /postlocal - Post Local Commodity`;
    if (user.role === 'buyer') text += `🛒 /browse - View Market\n⚖️ /offer [CODE] [PRICE] - Make Offer`;
    if (user.role === 'admin') text += `📊 /admin - View System Stats\n📜 /agreements - View All Deals`;

    bot.sendMessage(msg.chat.id, text, { parse_mode: 'Markdown' });
  });

  // --- SELLER COMMANDS ---
  bot.onText(/\/post/, async (msg) => {
    const user = await getUser(msg.chat.id);
    if (!user || user.role !== 'seller') return bot.sendMessage(msg.chat.id, "❌ Only Sellers can post items. Type /start to change role.");

    const l = await Listing.create({ code: makeCode('LST'), commodity: 'Yirgacheffe Coffee', price: 12000, quantity: 100, seller_chat_id: String(msg.chat.id), status: 'active', is_ecx_mandatory: true });
    bot.sendMessage(msg.chat.id, `☕ *Posted!* \nCode: *${l.code}*\n⚠️ *ECX Mandatory*`, { parse_mode: 'Markdown' });
  });

  bot.onText(/\/postlocal/, async (msg) => {
    const user = await getUser(msg.chat.id);
    if (!user || user.role !== 'seller') return bot.sendMessage(msg.chat.id, "❌ Only Sellers can post items.");

    const l = await Listing.create({ code: makeCode('LST'), commodity: 'Red Onions', price: 4000, quantity: 50, seller_chat_id: String(msg.chat.id), status: 'active', is_ecx_mandatory: false });
    bot.sendMessage(msg.chat.id, `🧅 *Posted!* \nCode: *${l.code}*\n✅ *Local Trade*`, { parse_mode: 'Markdown' });
  });

  // --- BUYER COMMANDS ---
  bot.onText(/\/browse/, async (msg) => {
    const user = await getUser(msg.chat.id);
    if (!user || user.role !== 'buyer') return bot.sendMessage(msg.chat.id, "❌ Only Buyers can browse.");

    const items = await Listing.findAll({ where: { status: 'active' } });
    if (items.length === 0) return bot.sendMessage(msg.chat.id, "No active listings.");
    
    let text = "📋 *Available Commodities:*\n\n";
    items.forEach(i => { text += `🔹 *${i.code}* - ${i.commodity}\n💰 ${i.price} ETB / quintal | Qty: ${i.quantity}\n\n`; });
    bot.sendMessage(msg.chat.id, text, { parse_mode: 'Markdown' });
  });

  bot.onText(/\/offer (\S+) (\S+)/, async (msg, match) => {
    const user = await getUser(msg.chat.id);
    if (!user || user.role !== 'buyer') return bot.sendMessage(msg.chat.id, "❌ Only Buyers can make offers.");

    const code = match[1];
    const price = parseFloat(match[2]);
    
    if (isNaN(price) || price <= 0) return bot.sendMessage(msg.chat.id, "❌ Please enter a valid positive number for price.");

    const item = await Listing.findOne({ where: { code, status: 'active' } });
    
    if (!item) return bot.sendMessage(msg.chat.id, "❌ Code not found or listing is no longer active.");
    if (item.seller_chat_id === String(msg.chat.id)) return bot.sendMessage(msg.chat.id, "❌ You cannot buy your own item.");

    const neg = await Negotiation.create({ code: makeCode('NEG'), listing_code: code, price, buyer_chat_id: String(msg.chat.id), status: 'open' });
    await item.update({ status: 'negotiating' });

    bot.sendMessage(msg.chat.id, `⏳ Offer of ${price} ETB/quintal sent.`);
    
    bot.sendMessage(item.seller_chat_id, `🔔 *NEW OFFER*\nItem: ${item.commodity}\nBuyer Offers: *${price} ETB / quintal*`, {
      parse_mode: 'Markdown', reply_markup: { inline_keyboard: [[{ text: '✅ DEAL', callback_data: `deal_${neg.id}` }, { text: '❌ NO DEAL', callback_data: `nodeal_${neg.id}` }]] }
    });
  });

  // --- ADMIN COMMANDS ---
  bot.onText(/\/admin/, async (msg) => {
    const user = await getUser(msg.chat.id);
    if (!user || user.role !== 'admin') return bot.sendMessage(msg.chat.id, "❌ Access Denied. Admins only.");

    const totalUsers = await User.count();
    const totalDeals = await Agreement.count();
    bot.sendMessage(msg.chat.id, `🛡️ *Admin Dashboard*\n\n👥 Total Users: ${totalUsers}\n🤝 Total Deals Signed: ${totalDeals}`, { parse_mode: 'Markdown' });
  });

  bot.onText(/\/agreements/, async (msg) => {
    const user = await getUser(msg.chat.id);
    if (!user || user.role !== 'admin') return bot.sendMessage(msg.chat.id, "❌ Access Denied. Admins only.");

    const agrs = await Agreement.findAll({ limit: 10, order: [['createdAt', 'DESC']] });
    if (agrs.length === 0) return bot.sendMessage(msg.chat.id, "No agreements yet.");

    let text = "📜 *Recent Agreements:*\n\n";
    agrs.forEach(a => {
      text += `🔹 ${a.code} | ${a.deal_type}\n💰 Total: ${a.total.toLocaleString()} ETB\n${a.deal_type === 'ECX' ? `🏦 Pay-in: ${a.payin.toLocaleString()} ETB` : '✅ Local (Direct)'}\n\n`;
    });
    bot.sendMessage(msg.chat.id, text, { parse_mode: 'Markdown' });
  });

  // Set the Webhook URL
  if (process.env.RENDER_EXTERNAL_URL) {
    const webhookUrl = `${process.env.RENDER_EXTERNAL_URL}/bot${process.env.AGRI_TOKEN}`;
    bot.setWebHook(webhookUrl)
      .then(() => console.log(`✅ Webhook successfully set to: ${webhookUrl}`))
      .catch((err) => console.log("❌ Webhook Error:", err.message));
  }
}

// ==========================================
// 5. START EXPRESS & DATABASE
// ==========================================
app.get('/', (req, res) => res.send('🤖 @Agri_Marketplace_Bot is running on Webhook!'));

// IMPORTANT: Removed { alter: true } to prevent data loss in production.
sequelize.sync() 
  .then(() => {
    console.log('✅ Database connected and synced.');
    app.listen(PORT, () => console.log(`Web server running on port ${PORT}`));
  })
  .catch((err) => console.log('❌ DB Error:', err.message));
