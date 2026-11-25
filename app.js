// ==========================================
// app.js — Express + Telegram bot + handlers
// ==========================================
const express = require('express');
const TelegramBot = require('node-telegram-bot-api');
const {
  sequelize, Op,
  User, Listing, Negotiation, Agreement,
  Document, Payout,
  bootstrapSchema
} = require('./models');
const S = require('./services');

const app = express();
app.use(express.json());
const PORT = process.env.PORT || 3000;

if (!process.env.AGRI_TOKEN) {
  console.error('❌ AGRI_TOKEN is missing');
  process.exit(1);
}

const bot = new TelegramBot(process.env.AGRI_TOKEN, { polling: false });

app.post(`/bot${process.env.AGRI_TOKEN}`, (req, res) => {
  bot.processUpdate(req.body);
  res.sendStatus(200);
});

// ==========================================
// HELPERS
// ==========================================
const getUser = (chatId) => User.findOne({ where: { chat_id: String(chatId) } });
const isAdmin = (chatId) => String(chatId) === String(process.env.ADMIN_CHAT_ID);

const safeAnswer = async (query, opts = {}) => {
  try { await bot.answerCallbackQuery(query.id, opts); } catch (_) {}
};

const send = (chatId, text, extra = {}) =>
  bot.sendMessage(chatId, text, { parse_mode: 'Markdown', ...extra })
     .catch(e => S.logger.error('send.failed', { chatId, err: e.message }));

// ==========================================
// COMMAND MENU
// ==========================================
bot.setMyCommands([
  { command: 'start',    description: '🏠 Main menu' },
  { command: 'post',     description: '🌾 Post a listing' },
  { command: 'browse',   description: '🛒 Browse market' },
  { command: 'mydeals',  description: '🤝 My agreements' },
  { command: 'earnings', description: '💰 My earnings' },
  { command: 'payout',   description: '💳 Request payout' },
  { command: 'cancel',   description: '❌ Cancel current action' },
  { command: 'terms',    description: '📜 Terms & conditions' },
  { command: 'help',     description: '📞 Support' }
]);

// ==========================================
// /start
// ==========================================
bot.onText(/\/start/, async (msg) => {
  const chatId = String(msg.chat.id);
  const user = await getUser(chatId);

  if (isAdmin(chatId)) {
    return send(chatId,
      "👨‍💼 *Admin Console*\n\nYou have full access.",
      S.keyboard.adminMenu());
  }
  if (!user || !user.role) {
    return send(chatId,
      "🌾 *Welcome to AgriBridge!*\n\nEthiopia's commodity marketplace.\n\nChoose your role:",
      S.keyboard.roleSelection());
  }
  return send(chatId,
    `🌾 *Welcome back!*\nRole: *${user.role.toUpperCase()}*${user.is_verified ? ' ✅' : ''}\n\nPick an option below:`,
    S.keyboard.mainMenu());
});

// ==========================================
// /cancel
// ==========================================
bot.onText(/\/cancel/, async (msg) => {
  await S.Wizard.cancel(String(msg.chat.id));
  send(msg.chat.id, "❌ Cancelled.", S.keyboard.mainMenu());
});

// ==========================================
// /terms /help
// ==========================================
bot.onText(/\/terms/, (msg) => send(msg.chat.id,
  "📜 *TERMS & CONDITIONS*\n\n" +
  "• 3% platform service charge per deal\n" +
  "• ECX-mandatory commodities: +1.7% ECX clearance fee\n" +
  "• GPS/quality verification required for bulk deals\n" +
  "• Disputes handled via @AgriSupport"));

bot.onText(/\/help/, (msg) => send(msg.chat.id,
  "📞 *Support*\n\nContact: @AgriSupport\nHours: Mon–Sat, 8am–6pm EAT"));

// ==========================================
// /post — start wizard
// ==========================================
bot.onText(/\/post/, (msg) => startPostWizard(String(msg.chat.id)));
async function startPostWizard(chatId) {
  const user = await getUser(chatId);
  if (!user || user.role !== 'seller')
    return send(chatId, "❌ Only registered *Sellers* can post. Use /start to pick your role.");
  await S.Wizard.start(chatId, 'post');
  return send(chatId,
    "🌾 *New Listing — Step 1 of 6*\n\nWhat commodity are you selling?\n(e.g., Yirgacheffe Coffee, White Sesame)");
}

