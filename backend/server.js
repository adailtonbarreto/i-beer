import express from "express";
import cors from "cors";
import { rateLimit } from "express-rate-limit";
import { createServer } from "node:http";
import { randomUUID, randomBytes, timingSafeEqual } from "node:crypto";
import { Server } from "socket.io";
import { database, changed } from "./db.js";
import { product, checkout, assert, fee, steps } from "./domain.js";
const production = process.env.NODE_ENV === "production",
  url = process.env.MYSQL_URL;
const key = process.env.ADMIN_KEY || randomBytes(24).toString("hex");
if ((production || url) && (!process.env.ADMIN_KEY || key.length < 24))
  throw Error("Configure ADMIN_KEY com 24 ou mais caracteres");
if (production && !url) throw Error("Configure MYSQL_URL");
const db = await database(url, process.env.SQLITE_FILE, !production);
const app = express(),
  server = createServer(app);
const origins = (
  process.env.WEB_ORIGINS || "http://localhost:5173,http://127.0.0.1:5173"
)
  .split(",")
  .map((s) => s.trim());
const io = new Server(server, { cors: { origin: origins } });
app.disable("x-powered-by");
app.use(cors({ origin: origins }));
app.use(express.json({ limit: "32kb" }));
app.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
const validKey = (value) =>
  typeof value === "string" &&
  Buffer.byteLength(value) === Buffer.byteLength(key) &&
  timingSafeEqual(Buffer.from(value), Buffer.from(key));
