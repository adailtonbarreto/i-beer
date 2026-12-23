export const assert = (
  condition,
  message = "Dados inválidos",
  status = 400,
) => {
  if (!condition) throw Object.assign(new Error(message), { status });
};
export const clean = (value, min, max) => {
  assert(
    typeof value === "string" &&
      value.trim().length >= min &&
      value.trim().length <= max,
  );
  return value.trim();
};
export const steps = ["Recebido", "Separando", "Saiu para entrega", "Entregue"];
export function product(input) {
  const {
    name,
    category,
    price,
    stock,
    volume,
    image = "",
    alcohol = false,
    active = true,
  } = input ?? {};
  assert(
    Number.isInteger(price) && price > 0 && price <= 10000000,
    "Preço inválido",
  );
  assert(
    Number.isInteger(stock) && stock >= 0 && stock <= 1000000,
    "Estoque inválido",
  );
  assert(typeof alcohol === "boolean" && typeof active === "boolean");
  assert(
    typeof image === "string" &&
      image.length <= 500 &&
      (!image || /^https:\/\//i.test(image)),
    "Use URL HTTPS para foto",
  );
  return {
    name: clean(name, 2, 80),
    category: clean(category, 2, 40),
    price,
    stock,
    volume: clean(volume, 1, 30),
    image,
    alcohol: Number(alcohol),
    active: Number(active),
  };
}
export function checkout(input) {
  const { name, phone, address, payment, items, total, adult } = input ?? {};
  assert(
    Array.isArray(items) && items.length > 0 && items.length <= 50,
    "Sacola inválida",
  );
  assert(
    items.every(
      (i) =>
        i &&
        typeof i.id === "string" &&
        /^[a-zA-Z0-9-]{1,36}$/.test(i.id) &&
        Number.isInteger(i.qty) &&
        i.qty >= 1 &&
        i.qty <= 100,
    ),
    "Quantidade inválida",
  );
  assert(
    new Set(items.map((i) => i.id)).size === items.length,
    "Produtos repetidos",
  );
  assert(Number.isInteger(total) && total > 0, "Total inválido");
  assert(["Pix", "Cartão", "Dinheiro"].includes(payment), "Pagamento inválido");
  assert(
    typeof phone === "string" && /^\d{10,11}$/.test(phone),
    "Informe telefone com DDD (somente números)",
  );
  return {
    name: clean(name, 2, 80),
    phone,
    address: clean(address, 8, 240),
    payment,
    items,
    total,
    adult: adult === true,
  };
}
export const fee = 600;
export const seed = [
  ["p01", "Água mineral", "Águas", "500 ml", 250, 80, false],
  ["p02", "Água com gás", "Águas", "500 ml", 350, 40, false],
  ["p03", "Refrigerante cola", "Refrigerantes", "2 L", 950, 40, false],
  ["p04", "Guaraná", "Refrigerantes", "2 L", 850, 30, false],
  ["p05", "Suco de uva integral", "Sucos", "1 L", 1590, 25, false],
  ["p06", "Cerveja lager", "Cervejas", "350 ml", 450, 72, true],
  ["p07", "Cerveja puro malte", "Cervejas", "350 ml", 590, 48, true],
  ["p08", "Gelo filtrado", "Gelo", "5 kg", 1200, 20, false],
].map(([id, name, category, volume, price, stock, alcohol]) => ({
  id,
  ...product({ name, category, volume, price, stock, alcohol }),
}));
