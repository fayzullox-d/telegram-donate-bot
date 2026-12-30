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
  ADMIN_CONTACT = "@Makhmudovv_90",
  CARD_INFO = "Karta ma'lumoti kiritilmagan",
  RCON_ENABLED = "true",
  RCON_HOST = "62.141.62.27",
  RCON_PORT = "2404",
  RCON_PASSWORD = "",
  RCON_RETRIES = "2",
  RCON_TOKEN_CMD = "points give {nick} {amount}",
  RCON_CASE_CMD = "articases givekey {nick} donate {amount}",
  RCON_UNBAN_CMD = "unban {nick}",
  RCON_RANK_PERM_CMD = "lp user {nick} parent add {group}",
  RCON_RANK_TEMP_CMD = "lp user {nick} parent addtemp {group} 30d",
  PORT = "3000",
} = process.env;

if (!BOT_TOKEN) {
  console.error("FATAL: BOT_TOKEN kiritilmagan.");
  process.exit(1);
}

const ADMIN_IDS = new Set(
  String(ADMIN_ID)
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n > 0),
);

if (ADMIN_IDS.size === 0) {
  console.error("FATAL: ADMIN_ID noto'g'ri.");
  process.exit(1);
}

const PRIMARY_ADMIN_ID = [...ADMIN_IDS][0];
const DATA_FILE = path.resolve("./data.json");
const NICK_REGEX = /^[a-zA-Z0-9_]{3,16}$/;

const PROMO_CODES = {
  ECLIPSIA10: 10000,
  START5: 5000,
  VIP25: 25000,
};

// Asl 9 ta rank (60 000 so'mdan 300 000 so'mgacha)
const RANKS = [
  {
    key: "owner",
    title: "Owner",
    group: "owner",
    permPrice: 300000,
    tempPrice: 185000,
  },
  {
    key: "asoschi",
    title: "Asoschi",
    group: "asoschi",
    permPrice: 265000,
    tempPrice: 165000,
  },
  {
    key: "admin",
    title: "Admin",
    group: "admin",
    permPrice: 225000,
    tempPrice: 140000,
  },
  {
    key: "stmoder",
    title: "St.Moder",
    group: "stmoder",
    permPrice: 190000,
    tempPrice: 120000,
  },
  {
    key: "moder",
    title: "Moder",
    group: "moder",
    permPrice: 155000,
    tempPrice: 95000,
  },
  {
    key: "media",
    title: "Media",
    group: "media",
    permPrice: 125000,
    tempPrice: 78000,
  },
  {
    key: "streamer",
    title: "Streamer",
    group: "streamer",
    permPrice: 100000,
    tempPrice: 62000,
  },
  {
    key: "reklamachi",
    title: "Reklamachi",
    group: "reklamachi",
    permPrice: 80000,
    tempPrice: 50000,
  },
  {
    key: "helper",
    title: "Helper",
    group: "helper",
    permPrice: 60000,
    tempPrice: 38000,
  },
];

const TOKEN_PACKAGES = [
  {
    key: "token_1k",
    label: "1.000🌑 — 1000 so'm",
    title: "1.000 Token",
    price: 1000,
    amount: 1000,
  },
  {
    key: "token_5k",
    label: "5.000🌑 — 5000 so'm",
    title: "5.000 Token",
    price: 5000,
    amount: 5000,
  },
  {
    key: "token_10k",
    label: "10.000🌑 — 10000 so'm",
    title: "10.000 Token",
    price: 10000,
    amount: 10000,
  },
  {
    key: "token_60k",
    label: "60.000🌑 — 50000 so'm",
    title: "60.000 Token",
    price: 50000,
    amount: 60000,
  },
  {
    key: "token_15k",
    label: "15.000🌑 — 15000 so'm",
    title: "15.000 Token",
    price: 15000,
    amount: 15000,
  },
  {
    key: "token_20k",
    label: "20.000🌑 — 20000 so'm",
    title: "20.000 Token",
    price: 20000,
    amount: 20000,
  },
  {
    key: "token_120k",
    label: "120.000🌑 — 100000 so'm",
    title: "120.000 Token",
    price: 100000,
    amount: 120000,
  },
];