// ==========================================
// /browse
// ==========================================
bot.onText(/\/browse/, async (msg) => {
  const chatId = String(msg.chat.id);
  const user = await getUser(chatId);
  if (!user || user.role !== 'buyer')
    return send(chatId, "❌ Only registered *Buyers* can browse. Use /start to pick your role.");
  return showBrowse(chatId);
});

async function showBrowse(chatId) {
  const items = await Listing.findAll({ where: { status: 'active' }, limit: 10, order: [['createdAt', 'DESC']] });
  if (!items.length) return send(chatId, "📭 No active listings right now.");
  for (const l of items) {
    await send(chatId,
      `🌾 *${l.code}* — ${l.commodity}\n` +
      `💰 ${l.price.toLocaleString()} ETB / ${l.unit}\n` +
      `📦 Quantity: ${l.quantity}\n` +
      `📍 ${l.region || 'N/A'}${l.is_ecx_mandatory ? '\n🏦 ECX mandatory' : ''}`,
      S.keyboard.listingBrowse(l.code));
  }
}

// ==========================================
// /mydeals
// ==========================================
bot.onText(/\/mydeals/, async (msg) => {
  const chatId = String(msg.chat.id);
  const agreements = await Agreement.findAll({
    where: { [Op.or]: [{ buyer_chat_id: chatId }, { seller_chat_id: chatId }] },
    order: [['createdAt', 'DESC']], limit: 10
  });
  if (!agreements.length) return send(chatId, "📭 No agreements yet.");
  let text = "🤝 *Your Agreements:*\n\n";
  agreements.forEach(a => {
    const role = String(a.buyer_chat_id) === chatId ? '🛒 Buyer' : '🌾 Seller';
    text += `📄 *${a.code}* (${role})\n${a.commodity} — ${a.total.toLocaleString()} ETB\n` +
            `Status: *${a.status}*\n\n`;
  });
  send(chatId, text);
});

// ==========================================
// /earnings
// ==========================================
bot.onText(/\/earnings/, async (msg) => {
  const chatId = String(msg.chat.id);
  const bal = await S.computeBalance(chatId);
  send(chatId,
    `💰 *Your Earnings*\n\n` +
    `Completed deals: *${bal.completed_deals}*\n` +
    `Gross earned: *${bal.gross.toLocaleString()} ETB*\n` +
    `Already paid: *${bal.paid.toLocaleString()} ETB*\n` +
    `Pending payouts: *${bal.pending.toLocaleString()} ETB*\n` +
    `✅ *Available: ${bal.available.toLocaleString()} ETB*`);
});

// ==========================================
// /payout — start wizard
// ==========================================
bot.onText(/\/payout/, async (msg) => {
  const chatId = String(msg.chat.id);
  const bal = await S.computeBalance(chatId);
  if (bal.available <= 0)
    return send(chatId, "❌ No available balance. Complete a deal first.");
  await S.Wizard.start(chatId, 'payout');
  send(chatId,
    `💳 *Payout — Step 1 of 4*\n\nAvailable: *${bal.available.toLocaleString()} ETB*\n\n` +
    `Enter the amount you'd like to withdraw (ETB):`);
});

// ==========================================
// /payto /delivered /received
// ==========================================
bot.onText(/\/payto\s+(\S+)/, async (msg, match) => {
  const code = match[1].toUpperCase();
  const chatId = String(msg.chat.id);
  const agr = await Agreement.findOne({ where: { code } });
  if (!agr || String(agr.buyer_chat_id) !== chatId)
    return send(chatId, "❌ Agreement not found or not yours.");
  if (agr.status !== 'pending')
    return send(chatId, `⚠️ This agreement is in *${agr.status}* status.`);
  // In production: integrate Chapa / Telebirr here
  const ref = `MOCK-${Date.now()}`;
  await S.markPaid(bot, code, ref);
  send(chatId, `✅ Payment recorded. Ref: *${ref}*`);
});

bot.onText(/\/delivered\s+(\S+)/, async (msg, match) => {
  const code = match[1].toUpperCase();
  const r = await S.markDelivered(bot, code, String(msg.chat.id));
  if (!r.ok) return send(msg.chat.id, `❌ Could not mark delivered (${r.reason || 'error'}).`);
  send(msg.chat.id, `✅ *${code}* marked delivered.`);
});

