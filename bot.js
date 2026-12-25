/** @format */

import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { Telegraf, Markup } from "telegraf";
import { Rcon } from "rcon-client";

const {
  BOT_TOKEN,
  ADMIN_ID,
  CARD_INFO,
  RCON_HOST,
  RCON_PORT,
  RCON_PASSWORD,
  PORT = 3000,
} = process.env;

if (!BOT_TOKEN || !ADMIN_ID || !RCON_HOST || !RCON_PASSWORD) {
  console.error("Xato: Environment Variables to'liq emas.");
  process.exit(1);
}

const adminId = Number(ADMIN_ID);
const ORDERS_FILE = path.resolve("./orders.json");

// LuckPerms guruh nomlari serveringizdagi bilan bir xil bo'lsin (60 ming - 300 ming)
const DONATES = {
  helper: { title: "Helper", price: "60 000 so'm", group: "helper" },
  reklamachi: {
    title: "Reklamachi",
    price: "75 000 so'm",
    group: "reklamachi",
  },
  musicant: { title: "Musicant", price: "85 000 so'm", group: "musicant" },
  streamer: { title: "Streamer", price: "95 000 so'm", group: "streamer" },
  moder: { title: "Moder", price: "110 000 so'm", group: "moder" },
  stmoder: { title: "St.Moder", price: "135 000 so'm", group: "stmoder" },
  adminjon: { title: "Adminjon", price: "160 000 so'm", group: "adminjon" },
  admin: { title: "Admin", price: "190 000 so'm", group: "admin" },
  developer: { title: "Developer", price: "230 000 so'm", group: "developer" },
  asoschi: { title: "Asoschi", price: "265 000 so'm", group: "asoschi" },
  owner: { title: "Owner", price: "300 000 so'm", group: "owner" },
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

function donateKeyboard() {
  const keys = Object.keys(DONATES);
  const rows = [];
  for (let i = 0; i < keys.length; i += 2) {
    const k1 = keys[i];
    const k2 = keys[i + 1];
    const row = [
      Markup.button.callback(
        `${DONATES[k1].title} — ${DONATES[k1].price}`,
        `buy_${k1}`,
      ),
    ];
    if (k2) {
      row.push(
        Markup.button.callback(
          `${DONATES[k2].title} — ${DONATES[k2].price}`,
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
    "ECLIPSIA Donat Do'koni!\nSotib olmoqchi bo'lgan rolni tanlang:",
    donateKeyboard(),
  );
});

const donateRegex = new RegExp(`^buy_(${Object.keys(DONATES).join("|")})$`);

bot.action(donateRegex, async (ctx) => {
  const key = ctx.match[1];
  const item = DONATES[key];

  userState.set(ctx.from.id, { step: "awaiting_nick", donateKey: key });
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

  const item = DONATES[state.donateKey];
  userState.set(ctx.from.id, {
    step: "awaiting_receipt",
    donateKey: state.donateKey,
    nick,
  });

  return ctx.reply(
    `Rol: *${item.title}* (${item.price})\nNik: *${nick}*\n\nKarta / rekvizit:\n\`${CARD_INFO || "Kiritilmagan"}\`\n\nTo'lov qilgach, chek rasmini yuboring.`,
    { parse_mode: "Markdown" },
  );
});

bot.on("photo", async (ctx) => {
  const state = userState.get(ctx.from.id);
  if (!state || state.step !== "awaiting_receipt") {
    return ctx.reply("Avval /start bosib rol tanlang va nikingizni yozing.");
  }

  const orderId = `${ctx.from.id}_${Date.now()}`;
  const item = DONATES[state.donateKey];
  const photo = ctx.message.photo.at(-1);

  orders[orderId] = {
    userId: ctx.from.id,
    username: ctx.from.username ? `@${ctx.from.username}` : "yo'q",
    nick: state.nick,
    donateKey: state.donateKey,
    status: "pending",
    createdAt: new Date().toISOString(),
  };
  saveOrders(orders);
  userState.delete(ctx.from.id);

  await ctx.telegram.sendPhoto(adminId, photo.file_id, {
    caption:
      `Yangi donat (#${orderId})\n` +
      `User: ${ctx.from.first_name} (${orders[orderId].username})\n` +
      `Nik: ${state.nick}\n` +
      `Rol: ${item.title} (${item.price})`,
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

  const item = DONATES[order.donateKey];
  const command = `lp user ${order.nick} parent add ${item.group}`;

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
      `Tabriklaymiz! *${item.title}* roli *${order.nick}* nikiga berildi.`,
      { parse_mode: "Markdown" },
    );
    return ctx.answerCbQuery("Berildi!");
  } catch (err) {
    console.error("RCON xatosi:", err);
    return ctx.answerCbQuery("RCON xatosi! IP/port/parolni tekshiring.", {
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