const CASE_PACKAGES = [
  {
    key: "case_1",
    label: "Donat case 1x📦 — 9700 so'm",
    title: "Donat case 1x",
    price: 9700,
    amount: 1,
  },
  {
    key: "case_2",
    label: "Donat case 2x📦 — 17000 so'm",
    title: "Donat case 2x",
    price: 17000,
    amount: 2,
  },
  {
    key: "case_3",
    label: "Donat case 3x📦 — 25350 so'm",
    title: "Donat case 3x",
    price: 25350,
    amount: 3,
  },
];

const ITEMS = {
  unban: {
    title: "Unban",
    price: 5000,
    kind: "unban",
    amount: 1,
  },
};

for (const t of TOKEN_PACKAGES) {
  ITEMS[t.key] = {
    title: t.title,
    price: t.price,
    kind: "token",
    amount: t.amount,
  };
}
for (const c of CASE_PACKAGES) {
  ITEMS[c.key] = {
    title: c.title,
    price: c.price,
    kind: "case",
    amount: c.amount,
  };
}
for (const r of RANKS) {
  ITEMS[`perm_${r.key}`] = {
    title: `${r.title} (Butun umrga)`,
    price: r.permPrice,
    kind: "rank_perm",
    group: r.group,
  };
  ITEMS[`temp_${r.key}`] = {
    title: `${r.title} (30 kunga)`,
    price: r.tempPrice,
    kind: "rank_temp",
    group: r.group,
  };
}

function isAdmin(userId) {
  return ADMIN_IDS.has(Number(userId));
}

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function formatSum(amount) {
  const num = Math.max(0, Math.round(Number(amount) || 0));
  return `${num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ")} so'm`;
}

function buildCommand(itemKey, nick) {
  const item = ITEMS[itemKey];
  if (!item) return "";
  if (item.kind === "token") {
    return RCON_TOKEN_CMD.replaceAll("{nick}", nick)
      .replaceAll("{amount}", String(item.amount))
      .trim();
  }
  if (item.kind === "case") {
    return RCON_CASE_CMD.replaceAll("{nick}", nick)
      .replaceAll("{amount}", String(item.amount))
      .trim();
  }
  if (item.kind === "unban") {
    return RCON_UNBAN_CMD.replaceAll("{nick}", nick).trim();
  }
  if (item.kind === "rank_perm") {
    return RCON_RANK_PERM_CMD.replaceAll("{nick}", nick)
      .replaceAll("{group}", item.group)
      .trim();
  }
  if (item.kind === "rank_temp") {
    return RCON_RANK_TEMP_CMD.replaceAll("{nick}", nick)
      .replaceAll("{group}", item.group)
      .trim();
  }
  return "";
}

function loadStore() {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      return { users: {}, topups: {}, purchases: {}, usedPromos: {} };
    }
    const raw = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
    return {
      users: raw.users && typeof raw.users === "object" ? raw.users : {},
      topups: raw.topups && typeof raw.topups === "object" ? raw.topups : {},
      purchases:
        raw.purchases && typeof raw.purchases === "object" ? raw.purchases : {},
      usedPromos:
        raw.usedPromos && typeof raw.usedPromos === "object"
          ? raw.usedPromos
          : {},
    };
  } catch (err) {
    console.error("Store load error:", err.message);
    return { users: {}, topups: {}, purchases: {}, usedPromos: {} };
  }
}

let writeQueue = Promise.resolve();
function saveStore(data) {
  const snapshot = JSON.stringify(data, null, 2);
  writeQueue = writeQueue
    .then(async () => {
      const tmp = `${DATA_FILE}.${process.pid}.tmp`;
      await fs.promises.writeFile(tmp, snapshot, "utf8");
      await fs.promises.rename(tmp, DATA_FILE);
    })
    .catch((err) => {
      console.error("Store save error:", err.message);
    });
  return writeQueue;
}

const store = loadStore();
const userState = new Map();
const locks = new Map();