bot.onText(/\/received\s+(\S+)/, async (msg, match) => {
  const code = match[1].toUpperCase();
  const r = await S.markCompleted(bot, code, String(msg.chat.id));
  if (!r.ok) return send(msg.chat.id, `❌ Could not complete (${r.reason || 'error'}).`);
  send(msg.chat.id, `🎉 *${code}* completed. Thank you!`);
});

// ==========================================
// MESSAGE HANDLER (wizards + menu buttons)
// ==========================================
bot.on('message', async (msg) => {
  const chatId = String(msg.chat.id);
  const text = msg.text;
  if (!text || text.startsWith('/')) return;

  // 1. Wizard routing
  const state = await S.Wizard.current(chatId);
  if (state) {
    if (state.flow === 'register') return handleRegisterStep(chatId, text, state);
    if (state.flow === 'post')     return handlePostStep(chatId, text, state);
    if (state.flow === 'offer')    return handleOfferStep(chatId, text, state);
    if (state.flow === 'payout')   return handlePayoutStep(chatId, text, state);
    if (state.flow === 'ban')      return handleBanStep(chatId, text, state);
    if (state.flow === 'broadcast')return handleBroadcastStep(chatId, text, state);
  }

  // 2. Menu buttons
  if (text === "🌾 Post Listing")      return startPostWizard(chatId);
  if (text === "🛒 Browse Market")     return showBrowse(chatId);
  if (text === "🤝 My Deals")          return bot.emit('text', { ...msg, text: '/mydeals' });
  if (text === "💰 My Earnings")       return bot.emit('text', { ...msg, text: '/earnings' });
  if (text === "📤 Upload Documents")
    return send(chatId, "📤 Send your document (PDF, JPG, PNG) and I'll forward it to admin.");
  if (text === "📜 Terms & Conditions")
    return send(chatId, "📜 *TERMS:* 3% platform fee. ECX: +1.7%. Verification required.");
  if (text === "⚙️ Settings") {
    const u = await getUser(chatId);
    return send(chatId,
      `⚙️ *Your Profile*\n\n` +
      `Role: ${u?.role || 'N/A'}\nPhone: ${u?.phone || 'N/A'}\n` +
      `Region: ${u?.region || 'N/A'}\nVerified: ${u?.is_verified ? '✅' : '❌'}\n` +
      `Deals: ${u?.total_deals || 0}`);
  }
  if (text === "📞 Need Help")
    return send(chatId, "📞 Contact @AgriSupport (Mon–Sat, 8am–6pm EAT)");

  // 3. Admin menu
  if (isAdmin(chatId)) {
    if (text === "📊 Dashboard") {
      const d = await S.adminDashboard();
      return send(chatId,
        `📊 *Dashboard*\n\n` +
        `👥 Users: ${d.users} (S:${d.sellers} B:${d.buyers})\n` +
        `🌾 Active listings: ${d.listings}\n` +
        `🤝 Active deals: ${d.activeDeals}\n` +
        `📄 Pending docs: ${d.pendingDocs}\n` +
        `💰 Pending payouts: ${d.pendingPayouts}`);
    }
    if (text === "📄 Pending Documents") {
      const docs = await Document.findAll({ where: { status: 'pending' }, limit: 10 });
      if (!docs.length) return send(chatId, "✅ No pending documents.");
      for (const d of docs) {
        await bot.sendMessage(chatId,
          `📄 *${d.file_name}* from \`${d.chat_id}\`\nPurpose: ${d.purpose}`,
          { parse_mode: 'Markdown', ...S.keyboard.docReview(d.id) });
      }
      return;
    }
    if (text === "💰 Pending Payouts") {
      const ps = await Payout.findAll({ where: { status: 'requested' }, limit: 10 });
      if (!ps.length) return send(chatId, "✅ No pending payouts.");
      for (const p of ps) {
        await bot.sendMessage(chatId,
          `💳 *${p.code}*\nUser: \`${p.chat_id}\`\nAmount: *${p.amount.toLocaleString()} ETB*\n` +
          `Method: ${p.method}\nAccount: ${p.account_info}`,
          { parse_mode: 'Markdown', ...S.keyboard.payoutReview(p.id) });
      }
      return;
    }
    if (text === "🚫 Ban User") {
      await S.Wizard.start(chatId, 'ban');
      return send(chatId, "Enter the chat_id of the user to ban:");
    }
    if (text === "📣 Broadcast") {
      await S.Wizard.start(chatId, 'broadcast');
      return send(chatId, "Enter the message to broadcast to all users:");
    }
    if (text === "❌ Exit Admin")
      return send(chatId, "Exited admin mode.", S.keyboard.mainMenu());
  }
});

