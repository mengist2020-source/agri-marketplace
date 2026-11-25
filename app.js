// ==========================================
// app.js — Unified AgriBridge Bot (Seller/Buyer/Admin)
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
  name:     DataTypes.STRING,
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
  offer_code:    DataTypes.STRING,
  buyer_chat_id: { type: DataTypes.STRING, allowNull: false },
  seller_chat_id:{ type: DataTypes.STRING, allowNull: false },
  commodity:     DataTypes.STRING,
  price:         { type: DataTypes.FLOAT, allowNull: false },
  quantity:      { type: DataTypes.FLOAT, allowNull: false },
  total:         { type: DataTypes.FLOAT, allowNull: false },
  ecx_fee:       { type: DataTypes.FLOAT, defaultValue: 0 },
  status:        { type: DataTypes.STRING, defaultValue: 'agreed' }
});

// ==========================================
// 2. HELPER FUNCTIONS & SERVICES
// ==========================================
const crypto = require('crypto');
const makeCode = (prefix) => `${prefix}-${crypto.randomInt(1000, 10000)}`;
const isAdmin = (chatId) => String(chatId) === String(process.env.ADMIN_CHAT_ID);

const S = {
  validate: {
    price: (n) => Number.isFinite(Number(n)) && Number(n) > 0,
    quantity: (n) => Number.isFinite(Number(n)) && Number(n) > 0,
    commodity: (s) => String(s).trim().length >= 2 && String(s).trim().length <= 60
  },
  keyboard: {
    roles: () => ({ reply_markup: { inline_keyboard: [[{ text: "🌾 Seller", callback_data: "role_seller" }, { text: "🛒 Buyer", callback_data: "role_buyer" }]] } }),
    seller: () => ({ reply_markup: { keyboard: [[{ text: "🌾 Post Listing" }, { text: "📋 My Listings" }], [{ text: "🤝 Offers" }, { text: "📊 My Deals" }], [{ text: "📞 Help" }]], resize_keyboard: true } }),
    buyer: () => ({ reply_markup: { keyboard: [[{ text: "🛒 Browse Market" }], [{ text: "📊 My Deals" }], [{ text: "📞 Help" }]], resize_keyboard: true } }),
    admin: () => ({ reply_markup: { keyboard: [[{ text: "👥 Users" }, { text: "🌾 Listings" }], [{ text: "🤝 Deals" }, { text: "🚫 Ban User" }], [{ text: "📊 Stats" }]], resize_keyboard: true } }),
    offerActions: (offerId) => ({ reply_markup: { inline_keyboard: [[{ text: "✅ Accept", callback_data: `accept_${offerId}` }, { text: "❌ Reject", callback_data: `reject_${offerId}` }]] } }),
    browseOffer: (listingCode) => ({ reply_markup: { inline_keyboard: [[{ text: "💬 Make Offer", callback_data: `offer_${listingCode}` }]] } })
  }
};

async function createOffer({ listing, buyer_chat_id, price, quantity }) {
  if (String(listing.seller_chat_id) === String(buyer_chat_id)) return { ok: false, reason: 'You cannot offer on your own listing.' };
  if (listing.status !== 'active') return { ok: false, reason: 'Listing is no longer active.' };
  
  const offer = await Offer.create({
    code: makeCode('OFF'), listing_code: listing.code, buyer_chat_id: String(buyer_chat_id),
    seller_chat_id: String(listing.seller_chat_id), price, quantity, status: 'open'
  });
  await listing.update({ status: 'pending' });
  return { ok: true, offer, listing };
}