function runLock(key, fn) {
  const k = String(key);
  const prev = locks.get(k) || Promise.resolve();
  const next = prev.then(fn, fn);
  locks.set(
    k,
    next.catch(() => {}),
  );
  return next;
}

function ensureUser(from) {
  const id = String(from.id);
  const username = from.username ? `@${from.username}` : null;
  const firstName = from.first_name || "Foydalanuvchi";

  if (!store.users[id]) {
    store.users[id] = { balance: 0, username, firstName };
    saveStore(store);
  } else {
    let changed = false;
    if (username && store.users[id].username !== username) {
      store.users[id].username = username;
      changed = true;
    }
    if (firstName && store.users[id].firstName !== firstName) {
      store.users[id].firstName = firstName;
      changed = true;
    }
    if (changed) saveStore(store);
  }
  return store.users[id];
}

function mainMenu() {
  return Markup.keyboard([
    ["💰 Balansni ko'rish", "➕ Balans to'ldirish"],
    ["🛒 Sotib olish", "🎁 Promokod"],
    ["🔥 Aksiyalar", "ℹ️ Yordam"],
  ]).resize();
}

function cancelMenu() {
  return Markup.keyboard([["⬅️ Bekor qilish"]]).resize();
}

function modesMenu() {
  return Markup.keyboard([["Anarxiya 🧨"], ["⬅️ Bekor qilish"]]).resize();
}

function anarchyMenu() {
  return Markup.keyboard([
    ["Tokenlar🌑", "Unban🔓"],
    ["Rank 30 kunga✨", "Rank butun umrga✨"],
    ["Donat case📦", "⬅️ Bekor qilish"],
  ]).resize();
}

function topupMethodMenu() {
  return Markup.keyboard([
    ["⚡ Avto to'lov", "👤 Admin orqali"],
    ["⬅️ Bekor qilish"],
  ]).resize();
}

function tokensKeyboard() {
  const rows = [];
  for (let i = 0; i < TOKEN_PACKAGES.length; i += 2) {
    const a = TOKEN_PACKAGES[i];
    const b = TOKEN_PACKAGES[i + 1];
    const row = [Markup.button.callback(a.label, `buy_${a.key}`)];
    if (b) row.push(Markup.button.callback(b.label, `buy_${b.key}`));
    rows.push(row);
  }
  rows.push([Markup.button.callback("⬅️ Bekor qilish", "cancel_shop")]);
  return Markup.inlineKeyboard(rows);
}

function casesKeyboard() {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback(
        CASE_PACKAGES[0].label,
        `buy_${CASE_PACKAGES[0].key}`,
      ),
      Markup.button.callback(
        CASE_PACKAGES[1].label,
        `buy_${CASE_PACKAGES[1].key}`,
      ),
    ],
    [
      Markup.button.callback(
        CASE_PACKAGES[2].label,
        `buy_${CASE_PACKAGES[2].key}`,
      ),
    ],
    [Markup.button.callback("⬅️ Bekor qilish", "cancel_shop")],
  ]);
}

function ranksKeyboard(mode) {
  const prefix = mode === "temp" ? "temp_" : "perm_";
  const rows = [];
  for (let i = 0; i < RANKS.length; i += 2) {
    const r1 = RANKS[i];
    const r2 = RANKS[i + 1];
    const k1 = `${prefix}${r1.key}`;
    const row = [
      Markup.button.callback(
        `${r1.title} — ${ITEMS[k1].price} so'm`,
        `buy_${k1}`,
      ),
    ];
    if (r2) {
      const k2 = `${prefix}${r2.key}`;
      row.push(
        Markup.button.callback(
          `${r2.title} — ${ITEMS[k2].price} so'm`,
          `buy_${k2}`,
        ),
      );
    }
    rows.push(row);
  }
  rows.push([Markup.button.callback("⬅️ Bekor qilish", "cancel_shop")]);
  return Markup.inlineKeyboard(rows);
}

