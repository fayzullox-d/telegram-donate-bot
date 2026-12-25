/** @format */

import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { Telegraf, Markup } from "telegraf";
import { Rcon } from "rcon-client";

const {
  BOT_TOKEN,
  ADMIN_ID = "7051395267",
  ADMIN_CONTACT = "@Makhmudov_90",
  CARD_INFO = "Karta ma'lumoti kiritilmagan",
  RCON_HOST = "articraft-uz.play.hosting",
  RCON_PORT = "20810",
  RCON_PASSWORD,
  RCON_UNBAN_CMD = "unban {nick}",
  RCON_RANK_CMD = "lp user {nick} parent add {group}",
  PORT = 3000,
} = process.env;

if (!BOT_TOKEN || !ADMIN_ID) {
  console.error("Xato: BOT_TOKEN yoki ADMIN_ID kiritilmagan.");
  process.exit(1);
}

const adminId = Number(ADMIN_ID);
const DATA_FILE = path.resolve("./data.json");

const PROMO_CODES = {
  ECLIPSIA10: 10000,
  START5: 5000,
  VIP25: 25000,
};

const PRODUCTS = {
  unban: { title: "Unban", price: 5000, group: null },
  helper: { title: "Helper", price: 60000, group: "helper" },
  reklamachi: { title: "Reklamachi", price: 75000, group: "reklamachi" },
  musicant: { title: "Musicant", price: 85000, group: "musicant" },
  streamer: { title: "Streamer", price: 95000, group: "streamer" },
  moder: { title: "Moder", price: 110000, group: "moder" },
  stmoder: { title: "St.Moder", price: 135000, group: "stmoder" },
  adminjon: { title: "Adminjon", price: 160000, group: "adminjon" },
  admin: { title: "Admin", price: 190000, group: "admin" },
  developer: { title: "Developer", price: 230000, group: "developer" },
  asoschi: { title: "Asoschi", price: 265000, group: "asoschi" },
  owner: { title: "Owner", price: 300000, group: "owner" },
};

function buildProductCommand(key, nick) {
  const item = PRODUCTS[key];
  if (!item) return "";
  if (key === "unban") {
    return RCON_UNBAN_CMD.replaceAll("{nick}", nick);
  }
  return RCON_RANK_CMD.replaceAll("{nick}", nick).replaceAll(
    "{group}",
    item.group,
  );
}

