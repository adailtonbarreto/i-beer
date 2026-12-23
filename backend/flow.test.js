import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
const key = randomUUID();
let proc, url;
before(async () => {
  proc = spawn(process.execPath, ["server.js"], {
    env: {
      ...process.env,
      PORT: "0",
      ADMIN_KEY: key,
      MYSQL_URL: "",
      SQLITE_FILE: ":memory:",
      NODE_ENV: "test",
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  const [out] = await once(proc.stdout, "data");
  url = "http://localhost:" + String(out).trim().split(" ")[2];
});
after(() => proc?.kill());
async function call(
  path,
  { data, status = 200, admin = false, method = data ? "POST" : "GET" } = {},
) {
  const r = await fetch(url + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(admin ? { Authorization: "Bearer " + key } : {}),
    },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  const json = await r.json();
  assert.equal(r.status, status, JSON.stringify(json));
  return json;
}
const payload = {
  name: "Cliente Teste",
  phone: "73999999999",
  address: "Rua Um, 1, Centro",
  payment: "Pix",
  adult: false,
  items: [{ id: "p01", qty: 2 }],
  total: 1100,
};
const find = async (id) =>
  (await call("/catalog")).products.find((p) => p.id === id);
test("catálogo e painel protegido", async () => {
  assert.equal((await call("/catalog")).products.length, 8);
  await call("/admin/products", { status: 401 });
  await call("/orders/invalid", { status: 404 });
});
test("valida preço, quantidade, maiores de idade e não altera estoque", async () => {
  const before = (await find("p01")).stock;
  await call("/orders", { data: { ...payload, total: 1 }, status: 409 });
  await call("/orders", {
    data: { ...payload, items: [{ id: "p01", qty: -1 }] },
    status: 400,
  });
  await call("/orders", {
    data: { ...payload, items: [{ id: "p06", qty: 1 }], total: 1050 },
    status: 400,
  });
  assert.equal((await find("p01")).stock, before);
});
test("reserva estoque, oculta dados pessoais e restaura ao cancelar", async () => {
  const before = (await find("p01")).stock;
  const order = await call("/orders", { data: payload, status: 201 });
  assert.equal(order.name, undefined);
  assert.equal(order.address, undefined);
  assert.equal((await find("p01")).stock, before - 2);
  await call("/admin/orders/" + order.id, {
    method: "PATCH",
    admin: true,
    data: { step: -1 },
  });
  assert.equal((await find("p01")).stock, before);
  await call("/admin/orders/" + order.id, {
    method: "PATCH",
    admin: true,
    data: { step: -1 },
    status: 409,
  });
});
test("pedido alcoólico e etapas de entrega", async () => {
  const o = await call("/orders", {
    data: {
      ...payload,
      adult: true,
      items: [{ id: "p06", qty: 1 }],
      total: 1050,
    },
    status: 201,
  });
  const path = "/admin/orders/" + o.id;
  await call(path, {
    method: "PATCH",
    admin: true,
    data: { step: 2 },
    status: 409,
  });
  for (const step of [1, 2])
    await call(path, { method: "PATCH", admin: true, data: { step } });
  await call(path, {
    method: "PATCH",
    admin: true,
    data: { step: 3 },
    status: 400,
  });
  await call(path, {
    method: "PATCH",
    admin: true,
    data: { step: 3, verifiedAdult: true },
  });
  assert.equal((await call("/orders/" + o.id)).status, "Entregue");
});
test("estoque concorrente e atualização administrativa com controle de versão de estoque", async () => {
  const p = await call("/admin/products", {
    admin: true,
    data: {
      name: "Teste",
      category: "Teste",
      volume: "1 L",
      price: 500,
      stock: 1,
      active: true,
      alcohol: false,
    },
    status: 201,
  });
  const data = { ...payload, items: [{ id: p.id, qty: 1 }], total: 1100 };
  const results = await Promise.all(
    [1, 2].map(() =>
      fetch(url + "/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      }),
    ),
  );
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  assert.equal((await find(p.id)).stock, 0);
  await call("/admin/products/" + p.id, {
    admin: true,
    method: "PATCH",
    data: { ...p, alcohol: false, active: true, expectedStock: 1 },
    status: 409,
  });
  await call("/admin/products/" + p.id, {
    admin: true,
    method: "PATCH",
    data: { ...p, alcohol: false, active: false, expectedStock: 0, stock: 4 },
  });
  assert.equal(await find(p.id), undefined);
});