async function sendRconOnce(command) {
  const port = Number(RCON_PORT);
  if (!RCON_HOST || !Number.isFinite(port) || port <= 0 || !RCON_PASSWORD) {
    throw new Error("RCON host, port yoki password sozlanmagan");
  }

  const connectPromise = Rcon.connect({
    host: RCON_HOST,
    port,
    password: RCON_PASSWORD,
    timeout: 5000,
  });

  const timeoutPromise = new Promise((_, reject) =>
    setTimeout(() => reject(new Error("RCON connect timeout")), 7000),
  );

  const rcon = await Promise.race([connectPromise, timeoutPromise]);
  try {
    return await rcon.send(command);
  } finally {
    await rcon.end().catch(() => {});
  }
}

async function sendRconCommand(command) {
  if (String(RCON_ENABLED).toLowerCase() === "false") {
    return "MANUAL";
  }
  const retries = Math.max(1, Number(RCON_RETRIES) || 1);
  let lastErr = null;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return (await sendRconOnce(command)) || "OK";
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 400));
      }
    }
  }
  throw lastErr || new Error("RCON ulanmadi");
}

async function notifyAdmins(telegram, text, extra = {}) {
  for (const id of ADMIN_IDS) {
    await telegram.sendMessage(id, text, extra).catch((err) => {
      console.error(`Admin notify error (${id}):`, err.message);
    });
  }
}

async function notifyAdminsPhoto(telegram, fileId, extra = {}) {
  for (const id of ADMIN_IDS) {
    await telegram.sendPhoto(id, fileId, extra).catch((err) => {
      console.error(`Admin photo error (${id}):`, err.message);
    });
  }
}

const bot = new Telegraf(BOT_TOKEN, { handlerTimeout: 15000 });

bot.catch((err, ctx) => {
  console.error(
    `Bot error [${ctx?.updateType || "unknown"}]:`,
    err?.message || err,
  );
});

bot.start(async (ctx) => {
  await runLock(`u_${ctx.from.id}`, async () => {
    ensureUser(ctx.from);
    userState.delete(ctx.from.id);
    await ctx.reply(
      `👋 Salom, <b>${escapeHtml(ctx.from.first_name || "do'stim")}</b>!\n\n` +
        `ECLIPSIA donate botiga xush kelibsiz.\nKerakli bo'limni tanlang 👇`,
      { parse_mode: "HTML", ...mainMenu() },
    );
  });
});

bot.hears("⬅️ Bekor qilish", async (ctx) => {
  userState.delete(ctx.from.id);
  await ctx.reply("Jarayon bekor qilindi.", mainMenu());
});

bot.action("cancel_shop", async (ctx) => {
  userState.delete(ctx.from.id);
  await ctx.answerCbQuery().catch(() => {});
  await ctx.editMessageText("Jarayon bekor qilindi.").catch(() => {});
  await ctx.reply("Asosiy menyu:", mainMenu());
});

bot.hears("💰 Balansni ko'rish", async (ctx) => {
  await runLock(`u_${ctx.from.id}`, async () => {
    const user = ensureUser(ctx.from);
    const label = user.username || `ID: ${ctx.from.id}`;
    await ctx.reply(
      `👤 ${escapeHtml(label)}\n💰 Balansingiz: <b>${escapeHtml(formatSum(user.balance))}</b>`,
      { parse_mode: "HTML", ...mainMenu() },
    );
  });
});

bot.hears("ℹ️ Yordam", async (ctx) => {
  await ctx.reply(
    "📖 Qo'llanma\n\n" +
      "💰 Balansni ko'rish — joriy hisobingizni tekshiradi\n" +
      "➕ Balans to'ldirish — chek yuborib, admin tasdig'i bilan balansni to'ldirish\n" +
      "🎁 Promokod — balansga bonus qo'shish uchun\n" +
      "🔥 Aksiyalar — sizga mos maxsus bonuslarni ko'rish uchun\n" +
      "🛒 Sotib olish — server ichidagi mahsulotlarni avtomatik xarid qilish uchun\n\n" +
      `Savol yoki muammo bo'lsa:\n👨‍💻 Admin ${escapeHtml(ADMIN_CONTACT)}`,
    { parse_mode: "HTML", ...mainMenu() },
  );
});

