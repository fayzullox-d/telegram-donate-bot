/** @format */

import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { Telegraf, Markup } from "telegraf";
import { Rcon } from "rcon-client";

const {
  BOT_TOKEN = "9145597230:AAGJMMd9UigX_1vSL6lg3cANYZkF7mert9w",
  ADMIN_ID = "7051395267",
  CARD_INFO = "coardhaqidayoq",
  RCON_HOST = "articraft-uz.play.hosting",
  RCON_PORT = "20810",
  RCON_PASSWORD = "asdihasdoy8bf07ga9s7d0q87r0quw098r8970-3i59a4d+a29sd9a8sd1+6as2d++a84d5as-as5d-a8s+5dasd+95asd+85asdaihbuysdcbincopdncpioabsndoausbfaaisounasoassl",
  PORT = 3000,
} = process.env;

if (!BOT_TOKEN || !ADMIN_ID || !RCON_HOST || !RCON_PASSWORD) {
  console.error("Xato: Konfiguratsiya to'liq emas.");
  process.exit(1);
}

const adminId = Number(ADMIN_ID);
const ORDERS_FILE = path.resolve("./orders.json");

// Mahsulotlar: 5 000 so'mlik Unban + 11 ta rol (60 000 - 300 000 so'm)
const PRODUCTS = {
  unban: {
    title: "Unban",
    price: "5 000 so'm",
    kind: "unban",
    command: (nick) => `unban ${nick}`,
  },
  helper: {
    title: "Helper",
    price: "60 000 so'm",
    kind: "role",
    command: (nick) => `lp user ${nick} parent add helper`,
  },
  reklamachi: {
    title: "Reklamachi",
    price: "75 000 so'm",
    kind: "role",
    command: (nick) => `lp user ${nick} parent add reklamachi`,
  },
  musicant: {
    title: "Musicant",
    price: "85 000 so'm",
    kind: "role",
    command: (nick) => `lp user ${nick} parent add musicant`,
  },
  streamer: {
    title: "Streamer",
    price: "95 000 so'm",
    kind: "role",
    command: (nick) => `lp user ${nick} parent add streamer`,
  },
  moder: {
    title: "Moder",
    price: "110 000 so'm",
    kind: "role",
    command: (nick) => `lp user ${nick} parent add moder`,
  },
  stmoder: {
    title: "St.Moder",
    price: "135 000 so'm",
    kind: "role",
    command: (nick) => `lp user ${nick} parent add stmoder`,
  },
  adminjon: {
    title: "Adminjon",
    price: "160 000 so'm",
    kind: "role",
    command: (nick) => `lp user ${nick} parent add adminjon`,
  },
  admin: {
    title: "Admin",
    price: "190 000 so'm",
    kind: "role",
    command: (nick) => `lp user ${nick} parent add admin`,
  },
  developer: {
    title: "Developer",
    price: "230 000 so'm",
    kind: "role",
    command: (nick) => `lp user ${nick} parent add developer`,
  },
  asoschi: {
    title: "Asoschi",
    price: "265 000 so'm",
    kind: "role",
    command: (nick) => `lp user ${nick} parent add asoschi`,
  },
  owner: {
    title: "Owner",
    price: "300 000 so'm",
    kind: "role",
    command: (nick) => `lp user ${nick} parent add owner`,
  },
};

function loadOrders() {
  try {
    if (!fs.existsSync(ORDERS_FILE)) return {};
    return JSON.parse(fs.readFileSync(ORDERS_FILE, "utf8"));
  } catch {
    return {};
  }
}

function saveOrders(data) {
  fs.writeFileSync(ORDERS_FILE, JSON.stringify(data, null, 2), "utf8");
}

const orders = loadOrders();
const userState = new Map();
const bot = new Telegraf(BOT_TOKEN);

async function sendRconCommand(command) {
  const rcon = await Rcon.connect({
    host: RCON_HOST,
    port: Number(RCON_PORT),
    password: RCON_PASSWORD,
    timeout: 6000,
  });

  try {
    return await rcon.send(command);
  } finally {
    await rcon.end();
  }
}

function shopKeyboard() {
  const keys = Object.keys(PRODUCTS);
  const rows = [
    [
      Markup.button.callback(
        `${PRODUCTS.unban.title} — ${PRODUCTS.unban.price}`,
        "buy_unban",
      ),
    ],
  ];

  const roleKeys = keys.filter((k) => k !== "unban");
  for (let i = 0; i < roleKeys.length; i += 2) {
    const k1 = roleKeys[i];
    const k2 = roleKeys[i + 1];
    const row = [
      Markup.button.callback(
        `${PRODUCTS[k1].title} — ${PRODUCTS[k1].price}`,
        `buy_${k1}`,
      ),
    ];
    if (k2) {
      row.push(
        Markup.button.callback(
          `${PRODUCTS[k2].title} — ${PRODUCTS[k2].price}`,
          `buy_${k2}`,
        ),
      );
    }
    rows.push(row);
  }
  return Markup.inlineKeyboard(rows);
}

bot.start((ctx) => {
  userState.delete(ctx.from.id);
  return ctx.reply(
    "ECLIPSIA Donat Do'koni!\nUnban yoki rolni tanlang:",
    shopKeyboard(),
  );
});

