// ==========================================
// app.js — AgriBridge Marketplace (Seller / Buyer / Admin)
// ==========================================
const express = require('express');
const { Sequelize, DataTypes, Op } = require('sequelize');
const TelegramBot = require('node-telegram-bot-api');

const app = express();
app.use(express.json());
const PORT = process.env.PORT || 3000;

// ==========================================
// 1. DATABASE CONNECTION & MODELS
// ==========================================
const sequelize = new Sequelize(process.env.DATABASE_URL, {
  dialect: 'postgres',
  logging: false,
  dialectOptions: { ssl: { require: true, rejectUnauthorized: false } }
});

const User = sequelize.define('User', {
  chat_id:  { type: DataTypes.STRING, unique: true, allowNull: false },
  role:     { type: DataTypes.STRING, allowNull: false }, // 'seller' | 'buyer' | 'admin'
  is_banned:{ type: DataTypes.BOOLEAN, defaultValue: false }
});

const Listing = sequelize.define('Listing', {
  code:      { type: DataTypes.STRING, unique: true, allowNull: false },
  commodity: { type: DataTypes.STRING, allowNull: false },
  price:     { type: DataTypes.FLOAT, allowNull: false },
  quantity:  { type: DataTypes.FLOAT, defaultValue: 1 },
  unit:      { type: DataTypes.STRING, defaultValue: 'kg' },
  seller_chat_id: { type: DataTypes.STRING, allowNull: false },
  status:    { type: DataTypes.STRING, defaultValue: 'active' }, 
  is_ecx:    { type: DataTypes.BOOLEAN, defaultValue: false }
});

const Offer = sequelize.define('Offer', {
  code:          { type: DataTypes.STRING, unique: true },
  listing_code:  { type: DataTypes.STRING, allowNull: false },
  buyer_chat_id: { type: DataTypes.STRING, allowNull: false },
  seller_chat_id:{ type: DataTypes.STRING, allowNull: false },
  price:         { type: DataTypes.FLOAT, allowNull: false },
  quantity:      { type: DataTypes.FLOAT, defaultValue: 1 },
  status:        { type: DataTypes.STRING, defaultValue: 'open' }
});

const Deal = sequelize.define('Deal', {
  code:          { type: DataTypes.STRING, unique: true },
  listing_code:  { type: DataTypes.STRING, allowNull: false },
  buyer_chat_id: { type: DataTypes.STRING, allowNull: false },
  seller_chat_id:{ type: DataTypes.STRING, allowNull: false },
  commodity:     DataTypes.STRING,
  total:         { type: DataTypes.FLOAT, allowNull: false },
  status:        { type: DataTypes.STRING, defaultValue: 'agreed' }
});

// ==========================================
// 2. HELPERS & KEYBOARDS
// ==========================================
const crypto = require('crypto');
const makeCode = (prefix) => `${prefix}-${crypto.randomInt(1000, 10000)}`;
const isAdmin = (chatId) => String(chatId) === String(process.env.ADMIN_CHAT_ID);

const S = {
  keyboard: {
    roles: () => ({
      reply_markup: {
        inline_keyboard: [
          [{ text: "🌾 I am a Seller", callback_data: "role_seller" }],
          [{ text: "🛒 I am a Buyer", callback_data: "role_buyer" }]
        ]
      }
    }),
    seller: () => ({
      reply_markup: {
        keyboard: [
          [{ text: "🌾 Post Commodity" }, { text: "📋 My Listings" }],
          [{ text: "🤝 View Offers" }, { text: "📊 My Deals" }],
          [{ text: "📜 Terms & Conditions" }, { text: "📞 Need Help" }]
        ],
        resize_keyboard: true
      }
    }),
    buyer: () => ({
      reply_markup: {
        keyboard: [
          [{ text: "🛒 Browse Commodities" }],
          [{ text: "📊 My Deals" }],
          [{ text: "📜 Terms & Conditions" }, { text: "📞 Need Help" }]
        ],
        resize_keyboard: true
      }
    }),
    admin: () => ({
      reply_markup: {
        keyboard: [
          [{ text: "👥 Users" }, { text: "🌾 Listings" }],
          [{ text: "🤝 All Deals" }, { text: "📊 Stats" }],
          [{ text: "📞 Need Help" }]
        ],
        resize_keyboard: true
      }
    }),
    offerActions: (offerId) => ({
      reply_markup: {
        inline_keyboard: [
          [{ text: "✅ Accept", callback_data: `accept_${offerId}` },
           { text: "❌ Reject", callback_data: `reject_${offerId}` }]
        ]
      }
    }),
    browseOffer: (listingCode) => ({
      reply_markup: {
        inline_keyboard: [
          [{ text: "💬 Make Offer", callback_data: `offer_${listingCode}` }]
        ]
      }
    })
  }
};