async function acceptOffer(offerId, sellerChatId) {
  const t = await sequelize.transaction();
  try {
    const offer = await Offer.findByPk(offerId, { transaction: t, lock: true });
    if (!offer || offer.status !== 'open') { await t.rollback(); return { ok: false, reason: 'Offer already handled.' }; }
    if (String(offer.seller_chat_id) !== String(sellerChatId)) { await t.rollback(); return { ok: false, reason: 'Not your offer to accept.' }; }

    const listing = await Listing.findOne({ where: { code: offer.listing_code }, transaction: t });
    if (!listing) { await t.rollback(); return { ok: false, reason: 'Listing missing.' }; }

    const total = offer.price * offer.quantity;
    const ecx_fee = listing.is_ecx ? Math.round(total * 0.017 * 100) / 100 : 0;

    await offer.update({ status: 'accepted' }, { transaction: t });
    await listing.update({ status: 'sold' }, { transaction: t });

    const deal = await Deal.create({
      code: makeCode('DEAL'), listing_code: listing.code, offer_code: offer.code,
      buyer_chat_id: offer.buyer_chat_id, seller_chat_id: offer.seller_chat_id,
      commodity: listing.commodity, price: offer.price, quantity: offer.quantity,
      total, ecx_fee, status: 'agreed'
    }, { transaction: t });

    await t.commit();
    return { ok: true, deal, offer, listing };
  } catch (e) {
    await t.rollback();
    return { ok: false, reason: 'Database error.' };
  }
}

async function rejectOffer(offerId, sellerChatId) {
  const offer = await Offer.findByPk(offerId);
  if (!offer || offer.status !== 'open') return { ok: false };
  if (String(offer.seller_chat_id) !== String(sellerChatId)) return { ok: false };
  await offer.update({ status: 'rejected' });
  await Listing.update({ status: 'active' }, { where: { code: offer.listing_code } });
  return { ok: true, offer };
}

// ==========================================
// 3. TELEGRAM BOT LOGIC
// ==========================================
if (!process.env.AGRI_TOKEN) {
  console.error('❌ AGRI_TOKEN missing');
  process.exit(1);
}

const bot = new TelegramBot(process.env.AGRI_TOKEN, { polling: false });
app.post(`/bot${process.env.AGRI_TOKEN}`, (req, res) => { bot.processUpdate(req.body); res.sendStatus(200); });

const getUser = (chatId) => User.findOne({ where: { chat_id: String(chatId) } });
const send = (chatId, text, extra = {}) => bot.sendMessage(chatId, text, { parse_mode: 'Markdown', ...extra }).catch(() => {});
const safeAnswer = async (q, o = {}) => { try { await bot.answerCallbackQuery(q.id, o); } catch (_) {} };

bot.setMyCommands([{ command: 'start', description: '🏠 Main menu' }, { command: 'help', description: '📞 Help' }]);

bot.onText(/\/start/, async (msg) => {
  const chatId = String(msg.chat.id);
  if (isAdmin(chatId)) {
    await User.upsert({ chat_id: chatId, role: 'admin' });
    return send(chatId, "👨‍💼 *Admin Console*\n\nPick an option:", S.keyboard.admin());
  }
  const user = await getUser(chatId);
  if (user?.is_banned) return send(chatId, "🚫 Your account is banned.");
  if (!user) return send(chatId, "🌾 *Welcome to AgriBridge!*\n\nChoose your role:", S.keyboard.roles());
  if (user.role === 'seller') return send(chatId, `🌾 *Seller menu*`, S.keyboard.seller());
  if (user.role === 'buyer') return send(chatId, `🛒 *Buyer menu*`, S.keyboard.buyer());
});

bot.onText(/\/help/, (msg) => send(msg.chat.id,
  "📞 *Help*\n\n*Seller:* `/post name | price | qty | unit | ecx`\n*Buyer:* `/offer CODE price qty`\n*Both:* `/deals`\n\n*Example:* `/post Yirgacheffe Coffee | 12000 | 100 | kg | yes`"
));