bot.hears("🔥 Aksiyalar", async (ctx) => {
  await ctx.reply("🔥 Hozir siz uchun aktiv maxsus aksiya yo'q.", mainMenu());
});

bot.hears("🎁 Promokod", async (ctx) => {
  ensureUser(ctx.from);
  userState.set(ctx.from.id, { step: "awaiting_promo" });
  await ctx.reply("🎁 Promokod\n\nPromokodni kiriting:", cancelMenu());
});

bot.hears("➕ Balans to'ldirish", async (ctx) => {
  ensureUser(ctx.from);
  userState.set(ctx.from.id, { step: "awaiting_topup_method" });
  await ctx.reply(
    "💳 Balansni to'ldirish\n\nTo'lov usulini tanlang:",
    topupMethodMenu(),
  );
});

bot.hears(["⚡ Avto to'lov", "👤 Admin orqali"], async (ctx) => {
  const state = userState.get(ctx.from.id);
  if (!state || state.step !== "awaiting_topup_method") {
    return ctx.reply("Avval '➕ Balans to'ldirish' ni bosing.", mainMenu());
  }
  const method = ctx.message.text.includes("Avto")
    ? "Avto to'lov"
    : "Admin orqali";
  userState.set(ctx.from.id, { step: "awaiting_topup_amount", method });
  return ctx.reply(
    `Usul: <b>${escapeHtml(method)}</b>\n\n` +
      `To'ldirmoqchi bo'lgan summani kiriting (masalan: <code>50000</code>, kamida 5 000 so'm):`,
    { parse_mode: "HTML", ...cancelMenu() },
  );
});

bot.hears("🛒 Sotib olish", async (ctx) => {
  ensureUser(ctx.from);
  userState.set(ctx.from.id, { step: "awaiting_mode" });
  await ctx.reply("🎮 Rejimni tanlang:", modesMenu());
});

bot.hears("Anarxiya 🧨", async (ctx) => {
  ensureUser(ctx.from);
  userState.set(ctx.from.id, { step: "anarchy_menu" });
  await ctx.reply("🧨 <b>Anarxiya</b> bo'limini tanlang:", {
    parse_mode: "HTML",
    ...anarchyMenu(),
  });
});

bot.hears("Tokenlar🌑", async (ctx) => {
  await ctx.reply("🎯 Mahsulotni tanlang:", tokensKeyboard());
});

bot.hears("Unban🔓", async (ctx) => {
  await ctx.reply(
    "🎯 Mahsulotni tanlang:",
    Markup.inlineKeyboard([
      [
        Markup.button.callback(
          `Unban🔓 — ${ITEMS.unban.price} so'm`,
          "buy_unban",
        ),
      ],
      [Markup.button.callback("⬅️ Bekor qilish", "cancel_shop")],
    ]),
  );
});

bot.hears("Rank 30 kunga✨", async (ctx) => {
  await ctx.reply("🎯 Mahsulotni tanlang:", ranksKeyboard("temp"));
});

bot.hears("Rank butun umrga✨", async (ctx) => {
  await ctx.reply("🎯 Mahsulotni tanlang:", ranksKeyboard("perm"));
});

bot.hears("Donat case📦", async (ctx) => {
  await ctx.reply("🎯 Mahsulotni tanlang:", casesKeyboard());
});

const buyPattern = new RegExp(`^buy_(${Object.keys(ITEMS).join("|")})$`);