// ==========================================
// WIZARD STEP HANDLERS
// ==========================================
async function handleRegisterStep(chatId, text, state) {
  const { step, data } = state;
  if (step === 'phone') {
    if (!S.validators.phone(text))
      return send(chatId, "⚠️ Invalid phone. Try +251911234567:");
    await User.upsert({ chat_id: chatId, phone: text.trim(), role: data.role });
    await S.Wizard.update(chatId, 'region', { phone: text.trim() });
    return send(chatId, "📍 Enter your region (e.g., Yirgacheffe):");
  }
  if (step === 'region') {
    if (!S.validators.region(text))
      return send(chatId, "⚠️ Please enter a valid region:");
    await User.update({ region: text.trim() }, { where: { chat_id: chatId } });
    await S.Wizard.cancel(chatId);
    return send(chatId, `✅ Registered as *${data.role}*!\nType /start to open the menu.`,
      S.keyboard.mainMenu());
  }
}

async function handlePostStep(chatId, text, state) {
  const { step, data } = state;
  if (step === 'commodity') {
    if (!S.validators.commodity(text))
      return send(chatId, "⚠️ Commodity must be 3–60 chars:");
    await S.Wizard.update(chatId, 'price', { commodity: text.trim() });
    return send(chatId, "💰 Enter price per *unit* in ETB (e.g., 12000):");
  }
  if (step === 'price') {
    if (!S.validators.price(text))
      return send(chatId, "⚠️ Enter a positive number:");
    await S.Wizard.update(chatId, 'quantity', { price: Number(text) });
    return send(chatId, "📦 Enter quantity (e.g., 100):");
  }
  if (step === 'quantity') {
    if (!S.validators.quantity(text))
      return send(chatId, "⚠️ Enter a positive number:");
    await S.Wizard.update(chatId, 'unit', { quantity: Number(text) });
    return send(chatId, "⚖️ Choose the unit:", S.keyboard.unitChoice());
  }
  if (step === 'region') {
    if (!S.validators.region(text))
      return send(chatId, "⚠️ Enter a valid region:");
    await S.Wizard.update(chatId, 'ecx', { region: text.trim() });
    return send(chatId, "🏦 Is this commodity *ECX-mandatory*?", S.keyboard.ecxChoice());
  }
  if (step === 'confirm') {
    if (/^(yes|y|confirm|✅)$/i.test(text.trim())) {
      const listing = await Listing.create({
        code: S.makeCode('LST'),
        commodity: data.commodity,
        price: data.price,
        quantity: data.quantity,
        unit: data.unit,
        region: data.region,
        seller_chat_id: chatId,
        status: 'active',
        is_ecx_mandatory: !!data.is_ecx_mandatory,
        expires_at: new Date(Date.now() + 30 * 24 * 3600 * 1000)
      });
      await S.Wizard.cancel(chatId);
      return send(chatId,
        `✅ *Listing Published!*\n\n📄 *${listing.code}*\n🌾 ${listing.commodity}\n` +
        `💰 ${listing.price.toLocaleString()} ETB / ${listing.unit}\n📦 ${listing.quantity}\n` +
        `📍 ${listing.region}\n🏦 ECX: ${listing.is_ecx_mandatory ? 'Yes' : 'No'}`,
        S.keyboard.mainMenu());
    }
    if (/^(no|n|cancel|❌)$/i.test(text.trim())) {
      await S.Wizard.cancel(chatId);
      return send(chatId, "❌ Listing cancelled.");
    }
    return send(chatId, "Reply *yes* to publish or *no* to cancel.");
  }
}