// ==========================================
// 3. BOT SETUP & COMMANDS
// ==========================================
const bot = new TelegramBot(process.env.AGRI_TOKEN, { polling: false });
app.post(`/bot${process.env.AGRI_TOKEN}`, (req, res) => { bot.processUpdate(req.body); res.sendStatus(200); });

const getUser = (chatId) => User.findOne({ where: { chat_id: String(chatId) } });
const send = (chatId, text, extra = {}) => bot.sendMessage(chatId, text, { parse_mode: 'Markdown', ...extra }).catch(() => {});
const safeAnswer = async (q, o = {}) => { try { await bot.answerCallbackQuery(q.id, o); } catch (_) {} };

bot.setMyCommands([
  { command: 'start', description: '🏠 Main Menu' },
  { command: 'help', description: '📞 Help' }
]);

bot.onText(/\/start/, async (msg) => {
  const chatId = String(msg.chat.id);
  if (isAdmin(chatId)) {
    await User.upsert({ chat_id: chatId, role: 'admin' });
    return send(chatId, "👨‍💼 *AgriBridge Admin Console*\n\nWelcome, Admin.", S.keyboard.admin());
  }
  const user = await getUser(chatId);
  if (user?.is_banned) return send(chatId, "🚫 Your account is banned.");
  if (!user) return send(chatId, "🌾 *Welcome to AgriBridge!*\n\nEthiopia's commodity marketplace.\n\nPlease select your role:", S.keyboard.roles());
  if (user.role === 'seller') return send(chatId, `🌾 *Seller Menu*\nWelcome back!`, S.keyboard.seller());
  if (user.role === 'buyer') return send(chatId, `🛒 *Buyer Menu*\nWelcome back!`, S.keyboard.buyer());
});

bot.onText(/\/help/, (msg) => send(msg.chat.id,
  "📞 *AgriBridge Help*\n\n" +
  "*Sellers:*\n`/post name | price | qty | unit | ecx`\n\n" +
  "*Buyers:*\n`/offer LISTING_CODE price qty`\n\n" +
  "*Example:*\n`/post Yirgacheffe Coffee | 12000 | 100 | kg | yes`"
));