bot.action(buyPattern, async (ctx) => {
  const key = ctx.match[1];
  const item = ITEMS[key];
  await runLock(`u_${ctx.from.id}`, async () => {
    const user = ensureUser(ctx.from);
    if (Number(user.balance || 0) < item.price) {
      await ctx
        .answerCbQuery("Balans yetarli emas!", { show_alert: true })
        .catch(() => {});
      return ctx.reply(
        `❌ Balansingiz yetarli emas.\n` +
          `Kerak: <b>${escapeHtml(formatSum(item.price))}</b> (${escapeHtml(item.title)})\n` +
          `Sizda: <b>${escapeHtml(formatSum(user.balance))}</b>\n\n` +
          `Avval <b>➕ Balans to'ldirish</b> orqali hisobingizni to'ldiring.`,
        { parse_mode: "HTML", ...mainMenu() },
      );
    }

    userState.set(ctx.from.id, { step: "awaiting_buy_nick", itemKey: key });
    await ctx.answerCbQuery().catch(() => {});
    return ctx.reply(
      `Tanlandi: <b>${escapeHtml(item.title)}</b> (${escapeHtml(formatSum(item.price))})\n` +
        `Minecraft nikingizni yozing (masalan: <code>_makhmudov</code>):`,
      { parse_mode: "HTML", ...cancelMenu() },
    );
  });
});