async function handleOfferStep(chatId, text, state) {
  const { step, data } = state;
  if (step === 'price') {
    if (!S.validators.price(text))
      return send(chatId, "⚠️ Enter a positive price:");
    await S.Wizard.update(chatId, 'quantity', { price: Number(text) });
    return send(chatId, "📦 Enter your desired quantity:");
  }
  if (step === 'quantity') {
    if (!S.validators.quantity(text))
      return send(chatId, "⚠️ Enter a positive quantity:");
    await S.Wizard.update(chatId, 'message', { quantity: Number(text) });
    return send(chatId, "💬 Optional: send a message to the seller (or type `-` to skip):");
  }
  if (step === 'message') {
    const msgText = text.trim() === '-' ? null : text.trim();
    await S.Wizard.update(chatId, 'confirm', { message: msgText });
    const d = { ...state.data, message: msgText };
    return send(chatId,
      `📋 *Confirm your offer*\n\nPrice: ${d.price.toLocaleString()} ETB / unit\n` +
      `Quantity: ${d.quantity}\nMessage: ${d.message || '—'}\n\n` +
      `Reply *yes* to send or *no* to cancel.`);
  }
  if (step === 'confirm') {
    if (/^(yes|y|confirm)$/i.test(text.trim())) {
      const listing = await Listing.findOne({ where: { code: data.listing_code } });
      if (!listing) { await S.Wizard.cancel(chatId); return send(chatId, "❌ Listing no longer exists."); }
      const r = await S.createOffer({
        listing, buyer_chat_id: chatId,
        price: data.price, quantity: data.quantity, message: data.message
      });
      await S.Wizard.cancel(chatId);
      if (!r.ok) return send(chatId, `❌ Could not create offer (${r.reason}).`);
      const neg = r.negotiation;
      await S.notify(bot, listing.seller_chat_id, {
        type: 'offer_received', title: 'New Offer',
        body: `💬 *New Offer on ${listing.commodity}*\n\n` +
              `Price: ${neg.price.toLocaleString()} ETB\nQuantity: ${neg.quantity}\n` +
              (neg.message ? `Message: ${neg.message}\n` : '') +
              `\nOffer Code: *${neg.code}*`,
        parse_mode: 'Markdown'
      });
      await bot.sendMessage(listing.seller_chat_id,
        `✅ Accept or decline?`,
        { parse_mode: 'Markdown', ...S.keyboard.dealOffer(neg.id) });
      return send(chatId, `✅ Offer sent to seller. Code: *${neg.code}*`);
    }
    if (/^(no|n|cancel)$/i.test(text.trim())) {
      await S.Wizard.cancel(chatId);
      return send(chatId, "❌ Offer cancelled.");
    }
    return send(chatId, "Reply *yes* to send or *no* to cancel.");
  }
}

async function handlePayoutStep(chatId, text, state) {
  const { step, data } = state;
  if (step === 'amount') {
    const amt = Number(text.replace(/[,\s]/g, ''));
    if (!S.validators.amount(amt)) return send(chatId, "⚠️ Enter a positive number:");
    const bal = await S.computeBalance(chatId);
    if (amt > bal.available) return send(chatId, `⚠️ Max available: ${bal.available.toLocaleString()} ETB`);
    await S.Wizard.update(chatId, 'method', { amount: amt });
    return send(chatId, "🏦 Choose payout method:", {
      reply_markup: { inline_keyboard: [
        [{ text: "Telebirr", callback_data: "pm_telebirr" }],
        [{ text: "CBE",      callback_data: "pm_cbe" }],
        [{ text: "Awash",    callback_data: "pm_awash" }],
        [{ text: "Bank transfer", callback_data: "pm_bank" }]
      ]}
    });
  }
  if (step === 'account') {
    await S.Wizard.update(chatId, 'confirm', { account_info: text.trim() });
    const d = { ...state.data, account_info: text.trim() };
    return send(chatId,
      `📋 *Confirm payout request*\n\nAmount: ${d.amount.toLocaleString()} ETB\n` +
      `Method: ${d.method}\nAccount: ${d.account_info}\n\nReply *yes* to submit.`);
  }
  if (step === 'confirm') {
    if (/^(yes|y|confirm)$/i.test(text.trim())) {
      const r = await S.requestPayout(bot, chatId, {
        amount: data.amount, method: data.method, account_info: data.account_info
      });
      await S.Wizard.cancel(chatId);
      if (!r.ok) return send(chatId, `❌ Failed: ${r.reason}`);
      return send(chatId, `✅ Payout requested: *${r.payout.code}*`);
    }
    if (/^(no|n|cancel)$/i.test(text.trim())) {
      await S.Wizard.cancel(chatId);
      return send(chatId, "❌ Payout cancelled.");
    }
  }
}