// ==========================================
// 4. BUTTON HANDLERS (Callbacks & Menus)
// ==========================================
bot.on('callback_query', async (query) => {
  const chatId = String(query.message.chat.id);
  const data = query.data || '';

  // Role Selection
  if (data.startsWith('role_')) {
    const role = data.split('_')[1];
    const [user, created] = await User.findOrCreate({ where: { chat_id: chatId }, defaults: { role } });
    if (!created) await user.update({ role });
    
    try { await bot.editMessageText(`✅ Registered as *${role.toUpperCase()}*`, { chat_id: chatId, message_id: query.message.message_id, parse_mode: 'Markdown' }); } catch (_) {}
    
    const menu = role === 'seller' ? S.keyboard.seller() : S.keyboard.buyer();
    await send(chatId, `Use the menu below to start trading.`, menu);
    return safeAnswer(query);
  }

  // Make Offer Button
  if (data.startsWith('offer_')) {
    const listingCode = data.split('_')[1];
    await send(chatId, `💬 To make an offer, type:\n\n\`/offer ${listingCode} PRICE QTY\`\n\nExample: \`/offer ${listingCode} 11000 100\``);
    return safeAnswer(query);
  }

  // Accept/Reject Offers
  if (data.startsWith('accept_') || data.startsWith('reject_')) {
    const action = data.split('_')[0];
    const offerId = data.split('_')[1];
    
    const offer = await Offer.findByPk(offerId);
    if (!offer || offer.status !== 'open') return safeAnswer(query, { text: "Offer already handled", show_alert: true });

    if (action === 'accept') {
      await offer.update({ status: 'accepted' });
      const listing = await Listing.findOne({ where: { code: offer.listing_code } });
      await listing.update({ status: 'sold' });

      const deal = await Deal.create({
        code: makeCode('DEAL'), listing_code: listing.code,
        buyer_chat_id: offer.buyer_chat_id, seller_chat_id: offer.seller_chat_id,
        commodity: listing.commodity, total: offer.price * offer.quantity, status: 'agreed'
      });

      await send(chatId, `✅ *Deal Agreed!*\nCode: *${deal.code}*`);
      await send(offer.buyer_chat_id, `🎉 *Seller accepted your offer!*\nDeal Code: *${deal.code}*`);
    } else {
      await offer.update({ status: 'rejected' });
      const listing = await Listing.findOne({ where: { code: offer.listing_code } });
      await listing.update({ status: 'active' });
      await send(chatId, "❌ Offer rejected.");
      await send(offer.buyer_chat_id, "❌ Your offer was rejected.");
    }
    
    try { await bot.editMessageReplyMarkup({ inline_keyboard: [] }, { chat_id: chatId, message_id: query.message.message_id }); } catch (_) {}
    return safeAnswer(query);
  }
  return safeAnswer(query);
});

// ==========================================
// 5. TEXT MENU HANDLERS
// ==========================================
bot.on('message', async (msg) => {
  const chatId = String(msg.chat.id);
  const text = msg.text;
  if (!text || text.startsWith('/')) return;

  // Shared Buttons
  if (text === "📜 Terms & Conditions") return send(chatId, "📜 *TERMS:* 3% service charge. ECX rules apply.");
  if (text === "📞 Need Help") return send(chatId, "📞 Contact Support: @AgriSupport");
  
  // Seller Buttons
  if (text === "🌾 Post Commodity") return send(chatId, "📝 *To post, type:*\n\n`/post name | price | qty | unit | ecx`\n\nExample:\n`/post Coffee | 12000 | 100 | kg | yes`");
  if (text === "📋 My Listings") {
    const items = await Listing.findAll({ where: { seller_chat_id: chatId }, limit: 10 });
    if (!items.length) return send(chatId, "📭 You have no listings.");
    let out = "📋 *Your Listings:*\n\n";
    items.forEach(l => out += `🌾 *${l.code}* — ${l.commodity}\n💰 ${l.price} ETB / ${l.unit}\n\n`);
    return send(chatId, out);
  }
  if (text === "🤝 View Offers") {
    const offers = await Offer.findAll({ where: { seller_chat_id: chatId, status: 'open' }, limit: 10 });
    if (!offers.length) return send(chatId, "📭 No open offers right now.");
    for (const o of offers) {
      const l = await Listing.findOne({ where: { code: o.listing_code } });
      await send(chatId, `💬 *Offer ${o.code}*\nFor: ${l?.commodity}\nPrice: ${o.price} ETB x ${o.quantity}`, { reply_markup: S.keyboard.offerActions(o.id).reply_markup });
    }
    return;
  }

  // Buyer Buttons
  if (text === "🛒 Browse Commodities") {
    const items = await Listing.findAll({ where: { status: 'active' }, limit: 10 });
    if (!items.length) return send(chatId, "📭 No active commodities right now.");
    for (const l of items) await send(chatId, `🌾 *${l.code}* — ${l.commodity}\n💰 ${l.price} ETB / ${l.unit}\n📦 ${l.quantity}`, S.keyboard.browseOffer(l.code));
    return;
  }

  // Shared: My Deals
  if (text === "📊 My Deals" || text === "📊 All Deals") {
    const deals = await Deal.findAll({ where: { [Op.or]: [{ buyer_chat_id: chatId }, { seller_chat_id: chatId }] }, limit: 10 });
    if (!deals.length) return send(chatId, "📭 No deals found.");
    let out = "📊 *Deals:*\n\n";
    deals.forEach(d => out += `📄 *${d.code}*\n${d.commodity} — ${d.total.toLocaleString()} ETB\n\n`);
    return send(chatId, out);
  }

  // Admin Buttons
  if (isAdmin(chatId)) {
    if (text === "👥 Users") {
      const users = await User.findAll({ limit: 20 });
      let out = `👥 *Users (${users.length}):*\n\n`;
      users.forEach(u => out += `\`${u.chat_id}\` — ${u.role}\n`);
      return send(chatId, out);
    }
    if (text === "🌾 Listings") {
      const items = await Listing.findAll({ limit: 20 });
      let out = `🌾 *All Listings:*\n\n`;
      items.forEach(l => out += `*${l.code}* — ${l.commodity} (${l.status})\n`);
      return send(chatId, out);
    }
    if (text === "📊 Stats") {
      const users = await User.count(); const deals = await Deal.count();
      return send(chatId, `📊 *Stats*\n\nUsers: ${users}\nDeals: ${deals}`);
    }
  }
});