bot.on('callback_query', async (query) => {
  const chatId = String(query.message.chat.id);
  const data = query.data || '';

  if (data.startsWith('role_')) {
    const role = data.split('_')[1];
    if (!['seller', 'buyer'].includes(role)) return safeAnswer(query, { text: "Invalid role" });
    const [user, created] = await User.findOrCreate({ where: { chat_id: chatId }, defaults: { role } });
    if (!created) await user.update({ role });
    try { await bot.editMessageText(`✅ Registered as *${role.toUpperCase()}*!`, { chat_id: chatId, message_id: query.message.message_id, parse_mode: 'Markdown' }); } catch (_) {}
    const menu = role === 'seller' ? S.keyboard.seller() : S.keyboard.buyer();
    await send(chatId, `Type /help for commands or use the menu below.`, menu);
    return safeAnswer(query);
  }

  if (data.startsWith('accept_') || data.startsWith('reject_')) {
    const action = data.split('_')[0];
    const offerId = data.split('_')[1];
    const r = action === 'accept' ? await acceptOffer(offerId, chatId) : await rejectOffer(offerId, chatId);
    
    if (!r.ok) return safeAnswer(query, { text: `⚠️ ${r.reason || 'Error'}`, show_alert: true });
    try { await bot.editMessageReplyMarkup({ inline_keyboard: [] }, { chat_id: chatId, message_id: query.message.message_id }); } catch (_) {}

    if (action === 'accept') {
      const d = r.deal;
      await send(chatId, `✅ *Deal agreed!*\n\n📄 *${d.code}*\n🌾 ${d.commodity}\n💰 ${d.price.toLocaleString()} ETB × ${d.quantity}\n💵 Total: *${d.total.toLocaleString()} ETB*` + (d.ecx_fee > 0 ? `\n🏦 ECX fee: ${d.ecx_fee.toLocaleString()} ETB` : ''));
      await send(d.buyer_chat_id, `🎉 *Seller accepted your offer!*\n\n📄 *${d.code}*\n🌾 ${d.commodity}\n💰 ${d.price.toLocaleString()} ETB × ${d.quantity}\n💵 Total: *${d.total.toLocaleString()} ETB*` + (d.ecx_fee > 0 ? `\n🏦 ECX fee: ${d.ecx_fee.toLocaleString()} ETB` : ''));
    } else {
      await send(chatId, "❌ Offer rejected.");
      await send(r.offer.buyer_chat_id, `❌ Your offer was rejected.`);
    }
    return safeAnswer(query);
  }

  if (data.startsWith('offer_')) {
    const listingCode = data.split('_')[1];
    await send(chatId, `💬 To make an offer, send:\n\n\`/offer ${listingCode} PRICE QTY\``);
    return safeAnswer(query);
  }
  return safeAnswer(query);
});

bot.on('message', async (msg) => {
  const chatId = String(msg.chat.id);
  const text = msg.text;
  if (!text || text.startsWith('/')) return;
  const user = await getUser(chatId);
  if (user?.is_banned) return send(chatId, "🚫 Your account is banned.");

  if (text === "🌾 Post Listing") return send(chatId, "📝 *Post a listing:*\n\n`/post name | price | qty | unit | ecx`\n\n*Example:*\n`/post Coffee | 12000 | 100 | kg | yes`");
  if (text === "📋 My Listings") {
    const items = await Listing.findAll({ where: { seller_chat_id: chatId }, order: [['createdAt', 'DESC']], limit: 10 });
    if (!items.length) return send(chatId, "📭 No listings yet.");
    let out = "📋 *Your Listings:*\n\n";
    items.forEach(l => out += `📄 *${l.code}* — ${l.commodity}\n💰 ${l.price} ETB / ${l.unit}\nStatus: *${l.status}*\n\n`);
    return send(chatId, out);
  }
  if (text === "🤝 Offers") {
    const offers = await Offer.findAll({ where: { seller_chat_id: chatId, status: 'open' }, limit: 10 });
    if (!offers.length) return send(chatId, "📭 No open offers.");
    for (const o of offers) {
      const l = await Listing.findOne({ where: { code: o.listing_code } });
      await send(chatId, `💬 *Offer ${o.code}*\nListing: ${l?.commodity}\nPrice: ${o.price} ETB × ${o.quantity}`, { reply_markup: S.keyboard.offerActions(o.id).reply_markup });
    }
    return;
  }
  if (text === "📊 My Deals" || text === "📊 Deals") {
    const deals = await Deal.findAll({ where: { [Op.or]: [{ buyer_chat_id: chatId }, { seller_chat_id: chatId }] }, limit: 10 });
    if (!deals.length) return send(chatId, "📭 No deals yet.");
    let out = "📊 *Your Deals:*\n\n";
    deals.forEach(d => out += `📄 *${d.code}*\n${d.commodity} — ${d.total.toLocaleString()} ETB\n\n`);
    return send(chatId, out);
  }
  if (text === "🛒 Browse Market") {
    const items = await Listing.findAll({ where: { status: 'active' }, limit: 10 });
    if (!items.length) return send(chatId, "📭 No active listings.");
    for (const l of items) await send(chatId, `🌾 *${l.code}* — ${l.commodity}\n💰 ${l.price} ETB / ${l.unit}\n📦 ${l.quantity}`, S.keyboard.browseOffer(l.code));
    return;
  }
  if (text === "📞 Help") return send(chatId, "📞 Send /help");
  
  if (isAdmin(chatId)) {
    if (text === "👥 Users") {
      const users = await User.findAll({ limit: 20 });
      let out = `👥 *Users (${users.length}):*\n\n`;
      users.forEach(u => out += `\`${u.chat_id}\` — ${u.role}${u.is_banned ? ' 🚫' : ''}\n`);
      return send(chatId, out);
    }
    if (text === "📊 Stats") {
      const users = await User.count(); const deals = await Deal.count();
      return send(chatId, `📊 *Stats*\n\nUsers: ${users}\nDeals: ${deals}`);
    }
  }
});