bot.on("text", async (ctx) => {
  const text = ctx.text.trim();
  if (text.startsWith("/")) return;

  const state = userState.get(ctx.from.id);
  if (!state) return;

  await runLock(`u_${ctx.from.id}`, async () => {
    const user = ensureUser(ctx.from);
    const uid = String(ctx.from.id);

    if (state.step === "awaiting_promo") {
      const code = text.toUpperCase();
      const reward = PROMO_CODES[code];
      const used = store.usedPromos[uid] || [];

      if (!reward) {
        return ctx.reply(
          "❌ Promokod noto'g'ri yoki muddati tugagan. Qayta kiriting yoki '⬅️ Bekor qilish' bosing.",
          cancelMenu(),
        );
      }
      if (used.includes(code)) {
        return ctx.reply(
          "❌ Siz bu promokodni allaqachon ishlatgansiz.",
          mainMenu(),
        );
      }

      user.balance = Number(user.balance || 0) + reward;
      store.usedPromos[uid] = [...used, code];
      await saveStore(store);
      userState.delete(ctx.from.id);

      return ctx.reply(
        `✅ Promokod qabul qilindi! Balansingizga <b>+${escapeHtml(formatSum(reward))}</b> qo'shildi.\n` +
          `💰 Joriy balans: <b>${escapeHtml(formatSum(user.balance))}</b>`,
        { parse_mode: "HTML", ...mainMenu() },
      );
    }

    if (state.step === "awaiting_topup_amount") {
      const amount = Number(text.replace(/[\s_]+/g, ""));
      if (!Number.isFinite(amount) || amount < 5000 || amount > 10000000) {
        return ctx.reply(
          "❌ Noto'g'ri summa. 5 000 dan 10 000 000 so'mgacha raqam kiriting.",
          cancelMenu(),
        );
      }
      userState.set(ctx.from.id, {
        step: "awaiting_topup_nick",
        method: state.method,
        amount,
      });
      return ctx.reply(
        `Summa: <b>${escapeHtml(formatSum(amount))}</b>\nMinecraft nikingizni kiriting:`,
        { parse_mode: "HTML", ...cancelMenu() },
      );
    }

    if (state.step === "awaiting_topup_nick") {
      if (!NICK_REGEX.test(text)) {
        return ctx.reply(
          "❌ Noto'g'ri nik. Faqat lotin harflari, raqam va <code>_</code> (3–16 belgi) kiriting.",
          { parse_mode: "HTML", ...cancelMenu() },
        );
      }
      userState.set(ctx.from.id, {
        step: "awaiting_topup_receipt",
        method: state.method,
        amount: state.amount,
        nick: text,
      });
      return ctx.reply(
        `💳 <b>Balans to'ldirish</b>\n` +
          `Usul: ${escapeHtml(state.method)}\n` +
          `Summa: <b>${escapeHtml(formatSum(state.amount))}</b>\n` +
          `Nik: <b>${escapeHtml(text)}</b>\n\n` +
          `Karta / rekvizit:\n<code>${escapeHtml(CARD_INFO)}</code>\n\n` +
          `To'lov qilgach, chek rasmini yuboring.`,
        { parse_mode: "HTML", ...cancelMenu() },
      );
    }

    if (state.step === "awaiting_buy_nick") {
      if (!NICK_REGEX.test(text)) {
        return ctx.reply(
          "❌ Noto'g'ri nik. Faqat lotin harflari, raqam va <code>_</code> (3–16 belgi) kiriting.",
          { parse_mode: "HTML", ...cancelMenu() },
        );
      }

      const item = ITEMS[state.itemKey];
      if (!item || Number(user.balance || 0) < item.price) {
        userState.delete(ctx.from.id);
        return ctx.reply("❌ Balans yetarli emas.", mainMenu());
      }

      const orderId = `p_${ctx.from.id}_${Date.now()}`;
      const command = buildCommand(state.itemKey, text);
      userState.delete(ctx.from.id);

      // Barcha xaridlar: admin tasdig'isiz avtomatik RCON + balans yechish
      let rconResp = "MANUAL";
      try {
        rconResp = await sendRconCommand(command);
      } catch (err) {
        console.error("Auto RCON error:", err?.message || err);
        store.purchases[orderId] = {
          userId: ctx.from.id,
          username: user.username || "yo'q",
          nick: text,
          itemKey: state.itemKey,
          amount: item.price,
          status: "rcon_failed",
          error: err?.message || "RCON error",
          createdAt: new Date().toISOString(),
        };
        await saveStore(store);

        await notifyAdmins(
          ctx.telegram,
          `⚠️ <b>Avto-xarid RCON xatosi (balans yechilmadi)</b>\n` +
            `ID: <code>${ctx.from.id}</code> | User: ${escapeHtml(user.username || "yo'q")}\n` +
            `Nik: <b>${escapeHtml(text)}</b> | Mahsulot: <b>${escapeHtml(item.title)}</b>\n` +
            `Buyruq: <code>${escapeHtml(command)}</code>\n` +
            `Sabab: <code>${escapeHtml(err?.message || "RCON error")}</code>`,
          { parse_mode: "HTML" },
        );

        return ctx.reply(
          `⚠️ Server bilan vaqtincha aloqa uzildi, balansingizdan pul yechilmadi.\n` +
            `Qayta urinib ko'ring yoki admin ${escapeHtml(ADMIN_CONTACT)} ga murojaat qiling.`,
          { parse_mode: "HTML", ...mainMenu() },
        );
      }

      user.balance = Number(user.balance || 0) - Number(item.price || 0);
      store.purchases[orderId] = {
        userId: ctx.from.id,
        username: user.username || "yo'q",
        nick: text,
        itemKey: state.itemKey,
        amount: item.price,
        status: "delivered",
        rconResp,
        deliveredAt: new Date().toISOString(),
      };
      await saveStore(store);

      await notifyAdmins(
        ctx.telegram,
        `✅ <b>Avto-xarid bajarildi</b>\n` +
          `ID: <code>${ctx.from.id}</code> | User: ${escapeHtml(user.username || "yo'q")}\n` +
          `Nik: <b>${escapeHtml(text)}</b> | Mahsulot: <b>${escapeHtml(item.title)}</b>\n` +
          `Summa: <b>${escapeHtml(formatSum(item.price))}</b> | RCON: <code>${escapeHtml(rconResp)}</code>`,
        { parse_mode: "HTML" },
      );

      return ctx.reply(
        `🎉 Tabriklaymiz! <b>${escapeHtml(item.title)}</b> <b>${escapeHtml(text)}</b> nikiga berildi.\n` +
          `💸 Yechildi: <b>${escapeHtml(formatSum(item.price))}</b>\n` +
          `💰 Qolgan balans: <b>${escapeHtml(formatSum(user.balance))}</b>`,
        { parse_mode: "HTML", ...mainMenu() },
      );
    }
  });
});