async function handleBanStep(chatId, text, state) {
  const { step } = state;
  if (step === 'chat_id') {
    await S.Wizard.update(chatId, 'reason', { target_chat_id: text.trim() });
    return send(chatId, "Reason for ban?");
  }
  if (step === 'reason') {
    await S.banUser(bot, state.data.target_chat_id, text.trim(), chatId);
    await S.Wizard.cancel(chatId);
    return send(chatId, `✅ User \`${state.data.target_chat_id}\` banned.`);
  }
}

async function handleBroadcastStep(chatId, text, state) {
  if (state.step === 'message') {
    await S.Wizard.update(chatId, 'confirm', { broadcast_msg: text });
    return send(chatId,
      `📣 *Confirm broadcast*\n\n${text}\n\nReply *yes* to send to all users.`);
  }
  if (state.step === 'confirm') {
    if (/^(yes|y|confirm)$/i.test(text.trim())) {
      const users = await User.findAll({ attributes: ['chat_id'] });
      const ids = users.map(u => u.chat_id);
      const r = await S.broadcast(bot, ids, text === 'yes' ? state.data.broadcast_msg : state.data.broadcast_msg);
      await S.Wizard.cancel(chatId);
      return send(chatId, `✅ Broadcast done. Sent: ${r.ok}, Failed: ${r.fail}`);
    }
    await S.Wizard.cancel(chatId);
    return send(chatId, "❌ Broadcast cancelled.");
  }
}

// ==========================================
// CALLBACK ROUTER
// ==========================================
bot.on('callback_query', async (query) => {
  const chatId = String(query.message.chat.id);
  const data = query.data || '';

  // role_*
  if (data.startsWith('role_')) {
    const role = data.split('_')[1];
    if (role === 'admin' && !isAdmin(chatId))
      return safeAnswer(query, { text: "❌ Access denied.", show_alert: true });
    await User.upsert({ chat_id: chatId, role });
    await S.Wizard.start(chatId, 'register', { role });
    await send(chatId, "📞 Share your phone number (e.g., +251911234567):");
    return safeAnswer(query);
  }

  // unit_*
  if (data.startsWith('unit_')) {
    const unit = data.split('_')[1];
    await S.Wizard.update(chatId, 'region', { unit });
    await send(chatId, "📍 Which region is the commodity from?");
    return safeAnswer(query);
  }

  // pm_* (payout method)
  if (data.startsWith('pm_')) {
    const method = data.split('_')[1];
    await S.Wizard.update(chatId, 'account', { method });
    await send(chatId, `Enter your ${method.toUpperCase()} account/phone number:`);
    return safeAnswer(query);
  }

  // ecx_*
  if (data === 'ecx_yes' || data === 'ecx_no') {
    const is_ecx = data === 'ecx_yes';
    await S.Wizard.update(chatId, 'confirm', { is_ecx_mandatory: is_ecx });
    const st = await S.Wizard.current(chatId);
    const d = st.data;
    const total = d.price * d.quantity;
    const ecxLine = is_ecx
      ? `🏦 ECX: *Yes* (+${(total * 0.017).toLocaleString()} ETB fee)`
      : `🏦 ECX: *No* (local trade)`;
    await send(chatId,
      `📋 *Confirm your listing*\n\n🌾 ${d.commodity}\n💰 ${d.price.toLocaleString()} ETB / ${d.unit}\n` +
      `📦 ${d.quantity}\n📍 ${d.region}\n${ecxLine}\n\nReply *yes* to publish or *no* to cancel.`);
    return safeAnswer(query);
  }

  // deal_* / nodeal_*
  if (data.startsWith('deal_') || data.startsWith('nodeal_')) {
    const action = data.split('_')[0];
    const negId  = data.split('_')[1];
    const r = action === 'deal'
      ? await S.acceptOffer(bot, negId, chatId)
      : await S.rejectOffer(bot, negId, chatId);
    if (!r.ok) return safeAnswer(query, { text: r.reason || 'Error', show_alert: true });
    try {
      await bot.editMessageText(
        action === 'deal' ? `✅ Deal agreed — ${r.agreement.code}` : `❌ Offer declined`,
        { chat_id: chatId, message_id: query.message.message_id });
    } catch (_) {}
    return safeAnswer(query);
  }

  // offer_*
  if (data.startsWith('offer_')) {
    const listingCode = data.split('_')[1];
    const listing = await Listing.findOne({ where: { code: listingCode } });
    if (!listing) return safeAnswer(query, { text: 'Listing not found', show_alert: true });
    await S.Wizard.start(chatId, 'offer', { listing_code: listingCode });
    await send(chatId,
      `💬 *Make an offer* on *${listing.commodity}*\nListed at ${listing.price.toLocaleString()} ETB / ${listing.unit}\n\nEnter your offer price per unit:`);
    return safeAnswer(query);
  }

  // docapprove_*, docreject_*
  if (data.startsWith('docapprove_')) {
    await S.approveDoc(bot, data.split('_')[1], chatId);
    return safeAnswer(query, { text: 'Approved ✅' });
  }
  if (data.startsWith('docreject_')) {
    await S.rejectDoc(bot, data.split('_')[1], chatId, 'See admin');
    return safeAnswer(query, { text: 'Rejected ❌' });
  }

  // payoutpaid_*, payoutreject_*
  if (data.startsWith('payoutpaid_')) {
    await S.markPayoutPaid(bot, data.split('_')[1], chatId);
    return safeAnswer(query, { text: 'Marked paid ✅' });
  }
  if (data.startsWith('payoutreject_')) {
    await S.rejectPayout(bot, data.split('_')[1], chatId, 'Admin declined');
    return safeAnswer(query, { text: 'Rejected ❌' });
  }

  // cancel_flow
  if (data === 'cancel_flow') {
    await S.Wizard.cancel(chatId);
    await send(chatId, "❌ Cancelled.");
    return safeAnswer(query);
  }

  S.logger.warn('unhandled.callback', { data });
  return safeAnswer(query, { text: 'Not implemented.' });
});