const refresh = () => io.emit("catalog");
const privateOrder = (row) => ({
  id: row.id,
  created: Number(row.created),
  step: row.step,
  status: row.step === -1 ? "Cancelado" : steps[row.step],
  ...JSON.parse(row.payload),
});
const publicOrder = (o) => ({
  id: o.id,
  created: o.created,
  step: o.step,
  status: o.status,
  total: o.total,
  items: o.items.map(({ name, volume, qty, price }) => ({
    name,
    volume,
    qty,
    price,
  })),
});
app.get("/catalog", async (req, res) =>
  res.json({
    fee,
    products: await db.query(
      "SELECT * FROM ibeer_products WHERE active=1 ORDER BY category,name",
    ),
  }),
);
app.post(
  "/orders",
  rateLimit({ windowMs: 60000, limit: 20 }),
  async (req, res) => {
    const order = checkout(req.body);
    const result = await db.transaction(async (q, lock) => {
      const lines = [];
      for (const i of [...order.items].sort((a, b) =>
        a.id.localeCompare(b.id),
      )) {
        const [p] = await q(
          "SELECT * FROM ibeer_products WHERE id=?" +
            (lock ? " FOR UPDATE" : ""),
          [i.id],
        );
        assert(
          p && p.active === 1 && p.stock >= i.qty,
          "Produto indisponível ou estoque insuficiente",
          409,
        );
        assert(
          !p.alcohol || order.adult,
          "Confirmação de maioridade obrigatória",
        );
        lines.push({
          id: p.id,
          name: p.name,
          volume: p.volume,
          qty: i.qty,
          price: p.price,
          alcohol: !!p.alcohol,
        });
      }
      const total = lines.reduce((sum, p) => sum + p.qty * p.price, fee);
      assert(order.total === total, "Preço alterado. Atualize a sacola.", 409);
      for (const p of lines)
        assert(
          changed(
            await q(
              "UPDATE ibeer_products SET stock=stock-? WHERE id=? AND stock>=?",
              [p.qty, p.id, p.qty],
            ),
          ) === 1,
          "Estoque insuficiente",
          409,
        );
      const id = randomUUID(),
        created = Date.now(),
        payload = { ...order, items: lines, fee, total };
      await q(
        "INSERT INTO ibeer_orders (id,created,step,payload) VALUES (?,?,0,?)",
        [id, created, JSON.stringify(payload)],
      );
      return publicOrder({
        id,
        created,
        step: 0,
        status: steps[0],
        ...payload,
      });
    });
    refresh();
    io.to("admin").emit("orders");
    res.status(201).json(result);
  },
);
app.get("/orders/:id", async (req, res) => {
  const [row] = await db.query("SELECT * FROM ibeer_orders WHERE id=?", [
    req.params.id,
  ]);
  assert(row, "Pedido inexistente", 404);
  res.json(publicOrder(privateOrder(row)));
});
app.use(
  "/admin",
  rateLimit({ windowMs: 60000, limit: 25, skipSuccessfulRequests: true }),
  (req, res, next) => {
    if (
      !req.get("Authorization")?.startsWith("Bearer ") ||
      !validKey(req.get("Authorization").slice(7))
    )
      return res.status(401).json({ error: "Chave inválida" });
    next();
  },
);
app.get("/admin/products", async (req, res) =>
  res.json(
    await db.query("SELECT * FROM ibeer_products ORDER BY category,name"),
  ),
);
app.post("/admin/products", async (req, res) => {
  const p = product(req.body),
    id = randomUUID();
  await db.query(
    "INSERT INTO ibeer_products (id,name,category,volume,price,stock,image,alcohol,active) VALUES (?,?,?,?,?,?,?,?,?)",
    [
      id,
      p.name,
      p.category,
      p.volume,
      p.price,
      p.stock,
      p.image,
      p.alcohol,
      p.active,
    ],
  );
  refresh();
  res.status(201).json({ id, ...p });
});
app.patch("/admin/products/:id", async (req, res) => {
  const p = product(req.body);
  await db.transaction(async (q, lock) => {
    const [old] = await q(
      "SELECT * FROM ibeer_products WHERE id=?" + (lock ? " FOR UPDATE" : ""),
      [req.params.id],
    );
    assert(old, "Produto inexistente", 404);
    assert(
      req.body.expectedStock === old.stock,
      "Estoque mudou. Atualize o produto.",
      409,
    );
    await q(
      "UPDATE ibeer_products SET name=?,category=?,volume=?,price=?,stock=?,image=?,alcohol=?,active=? WHERE id=?",
      [
        p.name,
        p.category,
        p.volume,
        p.price,
        p.stock,
        p.image,
        p.alcohol,
        p.active,
        req.params.id,
      ],
    );
  });
  refresh();
  res.json({ id: req.params.id, ...p });
});
app.get("/admin/orders", async (req, res) =>
  res.json(
    (
      await db.query(
        "SELECT * FROM ibeer_orders ORDER BY CASE WHEN step BETWEEN 0 AND 2 THEN 0 ELSE 1 END,created DESC LIMIT 250",
      )
    ).map(privateOrder),
  ),
);
app.patch("/admin/orders/:id", async (req, res) => {
  const order = await db.transaction(async (q, lock) => {
    const [row] = await q(
      "SELECT * FROM ibeer_orders WHERE id=?" + (lock ? " FOR UPDATE" : ""),
      [req.params.id],
    );
    assert(row, "Pedido inexistente", 404);
    const step = req.body?.step;
    assert(
      row.step >= 0 && row.step < 3 && (step === row.step + 1 || step === -1),
      "Etapa inválida",
      409,
    );
    const o = privateOrder(row);
    if (step === 3 && o.items.some((i) => i.alcohol))
      assert(
        req.body.verifiedAdult === true,
        "Confirme a verificação de documento na entrega",
      );
    if (step === -1) {
      assert(
        row.step < 2,
        "Pedido despachado requer devolução física antes de ajuste",
        409,
      );
      for (const p of o.items)
        await q("UPDATE ibeer_products SET stock=stock+? WHERE id=?", [
          p.qty,
          p.id,
        ]);
    }
    await q("UPDATE ibeer_orders SET step=? WHERE id=?", [step, o.id]);
    return { ...o, step, status: step === -1 ? "Cancelado" : steps[step] };
  });
  refresh();
  io.to("admin").emit("orders");
  io.to("order:" + order.id).emit("order");
  res.json(order);
});
io.on("connection", (socket) => {
  if (validKey(socket.handshake.auth.key)) socket.join("admin");
  const id = socket.handshake.auth.id;
  if (typeof id === "string" && /^[0-9a-f-]{36}$/.test(id))
    socket.join("order:" + id);
});
app.use((e, req, res, next) => {
  if (!e.status) console.error(e.code || e.message);
  res
    .status(e.status || 500)
    .json({ error: e.status ? e.message : "Falha interna" });
});
server.listen(Number(process.env.PORT || 3000), () =>
  console.log(
    "i-beer API",
    server.address().port,
    process.env.ADMIN_KEY ? "" : "Chave local: " + key,
  ),
);