bot.onText(/\/post (.+)/, async (msg, match) => {
  const chatId = String(msg.chat.id);
  const user = await getUser(chatId);
  if (!user || user.role !== 'seller') return send(chatId, "❌ Only sellers can post.");

  const parts = match[1].split('|').map(s => s.trim());
  if (parts.length < 5) return send(chatId, "❌ Format: `/post name | price | qty | unit | ecx`");

  const [name, priceStr, qtyStr, unit, ecxStr] = parts;
  const price = Number(priceStr); const qty = Number(qtyStr);
  const is_ecx = /^(yes|y|true|1)$/i.test(ecxStr);

  if (!S.validate.commodity(name) || !S.validate.price(price) || !S.validate.quantity(qty)) return send(chatId, "❌ Invalid inputs.");
  
  const listing = await Listing.create({ code: makeCode('LST'), commodity: name, price, quantity: qty, unit: unit.toLowerCase(), seller_chat_id: chatId, status: 'active', is_ecx });
  return send(chatId, `✅ *Listing posted!*\n\n📄 *${listing.code}*\n🌾 ${listing.commodity}\n💰 ${listing.price} ETB / ${listing.unit}`);
});

bot.onText(/\/offer\s+(\S+)\s+(\S+)\s+(\S+)/, async (msg, match) => {
  const chatId = String(msg.chat.id);
  const user = await getUser(chatId);
  if (!user || user.role !== 'buyer') return send(chatId, "❌ Only buyers can make offers.");

  const [, code, priceStr, qtyStr] = match;
  const price = Number(priceStr); const qty = Number(qtyStr);
  if (!S.validate.price(price) || !S.validate.quantity(qty)) return send(chatId, "❌ Invalid price or quantity.");

  const listing = await Listing.findOne({ where: { code: code.toUpperCase() } });
  if (!listing) return send(chatId, "❌ Listing not found.");

  const r = await createOffer({ listing, buyer_chat_id: chatId, price, quantity: qty });
  if (!r.ok) return send(chatId, `❌ ${r.reason}`);

  await send(chatId, `✅ Offer sent! Code: *${r.offer.code}*`);
  await send(listing.seller_chat_id, `💬 *New offer on ${listing.commodity}*\nPrice: ${price} ETB × ${qty}`, { reply_markup: S.keyboard.offerActions(r.offer.id).reply_markup });
});

bot.onText(/\/deals/, async (msg) => {
  const deals = await Deal.findAll({ where: { [Op.or]: [{ buyer_chat_id: String(msg.chat.id) }, { seller_chat_id: String(msg.chat.id) }] }, limit: 10 });
  if (!deals.length) return send(msg.chat.id, "📭 No deals yet.");
  let out = "📊 *Your Deals:*\n\n";
  deals.forEach(d => out += `📄 *${d.code}*\n${d.commodity} — ${d.total.toLocaleString()} ETB\n\n`);
  send(msg.chat.id, out);
});

// ==========================================
// 4. WEBHOOK & BOOT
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
