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
// 3. TELEGRAM BOT LOGIC (WEBHOOK MODE)
// ==========================================
if (!process.env.AGRI_TOKEN) {
  console.log("⚠️ ERROR: AGRI_TOKEN environment variable is missing in Render!");
} else {
  const bot = new TelegramBot(process.env.AGRI_TOKEN, { polling: false });

  app.use(express.json());
  app.post(`/bot${process.env.AGRI_TOKEN}`, (req, res) => {
    bot.processUpdate(req.body);
    res.sendStatus(200);
  });

  // Helper to get user role
  async function getUser(chatId) {
    return await User.findOne({ where: { chat_id: String(chatId) } });
  }

  // ==========================================
  // 📌 SET BOT COMMANDS MENU (CRES Style)
  // ==========================================
  bot.setMyCommands([
    { command: 'start', description: '🏠 Main menu' },
    { command: 'register', description: '➕ Register new vehicle' },
    { command: 'vehicles', description: '🚗 My vehicles' },
    { command: 'earnings', description: '💰 Earnings report' },
    { command: 'payout', description: '💳 Request payout' },
    { command: 'gps', description: '📍 GPS status' },
    { command: 'maintenance', description: '🔧 Maintenance log' }
  ]);

  // ==========================================
  // 1. /start Command (With Custom Keyboard)
  // ==========================================
  bot.onText(/\/start/, async (msg) => {
    const chatId = msg.chat.id;
    
    // Custom Keyboard (Buttons at the bottom)
    const options = {
      reply_markup: {
        keyboard: [
          [{ text: "📝 Register as Driver" }, { text: "📤 Upload Documents" }],
          [{ text: "📄 Download Summary" }, { text: "📜 My Agreement" }],
          [{ text: "📜 Terms & Conditions" }, { text: "🚗 Book a Car" }],
          [{ text: "📞 Need Help" }]
        ],
        resize_keyboard: true
      }
    };

    bot.sendMessage(chatId, "🚗 Welcome to AgriBridge Portal!\n\nSelect an option below:", options);
  });

  // ==========================================
  // 2. HANDLE KEYBOARD BUTTON CLICKS
  // ==========================================
  bot.on('message', async (msg) => {
    const chatId = msg.chat.id;
    const text = msg.text;

    if (text === "📜 Terms & Conditions") {
      const terms = "📜 *TERMS:* 3% service charge. 6% F / 8% M commission. GPS tracking.";
      return bot.sendMessage(chatId, terms, { parse_mode: 'Markdown' });
    }

    if (text === "📄 Download Summary") {
      return bot.sendMessage(chatId, "📄 Generating your summary...");
    }
    
    if (text === "📞 Need Help") {
      return bot.sendMessage(chatId, "📞 Contact Support: @AgriSupport");
    }

    if (text === "📝 Register as Driver") {
      return bot.sendMessage(chatId, "Please enter your details to register.");
    }

    if (text === "📜 My Agreement") {
      return bot.sendMessage(chatId, "📜 Fetching your latest trade agreements from the database...");
    }
  });

  // ==========================================
  // 3. HANDLE INLINE BUTTONS (Roles & Deals)
  // ==========================================
  bot.on('callback_query', async (query) => {
    const chatId = String(query.message.chat.id);
    
    // A. Handle Role Selection
    if (query.data.startsWith('role_')) {
      const role = query.data.split('_')[1];
      
      if (role === 'admin' && chatId !== process.env.ADMIN_CHAT_ID) {
        return bot.answerCallbackQuery(query.id, { text: "❌ Access Denied.", show_alert: true });
      }

      const [user, created] = await User.findOrCreate({ 
        where: { chat_id: chatId },
        defaults: { role: role }
      });
      
      if (!created) await user.update({ role: role });
      
      bot.editMessageText(`✅ You are now registered as a *${role.toUpperCase()}*!`, {
        chat_id: chatId, message_id: query.message.message_id, parse_mode: 'Markdown'
      });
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

  // ==========================================
  // 4. HANDLE DOCUMENT UPLOADS (For the "Upload Documents" button)
  // ==========================================
  bot.on('document', (msg) => {
    const chatId = msg.chat.id;
    const fileName = msg.document.file_name;
    
    bot.sendMessage(chatId, `✅ Document received: *${fileName}*. It is now pending admin approval.`, { parse_mode: 'Markdown' });
  });

  // ==========================================
  // 5. MARKETPLACE COMMANDS (From original code)
  // ==========================================
  bot.onText(/\/post/, async (msg) => {
    const user = await getUser(msg.chat.id);
    if (!user || user.role !== 'seller') return bot.sendMessage(msg.chat.id, "❌ Only Sellers can post items.");

    const l = await Listing.create({ code: makeCode('LST'), commodity: 'Yirgacheffe Coffee', price: 12000, quantity: 100, seller_chat_id: String(msg.chat.id), status: 'active', is_ecx_mandatory: true });
    bot.sendMessage(msg.chat.id, `☕ *Posted!* \nCode: *${l.code}*`, { parse_mode: 'Markdown' });
  });

  bot.onText(/\/browse/, async (msg) => {
    const user = await getUser(msg.chat.id);
    if (!user || user.role !== 'buyer') return bot.sendMessage(msg.chat.id, "❌ Only Buyers can browse.");

    const items = await Listing.findAll({ where: { status: 'active' } });
    let text = "📋 *Available Commodities:*\n\n";
    items.forEach(i => { text += `🔹 *${i.code}* - ${i.commodity}\n💰 ${i.price} ETB\n\n`; });
    bot.sendMessage(msg.chat.id, text, { parse_mode: 'Markdown' });
  });

  // Set Webhook
  if (process.env.RENDER_EXTERNAL_URL) {
    const webhookUrl = `${process.env.RENDER_EXTERNAL_URL}/bot${process.env.AGRI_TOKEN}`;
    bot.setWebHook(webhookUrl)
      .then(() => console.log(`✅ Webhook successfully set to: ${webhookUrl}`))
      .catch((err) => console.log("❌ Webhook Error:", err.message));
  }
}

// ==========================================
// 6. START EXPRESS & DATABASE
// ==========================================
app.get('/', (req, res) => res.send('🤖 Bot is running!'));

sequelize.sync({ alter: true })
  .then(() => {
    console.log('✅ Database connected and synced.');
    app.listen(PORT, () => console.log(`Web server running on port ${PORT}`));
  })
  .catch((err) => console.log('❌ DB Error:', err.message));