const buyRegex = new RegExp(`^buy_(${Object.keys(PRODUCTS).join("|")})$`);

bot.action(buyRegex, async (ctx) => {
  const key = ctx.match[1];
  const item = PRODUCTS[key];

  userState.set(ctx.from.id, { step: "awaiting_nick", productKey: key });
  await ctx.answerCbQuery();
  return ctx.reply(
    `Tanlandi: *${item.title}* (${item.price})\nMinecraft nikingizni yozing (masalan: \`_makhmudov\`):`,
    { parse_mode: "Markdown" },
  );
});

bot.on("text", async (ctx) => {
  const state = userState.get(ctx.from.id);
  if (!state || state.step !== "awaiting_nick") return;

  const nick = ctx.text.trim();
  if (!/^[a-zA-Z0-9_]{3,16}$/.test(nick)) {
    return ctx.reply(
      "Noto'g'ri nik. Faqat lotin harflari, raqam va `_` (3–16 belgi) kiriting.",
    );
  }

  const item = PRODUCTS[state.productKey];
  userState.set(ctx.from.id, {
    step: "awaiting_receipt",
    productKey: state.productKey,
    nick,
  });

  return ctx.reply(
    `Xizmat: *${item.title}* (${item.price})\nNik: *${nick}*\n\nKarta / rekvizit:\n\`${CARD_INFO}\`\n\nTo'lov qilgach, chek rasmini yuboring.`,
    { parse_mode: "Markdown" },
  );
});

bot.on("photo", async (ctx) => {
  const state = userState.get(ctx.from.id);
  if (!state || state.step !== "awaiting_receipt") {
    return ctx.reply("Avval /start bosib xizmat tanlang va nikingizni yozing.");
  }

  const orderId = `${ctx.from.id}_${Date.now()}`;
  const item = PRODUCTS[state.productKey];
  const photo = ctx.message.photo.at(-1);

  orders[orderId] = {
    userId: ctx.from.id,
    username: ctx.from.username ? `@${ctx.from.username}` : "yo'q",
    nick: state.nick,
    productKey: state.productKey,
    status: "pending",
    createdAt: new Date().toISOString(),
  };
  saveOrders(orders);
  userState.delete(ctx.from.id);

  await ctx.telegram.sendPhoto(adminId, photo.file_id, {
    caption:
      `Yangi buyurtma (#${orderId})\n` +
      `User: ${ctx.from.first_name} (${orders[orderId].username})\n` +
      `Nik: ${state.nick}\n` +
      `Xizmat: ${item.title} (${item.price})`,
    ...Markup.inlineKeyboard([
      [
        Markup.button.callback("Tasdiqlash", `approve_${orderId}`),
        Markup.button.callback("Rad etish", `reject_${orderId}`),
      ],
    ]),
  });

  return ctx.reply("Chek adminga yuborildi. Tasdiqlanishini kuting.");
});

bot.action(/^approve_(.+)$/, async (ctx) => {
  if (ctx.from.id !== adminId)
    return ctx.answerCbQuery("Ruxsat yo'q", { show_alert: true });

  const orderId = ctx.match[1];
  const order = orders[orderId];
  if (!order || order.status !== "pending") {
    return ctx.answerCbQuery("Buyurtma topilmadi yoki yopilgan", {
      show_alert: true,
    });
  }

  const item = PRODUCTS[order.productKey];
  const command = item.command(order.nick);

  try {
    const resp = await sendRconCommand(command);
    order.status = "approved";
    order.approvedAt = new Date().toISOString();
    saveOrders(orders);

    await ctx.editMessageCaption(
      `${ctx.callbackQuery.message.caption}\n\nHOLAT: TASDIQLANDI\nRCON: ${resp || "OK"}`,
    );
    await ctx.telegram.sendMessage(
      order.userId,
      `Tabriklaymiz! *${item.title}* *${order.nick}* nikiga faollashtirildi.`,
      { parse_mode: "Markdown" },
    );
    return ctx.answerCbQuery("Bajarildi!");
  } catch (err) {
    console.error("RCON xatosi:", err);
    return ctx.answerCbQuery("RCON xatosi! Port/parol/firewallni tekshiring.", {
      show_alert: true,
    });
  }
});

bot.action(/^reject_(.+)$/, async (ctx) => {
  if (ctx.from.id !== adminId)
    return ctx.answerCbQuery("Ruxsat yo'q", { show_alert: true });

  const orderId = ctx.match[1];
  const order = orders[orderId];
  if (!order || order.status !== "pending") {
    return ctx.answerCbQuery("Buyurtma topilmadi yoki yopilgan", {
      show_alert: true,
    });
  }

  order.status = "rejected";
  saveOrders(orders);

  await ctx.editMessageCaption(
    `${ctx.callbackQuery.message.caption}\n\nHOLAT: RAD ETILDI`,
  );
  await ctx.telegram.sendMessage(order.userId, "To'lov cheki tasdiqlanmadi.");
  return ctx.answerCbQuery("Rad etildi");
});

http
  .createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end("OK");
  })
  .listen(Number(PORT), () => {
    console.log(`HTTP ping server :${PORT}`);
  });

bot.launch().then(() => console.log("Bot ishga tushdi."));

process.once("SIGINT", () => bot.stop("SIGINT"));
process.once("SIGTERM", () => bot.stop("SIGTERM"));