// ==========================================
// DOCUMENT UPLOAD
// ==========================================
bot.on('document', async (msg) => {
  const chatId = String(msg.chat.id);
  const doc = msg.document;
  try {
    const d = await Document.create({
      chat_id: chatId,
      file_id: doc.file_id,
      file_name: doc.file_name || 'document',
      mime_type: doc.mime_type,
      purpose: 'general',
      status: 'pending'
    });
    await send(chatId,
      `✅ Document received: *${d.file_name}*\nPending admin approval.`);
    if (process.env.ADMIN_CHAT_ID) {
      try {
        await bot.forwardMessage(process.env.ADMIN_CHAT_ID, chatId, msg.message_id);
        await bot.sendMessage(process.env.ADMIN_CHAT_ID,
          `📄 New document from \`${chatId}\``,
          { parse_mode: 'Markdown', ...S.keyboard.docReview(d.id) });
      } catch (e) { S.logger.error('forward.admin.failed', { err: e.message }); }
    }
  } catch (e) {
    S.logger.error('document.save.failed', { err: e.message });
    await send(chatId, "❌ Could not save your document. Try again.");
  }
});

// ==========================================
// WEBHOOK
// ==========================================
if (process.env.RENDER_EXTERNAL_URL) {
  const url = `${process.env.RENDER_EXTERNAL_URL}/bot${process.env.AGRI_TOKEN}`;
  bot.setWebHook(url)
    .then(() => S.logger.info('webhook.set', { url }))
    .catch(e => S.logger.error('webhook.error', { err: e.message }));
}

// ==========================================
// BOOT
// ==========================================
app.get('/', (_, res) => res.send('🤖 AgriBridge running'));

bootstrapSchema()
  .then(() => {
    S.startScheduler(bot);
    app.listen(PORT, () => S.logger.info('server.start', { port: PORT }));
  })
  .catch(e => {
    S.logger.error('db.boot.failed', { err: e.message });
    process.exit(1);
  });