// ==========================================
// 6. SLASH COMMANDS (/post, /offer, /deals)
// ==========================================
bot.onText(/\/post (.+)/, async (msg, match) => {
  const chatId = String(msg.chat.id);
  const parts = match[1].split('|').map(s => s.trim());
  
  if (parts.length < 5) return send(chatId, "❌ Format: `/post name | price | qty | unit | ecx`");
  const [name, price, qty, unit, ecx] = parts;
  
  const listing = await Listing.create({
    code: makeCode('LST'), commodity: name, price: Number(price), quantity: Number(qty),
    unit: unit.toLowerCase(), seller_chat_id: chatId, status: 'active', is_ecx: ecx.toLowerCase() === 'yes'
  });
  return send(chatId, `✅ *Posted!*\nCode: *${listing.code}*`);
});

bot.onText(/\/offer\s+(\S+)\s+(\S+)\s+(\S+)/, async (msg, match) => {
  const chatId = String(msg.chat.id);
  const [, code, price, qty] = match;
  
  const listing = await Listing.findOne({ where: { code: code.toUpperCase() } });
  if (!listing) return send(chatId, "❌ Listing not found.");

  const offer = await Offer.create({
    code: makeCode('OFF'), listing_code: listing.code, buyer_chat_id: chatId,
    seller_chat_id: listing.seller_chat_id, price: Number(price), quantity: Number(qty)
  });
  await listing.update({ status: 'pending' });

  await send(chatId, `✅ Offer sent! Code: *${offer.code}*`);
  await send(listing.seller_chat_id, `💬 *New offer on ${listing.commodity}*\nPrice: ${price} ETB × ${qty}`, { reply_markup: S.keyboard.offerActions(offer.id).reply_markup });
});

// ==========================================
// 7. WEBHOOK & START
// ==========================================
if (process.env.RENDER_EXTERNAL_URL) {
  const url = `${process.env.RENDER_EXTERNAL_URL}/bot${process.env.AGRI_TOKEN}`;
  bot.setWebHook(url).catch(e => console.error('❌ Webhook:', e.message));
}

app.get('/', (_, res) => res.send('🤖 AgriBridge running'));

sequelize.sync().then(() => {
  console.log('✅ DB ready');
  app.listen(PORT, () => console.log(`🌐 Port ${PORT}`));
}).catch(e => { console.error('❌ DB boot:', e.message); process.exit(1); });