function escapeMd(text = "") {
  return String(text).replace(/([_*`\[])/g, "\\$1");
}

function formatSum(amount) {
  const num = Number(amount || 0);
  return `${Math.round(num)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ")} so'm`;
}

function loadStore() {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      return { users: {}, topups: {}, purchases: {}, usedPromos: {} };
    }
    const parsed = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
    return {
      users: parsed.users || {},
      topups: parsed.topups || {},
      purchases: parsed.purchases || {},
      usedPromos: parsed.usedPromos || {},
    };
  } catch (err) {
    console.error("data.json o'qish xatosi:", err.message);
    return { users: {}, topups: {}, purchases: {}, usedPromos: {} };
  }
}

let saveTimer = null;
function saveStore(store, immediate = false) {
  const writeNow = () => {
    try {
      const tmp = `${DATA_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(store, null, 2), "utf8");
      fs.renameSync(tmp, DATA_FILE);
    } catch (err) {
      console.error("data.json saqlash xatosi:", err.message);
    }
  };

  if (immediate) {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = null;
    writeNow();
    return;
  }

  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    writeNow();
  }, 250);
}

const store = loadStore();
const userState = new Map();
const lastHit = new Map();
const bot = new Telegraf(BOT_TOKEN);

function isSpam(userId, ms = 650) {
  const now = Date.now();
  const prev = lastHit.get(userId) || 0;
  lastHit.set(userId, now);
  return now - prev < ms;
}

function ensureUser(ctx) {
  const id = String(ctx.from.id);
  const currentUsername = ctx.from.username ? `@${ctx.from.username}` : null;
  if (!store.users[id]) {
    store.users[id] = {
      balance: 0,
      username: currentUsername,
      firstName: ctx.from.first_name || "Foydalanuvchi",
    };
    saveStore(store);
  } else if (currentUsername && store.users[id].username !== currentUsername) {
    store.users[id].username = currentUsername;
    saveStore(store);
  }
  return store.users[id];
}

function mainMenuKeyboard() {
  return Markup.keyboard([
    ["💰 Balansni ko'rish", "➕ Balans to'ldirish"],
    ["🛒 Sotib olish", "🎁 Promokod"],
    ["🔥 Aksiyalar", "ℹ️ Yordam"],
  ]).resize();
}

function cancelKeyboard() {
  return Markup.keyboard([["⬅️ Bekor qilish"]]).resize();
}

function modesKeyboard() {
  return Markup.keyboard([["Anarxiya 🧨"], ["⬅️ Bekor qilish"]]).resize();
}

function topupMethodKeyboard() {
  return Markup.keyboard([
    ["⚡ Avto to'lov", "👤 Admin orqali"],
    ["⬅️ Bekor qilish"],
  ]).resize();
}

function anarchyShopKeyboard() {
  const rows = [
    [
      Markup.button.callback(
        `Unban — ${formatSum(PRODUCTS.unban.price)}`,
        "buy_unban",
      ),
    ],
  ];

  const roleKeys = Object.keys(PRODUCTS).filter((k) => k !== "unban");
  for (let i = 0; i < roleKeys.length; i += 2) {
    const k1 = roleKeys[i];
    const k2 = roleKeys[i + 1];
    const row = [
      Markup.button.callback(
        `${PRODUCTS[k1].title} — ${formatSum(PRODUCTS[k1].price)}`,
        `buy_${k1}`,
      ),
    ];
    if (k2) {
      row.push(
        Markup.button.callback(
          `${PRODUCTS[k2].title} — ${formatSum(PRODUCTS[k2].price)}`,
          `buy_${k2}`,
        ),
      );
    }
    rows.push(row);
  }
  rows.push([Markup.button.callback("⬅️ Orqaga", "back_modes")]);
  return Markup.inlineKeyboard(rows);
}

async function sendRconCommand(command) {
  if (!RCON_HOST || !RCON_PORT || !RCON_PASSWORD) {
    throw new Error("RCON sozlamalari to'liq emas");
  }
  const rcon = await Rcon.connect({
    host: RCON_HOST,
    port: Number(RCON_PORT),
    password: RCON_PASSWORD,
    timeout: 5000,
  });

  try {
    return await rcon.send(command);
  } finally {
    try {
      await rcon.end();
    } catch {}
  }
}

bot.catch((err, ctx) => {
  console.error(`Telegraf xato (${ctx?.updateType}):`, err?.message || err);
});

bot.start(async (ctx) => {
  try {
    ensureUser(ctx);
    userState.delete(ctx.from.id);
    const name = escapeMd(ctx.from.first_name || "do'stim");
    await ctx.reply(
      `👋 Salom, ${name}!\n\nECLIPSIA donate botiga xush kelibsiz.\nKerakli bo'limni tanlang 👇`,
      { parse_mode: "Markdown", ...mainMenuKeyboard() },
    );
  } catch (err) {
    console.error("/start xato:", err);
  }
});

bot.hears("⬅️ Bekor qilish", async (ctx) => {
  userState.delete(ctx.from.id);
  await ctx.reply("Jarayon bekor qilindi.", mainMenuKeyboard());
});

bot.hears("💰 Balansni ko'rish", async (ctx) => {
  if (isSpam(ctx.from.id)) return;
  try {
    const user = ensureUser(ctx);
    const label = escapeMd(user.username || `ID: ${ctx.from.id}`);
    await ctx.reply(
      `👤 ${label}\n💰 Balansingiz: *${escapeMd(formatSum(user.balance))}*`,
      { parse_mode: "Markdown", ...mainMenuKeyboard() },
    );
  } catch (err) {
    console.error("Balans xato:", err);
  }
});

bot.hears("ℹ️ Yordam", async (ctx) => {
  await ctx.reply(
    "📖 Qo'llanma\n\n" +
      "💰 Balansni ko'rish — joriy hisobingizni tekshiradi\n" +
      "➕ Balans to'ldirish — avto to'lov yoki admin orqali hisobingizga pul qo'shish uchun\n" +
      "🎁 Promokod — balansga bonus qo'shish uchun\n" +
      "🔥 Aksiyalar — sizga mos maxsus bonuslarni ko'rish uchun\n" +
      "🛒 Sotib olish — server ichidagi mahsulotlarni xarid qilish uchun\n\n" +
      `Savol yoki muammo bo'lsa:\n👨‍💻 Admin ${ADMIN_CONTACT}`,
    mainMenuKeyboard(),
  );
});

bot.hears("🔥 Aksiyalar", async (ctx) => {
  await ctx.reply(
    "🔥 Hozir siz uchun aktiv maxsus aksiya yo'q.",
    mainMenuKeyboard(),
  );
});

bot.hears("🎁 Promokod", async (ctx) => {
  ensureUser(ctx);
  userState.set(ctx.from.id, { step: "awaiting_promo" });
  await ctx.reply("🎁 Promokod\n\nPromokodni kiriting:", cancelKeyboard());
});

bot.hears("➕ Balans to'ldirish", async (ctx) => {
  ensureUser(ctx);
  userState.set(ctx.from.id, { step: "awaiting_topup_method" });
  await ctx.reply(
    "💳 Balansni to'ldirish\n\nTo'lov usulini tanlang:",
    topupMethodKeyboard(),
  );
});

bot.hears(["⚡ Avto to'lov", "👤 Admin orqali"], async (ctx) => {
  const state = userState.get(ctx.from.id);
  const method = ctx.message.text.includes("Avto")
    ? "Avto to'lov"
    : "Admin orqali";
  if (!state || state.step !== "awaiting_topup_method") {
    return ctx.reply(
      "Avval '➕ Balans to'ldirish' ni bosing.",
      mainMenuKeyboard(),
    );
  }

  userState.set(ctx.from.id, { step: "awaiting_topup_amount", method });
  await ctx.reply(
    `Usul: *${escapeMd(method)}*\n\nTo'ldirmoqchi bo'lgan summani kiriting (masalan: \`50000\`, kamida 5 000 so'm):`,
    { parse_mode: "Markdown", ...cancelKeyboard() },
  );
});

bot.hears("🛒 Sotib olish", async (ctx) => {
  if (isSpam(ctx.from.id)) return;
  ensureUser(ctx);
  userState.set(ctx.from.id, { step: "awaiting_mode" });
  await ctx.reply("🎮 Rejimni tanlang:", modesKeyboard());
});

bot.hears("Anarxiya 🧨", async (ctx) => {
  userState.delete(ctx.from.id);
  await ctx.reply("🧨 *Anarxiya* — Unban va rollarni tanlang:", {
    parse_mode: "Markdown",
    ...anarchyShopKeyboard(),
  });
});

bot.action("back_modes", async (ctx) => {
  await ctx.answerCbQuery().catch(() => {});
  await ctx.editMessageText("🎮 Rejimni tanlang:").catch(() => {});
});

const buyRegex = new RegExp(`^buy_(${Object.keys(PRODUCTS).join("|")})$`);

bot.action(buyRegex, async (ctx) => {
  const key = ctx.match[1];
  const item = PRODUCTS[key];
  const user = ensureUser(ctx);

  if (user.balance < item.price) {
    await ctx
      .answerCbQuery("Balans yetarli emas!", { show_alert: true })
      .catch(() => {});
    return ctx.reply(
      `❌ Balansingiz yetarli emas.\n` +
        `Kerak: *${escapeMd(formatSum(item.price))}* (${escapeMd(item.title)})\n` +
        `Sizda: *${escapeMd(formatSum(user.balance))}*\n\n` +
        `Avval *➕ Balans to'ldirish* orqali hisobingizni to'ldiring.`,
      { parse_mode: "Markdown", ...mainMenuKeyboard() },
    );
  }

  userState.set(ctx.from.id, { step: "awaiting_buy_nick", productKey: key });
  await ctx.answerCbQuery().catch(() => {});
  return ctx.reply(
    `Tanlandi: *${escapeMd(item.title)}* (${escapeMd(formatSum(item.price))})\nMinecraft nikingizni yozing (masalan: \`_makhmudov\`):`,
    { parse_mode: "Markdown", ...cancelKeyboard() },
  );
});

bot.on("text", async (ctx) => {
  const text = ctx.text.trim();
  if (text.startsWith("/")) return;

  const state = userState.get(ctx.from.id);
  if (!state) return;

  const user = ensureUser(ctx);

  if (state.step === "awaiting_promo") {
    const code = text.toUpperCase();
    const reward = PROMO_CODES[code];
    const usedByUser = store.usedPromos[String(ctx.from.id)] || [];

    if (!reward) {
      return ctx.reply(
        "❌ Promokod noto'g'ri yoki muddati tugagan. Qayta kiriting yoki '⬅️ Bekor qilish' bosing.",
        cancelKeyboard(),
      );
    }

    if (usedByUser.includes(code)) {
      return ctx.reply(
        "❌ Siz bu promokodni allaqachon ishlatgansiz.",
        mainMenuKeyboard(),
      );
    }

    user.balance = Number(user.balance || 0) + reward;
    store.usedPromos[String(ctx.from.id)] = [...usedByUser, code];
    saveStore(store, true);
    userState.delete(ctx.from.id);

    return ctx.reply(
      `✅ Promokod qabul qilindi! Balansingizga *+${escapeMd(formatSum(reward))}* qo'shildi.\n💰 Joriy balans: *${escapeMd(formatSum(user.balance))}*`,
      { parse_mode: "Markdown", ...mainMenuKeyboard() },
    );
  }

  if (state.step === "awaiting_topup_amount") {
    const amount = Number(text.replace(/\s+/g, ""));
    if (!Number.isFinite(amount) || amount < 5000 || amount > 10000000) {
      return ctx.reply(
        "❌ Noto'g'ri summa. 5 000 dan 10 000 000 so'mgacha raqam kiriting.",
        cancelKeyboard(),
      );
    }

    userState.set(ctx.from.id, {
      step: "awaiting_topup_nick",
      method: state.method,
      amount,
    });

    return ctx.reply(
      `Summa: *${escapeMd(formatSum(amount))}*\nMinecraft nikingizni kiriting:`,
      { parse_mode: "Markdown", ...cancelKeyboard() },
    );
  }

  if (state.step === "awaiting_topup_nick") {
    if (!/^[a-zA-Z0-9_]{3,16}$/.test(text)) {
      return ctx.reply(
        "❌ Noto'g'ri nik. Faqat lotin harflari, raqam va `_` (3–16 belgi) kiriting.",
        cancelKeyboard(),
      );
    }

    userState.set(ctx.from.id, {
      step: "awaiting_topup_receipt",
      method: state.method,
      amount: state.amount,
      nick: text,
    });

    return ctx.reply(
      `💳 *Balans to'ldirish*\n` +
        `Usul: ${escapeMd(state.method)}\n` +
        `Summa: *${escapeMd(formatSum(state.amount))}*\n` +
        `Nik: *${escapeMd(text)}*\n\n` +
        `Karta / rekvizit:\n\`${escapeMd(CARD_INFO)}\`\n\n` +
        `To'lov qilgach, chek rasmini yuboring.`,
      { parse_mode: "Markdown", ...cancelKeyboard() },
    );
  }

  if (state.step === "awaiting_buy_nick") {
    if (!/^[a-zA-Z0-9_]{3,16}$/.test(text)) {
      return ctx.reply(
        "❌ Noto'g'ri nik. Faqat lotin harflari, raqam va `_` (3–16 belgi) kiriting.",
        cancelKeyboard(),
      );
    }

    const item = PRODUCTS[state.productKey];
    if (!item || user.balance < item.price) {
      userState.delete(ctx.from.id);
      return ctx.reply("❌ Balans yetarli emas.", mainMenuKeyboard());
    }

    const orderId = `p_${ctx.from.id}_${Date.now()}`;
    user.balance = Number(user.balance || 0) - item.price;

    store.purchases[orderId] = {
      userId: ctx.from.id,
      username: user.username || "yo'q",
      nick: text,
      productKey: state.productKey,
      amount: item.price,
      status: "pending",
      createdAt: new Date().toISOString(),
    };
    saveStore(store, true);
    userState.delete(ctx.from.id);

    const command = buildProductCommand(state.productKey, text);
    try {
      const resp = await sendRconCommand(command);
      store.purchases[orderId].status = "delivered";
      store.purchases[orderId].deliveredAt = new Date().toISOString();
      saveStore(store, true);

      await ctx.telegram.sendMessage(
        adminId,
        `✅ *Xarid bajarildi (RCON)*\n` +
          `ID: \`${ctx.from.id}\`\n` +
          `User: ${escapeMd(user.username || "yo'q")}\n` +
          `Nik: *${escapeMd(text)}*\n` +
          `Mahsulot: *${escapeMd(item.title)}* (${escapeMd(formatSum(item.price))})\n` +
          `RCON: \`${escapeMd(resp || "OK")}\``,
        { parse_mode: "Markdown" },
      );

      return ctx.reply(
        `🎉 Tabriklaymiz! *${escapeMd(item.title)}* *${escapeMd(text)}* nikiga berildi.\n💰 Qolgan balans: *${escapeMd(formatSum(user.balance))}*`,
        { parse_mode: "Markdown", ...mainMenuKeyboard() },
      );
    } catch (err) {
      console.error("RCON xatosi:", err?.message || err);
      await ctx.telegram.sendMessage(
        adminId,
        `⚠️ *Xarid RCON kutmoqda*\n` +
          `Buyurtma: \`${orderId}\`\n` +
          `ID: \`${ctx.from.id}\`\n` +
          `User: ${escapeMd(user.username || "yo'q")}\n` +
          `Nik: *${escapeMd(text)}*\n` +
          `Mahsulot: *${escapeMd(item.title)}* (${escapeMd(formatSum(item.price))})\n` +
          `Buyruq: \`${escapeMd(command)}\``,
        {
          parse_mode: "Markdown",
          ...Markup.inlineKeyboard([
            [
              Markup.button.callback("Tasdiqlash", `p_ok_${orderId}`),
              Markup.button.callback("Rad etish", `p_no_${orderId}`),
            ],
          ]),
        },
      );

      return ctx.reply(
        `⏳ To'lov balansdan yechildi (*${escapeMd(formatSum(item.price))}*). Server bilan RCON aloqasi tekshirilmoqda, admin tez orada faollashtiradi.`,
        { parse_mode: "Markdown", ...mainMenuKeyboard() },
      );
    }
  }
});

bot.on("photo", async (ctx) => {
  const state = userState.get(ctx.from.id);
  if (!state || state.step !== "awaiting_topup_receipt") {
    return ctx.reply(
      "Avval '➕ Balans to'ldirish' orqali summa va nik kiriting.",
      mainMenuKeyboard(),
    );
  }

  const user = ensureUser(ctx);
  const topupId = `t_${ctx.from.id}_${Date.now()}`;
  const photo = ctx.message.photo.at(-1);

  store.topups[topupId] = {
    userId: ctx.from.id,
    username: user.username || "yo'q",
    nick: state.nick,
    method: state.method,
    amount: state.amount,
    status: "pending",
    createdAt: new Date().toISOString(),
  };
  saveStore(store, true);
  userState.delete(ctx.from.id);

  await ctx.telegram.sendPhoto(adminId, photo.file_id, {
    caption:
      `💳 Yangi balans to'ldirish\n` +
      `ID: ${ctx.from.id}\n` +
      `User: ${ctx.from.first_name || ""} (${user.username || "yo'q"})\n` +
      `Nik: ${state.nick}\n` +
      `Usul: ${state.method}\n` +
      `Summa: ${formatSum(state.amount)}`,
    ...Markup.inlineKeyboard([
      [
        Markup.button.callback("Tasdiqlash", `t_ok_${topupId}`),
        Markup.button.callback("Rad etish", `t_no_${topupId}`),
      ],
    ]),
  });

  return ctx.reply(
    "✅ Chek adminga yuborildi. Tasdiqlanishini kuting.",
    mainMenuKeyboard(),
  );
});

bot.action(/^t_ok_(.+)$/, async (ctx) => {
  if (ctx.from.id !== adminId) {
    return ctx.answerCbQuery("Ruxsat yo'q", { show_alert: true });
  }
  const topupId = ctx.match[1];
  const topup = store.topups[topupId];
  if (!topup || topup.status !== "pending") {
    return ctx
      .answerCbQuery("So'rov topilmadi yoki yopilgan", { show_alert: true })
      .catch(() => {});
  }

  const targetUser = store.users[String(topup.userId)] || { balance: 0 };
  targetUser.balance = Number(targetUser.balance || 0) + Number(topup.amount);
  store.users[String(topup.userId)] = targetUser;
  topup.status = "approved";
  topup.approvedAt = new Date().toISOString();
  saveStore(store, true);

  await ctx
    .editMessageCaption(
      `${ctx.callbackQuery.message.caption}\n\n✅ HOLAT: TASDIQLANDI`,
    )
    .catch(() => {});
  await ctx.telegram
    .sendMessage(
      topup.userId,
      `✅ Balansingiz *+${escapeMd(formatSum(topup.amount))}* ga to'ldirildi!\n💰 Joriy balans: *${escapeMd(formatSum(targetUser.balance))}*`,
      { parse_mode: "Markdown" },
    )
    .catch(() => {});
  return ctx.answerCbQuery("Balans qo'shildi!").catch(() => {});
});

bot.action(/^t_no_(.+)$/, async (ctx) => {
  if (ctx.from.id !== adminId) {
    return ctx.answerCbQuery("Ruxsat yo'q", { show_alert: true });
  }
  const topupId = ctx.match[1];
  const topup = store.topups[topupId];
  if (!topup || topup.status !== "pending") {
    return ctx
      .answerCbQuery("So'rov topilmadi yoki yopilgan", { show_alert: true })
      .catch(() => {});
  }

  topup.status = "rejected";
  saveStore(store, true);

  await ctx
    .editMessageCaption(
      `${ctx.callbackQuery.message.caption}\n\n❌ HOLAT: RAD ETILDI`,
    )
    .catch(() => {});
  await ctx.telegram
    .sendMessage(topup.userId, "❌ Balans to'ldirish so'rovi rad etildi.")
    .catch(() => {});
  return ctx.answerCbQuery("Rad etildi").catch(() => {});
});

bot.action(/^p_ok_(.+)$/, async (ctx) => {
  if (ctx.from.id !== adminId) {
    return ctx.answerCbQuery("Ruxsat yo'q", { show_alert: true });
  }
  const orderId = ctx.match[1];
  const order = store.purchases[orderId];
  if (!order || order.status !== "pending") {
    return ctx
      .answerCbQuery("Buyurtma topilmadi yoki yopilgan", { show_alert: true })
      .catch(() => {});
  }

  const item = PRODUCTS[order.productKey];
  const command = buildProductCommand(order.productKey, order.nick);
  try {
    const resp = await sendRconCommand(command);
    order.status = "delivered";
    saveStore(store, true);

    await ctx
      .editMessageText(
        `${ctx.callbackQuery.message.text}\n\n✅ RCON YUBORILDI: ${resp || "OK"}`,
      )
      .catch(() => {});
    await ctx.telegram
      .sendMessage(
        order.userId,
        `✅ *${escapeMd(item.title)}* *${escapeMd(order.nick)}* nikiga faollashtirildi!`,
        { parse_mode: "Markdown" },
      )
      .catch(() => {});
    return ctx.answerCbQuery("Berildi!").catch(() => {});
  } catch (err) {
    console.error("RCON retry xatosi:", err?.message || err);
    return ctx
      .answerCbQuery("RCON hali ham ulanmadi", { show_alert: true })
      .catch(() => {});
  }
});

bot.action(/^p_no_(.+)$/, async (ctx) => {
  if (ctx.from.id !== adminId) {
    return ctx.answerCbQuery("Ruxsat yo'q", { show_alert: true });
  }
  const orderId = ctx.match[1];
  const order = store.purchases[orderId];
  if (!order || order.status !== "pending") {
    return ctx
      .answerCbQuery("Buyurtma topilmadi yoki yopilgan", { show_alert: true })
      .catch(() => {});
  }

  const targetUser = store.users[String(order.userId)] || { balance: 0 };
  targetUser.balance = Number(targetUser.balance || 0) + Number(order.amount);
  store.users[String(order.userId)] = targetUser;
  order.status = "refunded";
  saveStore(store, true);

  await ctx
    .editMessageText(
      `${ctx.callbackQuery.message.text}\n\n↩️ RAD ETILDI VA BALANS QAYTARILDI`,
    )
    .catch(() => {});
  await ctx.telegram
    .sendMessage(
      order.userId,
      `↩️ Xarid bekor qilindi, *${escapeMd(formatSum(order.amount))}* balansingizga qaytarildi.`,
      { parse_mode: "Markdown" },
    )
    .catch(() => {});
  return ctx.answerCbQuery("Qaytarildi").catch(() => {});
});

process.on("unhandledRejection", (err) => {
  console.error("Unhandled Rejection:", err);
});

process.on("uncaughtException", (err) => {
  console.error("Uncaught Exception:", err);
});

http
  .createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end("OK");
  })
  .listen(Number(PORT), () => {
    console.log(`HTTP ping server :${PORT}`);
  });

bot
  .launch({ dropPendingUpdates: true })
  .then(() => console.log("ECLIPSIA bot ishga tushdi."))
  .catch((err) => console.error("Launch xato:", err));

process.once("SIGINT", () => bot.stop("SIGINT"));
process.once("SIGTERM", () => bot.stop("SIGTERM"));