// Faqat + Balans to'ldirish (chek) admin tasdiqlashiga tushadi
bot.on("photo", async (ctx) => {
  const state = userState.get(ctx.from.id);
  if (!state || state.step !== "awaiting_topup_receipt") {
    return ctx.reply(
      "Avval '➕ Balans to'ldirish' orqali summa va nik kiriting.",
      mainMenu(),
    );
  }

  await runLock(`u_${ctx.from.id}`, async () => {
    const user = ensureUser(ctx.from);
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
    await saveStore(store);
    userState.delete(ctx.from.id);

    await notifyAdminsPhoto(ctx.telegram, photo.file_id, {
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
      mainMenu(),
    );
  });
});

bot.action(/^t_ok_(.+)$/, async (ctx) => {
  if (!isAdmin(ctx.from.id)) {
    return ctx
      .answerCbQuery("Ruxsat yo'q", { show_alert: true })
      .catch(() => {});
  }
  const topupId = ctx.match[1];
  await runLock(`t_${topupId}`, async () => {
    const topup = store.topups[topupId];
    if (!topup || topup.status !== "pending") {
      return ctx
        .answerCbQuery("So'rov topilmadi yoki yopilgan", { show_alert: true })
        .catch(() => {});
    }

    const uid = String(topup.userId);
    const target = store.users[uid] || {
      balance: 0,
      username: null,
      firstName: "User",
    };
    target.balance = Number(target.balance || 0) + Number(topup.amount || 0);
    store.users[uid] = target;
    topup.status = "approved";
    topup.approvedAt = new Date().toISOString();
    await saveStore(store);

    const baseCaption = ctx.callbackQuery.message?.caption || "";
    await ctx
      .editMessageCaption(`${baseCaption}\n\n✅ HOLAT: TASDIQLANDI`)
      .catch(() => {});
    await ctx.telegram
      .sendMessage(
        topup.userId,
        `✅ Balansingiz <b>+${escapeHtml(formatSum(topup.amount))}</b> ga to'ldirildi!\n` +
          `💰 Joriy balans: <b>${escapeHtml(formatSum(target.balance))}</b>`,
        { parse_mode: "HTML" },
      )
      .catch(() => {});
    return ctx.answerCbQuery("Balans qo'shildi!").catch(() => {});
  });
});

bot.action(/^t_no_(.+)$/, async (ctx) => {
  if (!isAdmin(ctx.from.id)) {
    return ctx
      .answerCbQuery("Ruxsat yo'q", { show_alert: true })
      .catch(() => {});
  }
  const topupId = ctx.match[1];
  await runLock(`t_${topupId}`, async () => {
    const topup = store.topups[topupId];
    if (!topup || topup.status !== "pending") {
      return ctx
        .answerCbQuery("So'rov topilmadi yoki yopilgan", { show_alert: true })
        .catch(() => {});
    }

    topup.status = "rejected";
    await saveStore(store);

    const baseCaption = ctx.callbackQuery.message?.caption || "";
    await ctx
      .editMessageCaption(`${baseCaption}\n\n❌ HOLAT: RAD ETILDI`)
      .catch(() => {});
    await ctx.telegram
      .sendMessage(topup.userId, "❌ Balans to'ldirish so'rovi rad etildi.")
      .catch(() => {});
    return ctx.answerCbQuery("Rad etildi").catch(() => {});
  });
});

process.on("unhandledRejection", (err) => {
  console.error("Unhandled Rejection:", err);
});

process.on("uncaughtException", (err) => {
  console.error("Uncaught Exception:", err);
});

const listenPort = Number(PORT) || 3000;
const server = http.createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ status: "ok", uptime: process.uptime() }));
    return;
  }
  res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("ECLIPSIA bot 24/7 ishlayapti");
});

server.listen(listenPort, () => {
  console.log(`HTTP ping server :${listenPort} (admin: ${PRIMARY_ADMIN_ID})`);
});

let isShuttingDown = false;

async function startBotWithRetry() {
  while (!isShuttingDown) {
    try {
      await bot.launch({ dropPendingUpdates: true });
      console.log("ECLIPSIA bot ishga tushdi.");
      return;
    } catch (err) {
      console.error(
        "Launch error (5s da qayta uriniladi):",
        err?.message || err,
      );
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
}

startBotWithRetry();

function shutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`Shutting down (${signal})...`);
  try {
    bot.stop(signal);
  } catch {}
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
}

process.once("SIGINT", () => shutdown("SIGINT"));
process.once("SIGTERM", () => shutdown("SIGTERM"));
