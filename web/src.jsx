import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { io } from "socket.io-client";
import {
  ShoppingBag,
  Search,
  Plus,
  Minus,
  Truck,
  Package,
  ClipboardList,
  Store,
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  LogOut,
} from "lucide-react";
import "./style.css";
const base = (import.meta.env.VITE_API_URL || "http://localhost:3000").replace(
  /\/$/,
  "",
);
const money = (n) =>
  (n / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const steps = ["Recebido", "Separando", "Saiu para entrega", "Entregue"];
async function api(path, { method = "GET", key = "", data } = {}) {
  const r = await fetch(base + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(key ? { Authorization: "Bearer " + key } : {}),
    },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  const result = await r.json();
  if (!r.ok) throw Error(result.error || "Falha na solicitação");
  return result;
}
function Logo() {
  return (
    <a href="/" className="logo">
      i<span>·</span>beer<small> DISTRIBUIDORA</small>
    </a>
  );
}
function ProductPhoto({ p }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [p.image]);
  return (
    <div className={"photo " + (p.category === "Cervejas" ? "gold" : "")}>
      {p.image && !failed ? (
        <img alt={p.name} src={p.image} onError={() => setFailed(true)} />
      ) : (
        <div className="photo-label">
          <Package size={32} strokeWidth={1.25} />
          <small>{p.volume}</small>
        </div>
      )}
    </div>
  );
}
function Shop() {
  const [catalog, setCatalog] = useState({ products: [], fee: 600 }),
    [cart, setCart] = useState({}),
    [search, setSearch] = useState(""),
    [category, setCategory] = useState("Todos"),
    [view, setView] = useState("catalog"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [loaded, setLoaded] = useState(false);
  const [form, setForm] = useState({
      name: "",
      phone: "",
      address: "",
      payment: "Pix",
      adult: false,
    }),
    [order, setOrder] = useState(null),
    [last, setLast] = useState(() =>
      localStorage.getItem("ibeer:last:" + base),
    );
  const refresh = async () => {
    try {
      setCatalog(await api("/catalog"));
      setLoaded(true);
      setError("");
    } catch (e) {
      setError("Catálogo indisponível. Tente novamente.");
    }
  };
  useEffect(() => {
    refresh();
    const s = io(base);
    s.on("catalog", refresh);
    s.on("connect", refresh);
    const timer = setInterval(refresh, 30000);
    return () => {
      clearInterval(timer);
      s.disconnect();
    };
  }, []);
  useEffect(() => {
    if (view !== "track" || !last) return;
    let active = true;
    const update = async () => {
      try {
        const r = await api("/orders/" + last);
        if (active) setOrder(r);
      } catch (e) {
        if (active) setError(e.message);
      }
    };
    update();
    const s = io(base, { auth: { id: last } });
    s.on("order", update);
    s.on("connect", update);
    const timer = setInterval(update, 15000);
    return () => {
      active = false;
      s.disconnect();
      clearInterval(timer);
    };
  }, [view, last]);
  const lines = Object.entries(cart).map(([id, qty]) => ({
    p: catalog.products.find((p) => p.id === id),
    id,
    qty,
  }));
  const qty = Object.values(cart).reduce((a, b) => a + b, 0),
    sub = lines.reduce((sum, l) => sum + (l.p?.price || 0) * l.qty, 0),
    total = sub + catalog.fee;
  const invalid = lines.some((l) => !l.p || l.qty > l.p.stock);
  function adjust(p, delta) {
    setCart((old) => {
      const n = Math.max(0, Math.min(p.stock, 100, (old[p.id] || 0) + delta)),
        next = { ...old };
      if (n) next[p.id] = n;
      else delete next[p.id];
      return next;
    });
  }
  async function submit(e) {
    e.preventDefault();
    if (busy || invalid) return;
    setBusy(true);
    setError("");
    try {
      const o = await api("/orders", {
        method: "POST",
        data: {
          ...form,
          total,
          items: lines.map(({ id, qty }) => ({ id, qty })),
        },
      });
      setOrder(o);
      setLast(o.id);
      try {
        localStorage.setItem("ibeer:last:" + base, o.id);
      } catch {}
      setCart({});
      setView("track");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const categories = [
    "Todos",
    ...new Set(catalog.products.map((p) => p.category)),
  ];
  return (
    <>
      <header>
        <Logo />
        <nav>
          {last && (
            <button className="quiet" onClick={() => setView("track")}>
              <ClipboardList size={18} />
              Meu pedido
            </button>
          )}
          <button className="primary" onClick={() => setView("cart")}>
            <ShoppingBag size={18} /> Sacola {qty || ""}
          </button>
          <a href="/admin" className="staff">
            Área da loja
          </a>
        </nav>
      </header>
      <main>
        {error && (
          <div className="notice" role="alert">
            {error}{" "}
            <button className="quiet" onClick={refresh}>
              Atualizar catálogo
            </button>
          </div>
        )}
        {view === "catalog" ? (
          <>
            <section className="hero">
              <div>
                <p className="eyebrow">
                  <Truck size={18} /> Entrega de bebidas
                </p>
                <h1>Abasteça seu dia.</h1>
                <p>
                  Bebidas geladas, gelo e muito mais. Peça sem sair de casa.
                </p>
                <a className="cta" href="#catalog">
                  Ver catálogo <ChevronRight size={18} />
                </a>
              </div>
              <div className="delivery">
                <Truck size={56} strokeWidth={1.2} />
                <strong>Taxa de entrega</strong>
                <span>{money(catalog.fee)}</span>
              </div>
            </section>
            <div id="catalog" className="catalog-title">
              <div>
                <h2>Escolha suas bebidas</h2>
                <p>Consulte a disponibilidade em tempo real.</p>
              </div>
              <label className="search">
                <Search size={20} />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar produto"
                  aria-label="Buscar produto"
                />
              </label>
            </div>
            <div className="categories">
              {categories.map((c) => (
                <button
                  className={c === category ? "selected" : "quiet"}
                  key={c}
                  onClick={() => setCategory(c)}
                >
                  {c}
                </button>
              ))}
            </div>
            {!loaded ? (
              <p>Carregando catálogo…</p>
            ) : (
              <div className="products">
                {catalog.products
                  .filter(
                    (p) =>
                      (category === "Todos" || p.category === category) &&
                      p.name.toLowerCase().includes(search.toLowerCase()),
                  )
                  .map((p) => (
                    <article className="product" key={p.id}>
                      <ProductPhoto p={p} />
                      <div className="product-content">
                        <small>
                          {p.category} · {p.volume}
                        </small>
                        <h3>{p.name}</h3>
                        <div className="stock">
                          {p.stock ? "Disponível" : "Esgotado"}{" "}
                          {p.alcohol ? "· 18+" : ""}
                        </div>
                        <div className="between">
                          <strong>{money(p.price)}</strong>
                          <button
                            className="add"
                            disabled={
                              !p.stock ||
                              (cart[p.id] || 0) >= Math.min(100, p.stock)
                            }
                            aria-label={"Adicionar " + p.name}
                            onClick={() => adjust(p, 1)}
                          >
                            <Plus size={20} />
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
              </div>
            )}
          </>
        ) : view === "cart" ? (
          <>
            <button className="quiet" onClick={() => setView("catalog")}>
              <ArrowLeft size={18} /> Catálogo
            </button>
            <h1>Sua sacola</h1>
            {!qty ? (
              <div className="panel">
                Sua sacola está vazia.{" "}
                <button onClick={() => setView("catalog")}>
                  Escolher bebidas
                </button>
              </div>
            ) : (
              <div className="checkout">
                <section className="panel">
                  {lines.map(({ p, id, qty }) => (
                    <div className="cartline" key={id}>
                      <div>
                        <strong>{p?.name || "Produto indisponível"}</strong>
                        <p>
                          {p ? money(p.price) : "Remova este item"} ·{" "}
                          {p?.volume}
                        </p>
                      </div>
                      <div className="quantity">
                        <button
                          className="quiet"
                          onClick={() =>
                            p
                              ? adjust(p, -1)
                              : setCart((old) =>
                                  Object.fromEntries(
                                    Object.entries(old).filter(
                                      ([k]) => k !== id,
                                    ),
                                  ),
                                )
                          }
                        >
                          <Minus size={16} />
                        </button>
                        {qty}
                        <button
                          className="quiet"
                          disabled={!p || qty >= Math.min(p.stock, 100)}
                          onClick={() => adjust(p, 1)}
                        >
                          <Plus size={16} />
                        </button>
                      </div>
                    </div>
                  ))}
                  <p className="between">
                    Subtotal <b>{money(sub)}</b>
                  </p>
                  <p className="between">
                    Entrega <b>{money(catalog.fee)}</b>
                  </p>
                  <h2 className="between">
                    Total <b>{money(total)}</b>
                  </h2>
                  {invalid && (
                    <p className="notice">
                      Ajuste os itens indisponíveis antes de enviar.
                    </p>
                  )}
                </section>
                <form className="panel final" onSubmit={submit}>
                  <h2>Dados da entrega</h2>
                  {[
                    ["name", "Nome"],
                    ["phone", "Telefone com DDD (apenas números)"],
                    ["address", "Rua, número, bairro e cidade"],
                  ].map(([k, label]) => (
                    <label key={k}>
                      {label}
                      <input
                        required
                        maxLength={
                          k === "address" ? 240 : k === "phone" ? 11 : 80
                        }
                        value={form[k]}
                        onChange={(e) =>
                          setForm({ ...form, [k]: e.target.value })
                        }
                      />
                    </label>
                  ))}
                  <label>
                    Pagamento no recebimento
                    <select
                      value={form.payment}
                      onChange={(e) =>
                        setForm({ ...form, payment: e.target.value })
                      }
                    >
                      {["Pix", "Cartão", "Dinheiro"].map((p) => (
                        <option key={p}>{p}</option>
                      ))}
                    </select>
                  </label>
                  {lines.some((l) => l.p?.alcohol) ? (
                    <label className="check">
                      <input
                        type="checkbox"
                        required
                        checked={form.adult}
                        onChange={(e) =>
                          setForm({ ...form, adult: e.target.checked })
                        }
                      />{" "}
                      Confirmo ter 18 anos ou mais. A loja deve verificar
                      documento na entrega.
                    </label>
                  ) : null}
                  <button className="primary" disabled={busy || invalid}>
                    {busy ? "Enviando…" : "Enviar pedido · " + money(total)}
                  </button>
                </form>
              </div>
            )}
          </>
        ) : (
          <>
            <button className="quiet" onClick={() => setView("catalog")}>
              <ArrowLeft size={18} /> Catálogo
            </button>
            <section className="panel tracking">
              <h1>{order?.status || "Consultando pedido"}</h1>
              {order && (
                <>
                  <p>
                    Pedido #{order.id.slice(0, 8)} · {money(order.total)}
                  </p>
                  {order.step !== -1 &&
                    steps.map((s, i) => (
                      <div
                        className={"stage " + (i <= order.step ? "done" : "")}
                        key={s}
                      >
                        <CheckCircle2 />
                        {s}
                      </div>
                    ))}
                  {order.items.map((item, i) => (
                    <p key={i}>
                      {item.qty} × {item.name} · {item.volume}
                    </p>
                  ))}
                </>
              )}
            </section>
          </>
        )}
      </main>
      <footer>
        i-beer · Entrega local. Venda de bebidas alcoólicas somente a adultos.
      </footer>
    </>
  );
}
const blank = {
  name: "",
  category: "",
  volume: "",
  price: "",
  stock: "",
  image: "",
  alcohol: false,
  active: true,
};
function Admin() {
  const [key, setKey] = useState(""),
    [logged, setLogged] = useState(false),
    [products, setProducts] = useState([]),
    [orders, setOrders] = useState([]),
    [tab, setTab] = useState("orders"),
    [error, setError] = useState(""),
    [edit, setEdit] = useState(null),
    [busy, setBusy] = useState(false);
  const activeKey = useRef("");
  async function load(k = activeKey.current) {
    const [p, o] = await Promise.all([
      api("/admin/products", { key: k }),
      api("/admin/orders", { key: k }),
    ]);
    if (activeKey.current === k) {
      setProducts(p);
      setOrders(o);
    }
  }
  useEffect(() => {
    if (!logged) return;
    const s = io(base, { auth: { key: activeKey.current } }),
      update = () => load().catch((e) => setError(e.message));
    s.on("orders", update);
    s.on("catalog", update);
    const timer = setInterval(update, 15000);
    return () => {
      s.disconnect();
      clearInterval(timer);
    };
  }, [logged]);
  async function login(e) {
    e.preventDefault();
    activeKey.current = key;
    try {
      await load(key);
      setLogged(true);
      setKey("");
      setError("");
    } catch (e) {
      activeKey.current = "";
      setError(e.message);
    }
  }
  const perform = async (fn) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await fn();
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  async function save(e) {
    e.preventDefault();
    await perform(async () => {
      const { id, expectedStock, ...fields } = edit;
      await api("/admin/products" + (id ? "/" + id : ""), {
        method: id ? "PATCH" : "POST",
        key: activeKey.current,
        data: {
          ...fields,
          price: Math.round(Number(edit.price) * 100),
          stock: Number(edit.stock),
          expectedStock,
        },
      });
      setEdit(null);
    });
  }
  const change = (o, step) =>
    perform(async () => {
      if (
        step === -1 &&
        !confirm("Cancelar pedido e devolver produtos ao estoque?")
      )
        return;
      const verifiedAdult =
        step === 3 && o.items.some((i) => i.alcohol)
          ? confirm(
              "O entregador confirmou documento e maioridade do destinatário?",
            )
          : false;
      if (step === 3 && o.items.some((i) => i.alcohol) && !verifiedAdult)
        return;
      await api("/admin/orders/" + o.id, {
        method: "PATCH",
        key: activeKey.current,
        data: { step, verifiedAdult },
      });
    });
  if (!logged)
    return (
      <main className="login">
        <Logo />
        <form className="panel" onSubmit={login}>
          <h1>Entrar na loja</h1>
          <p>Use a chave administrativa configurada na API.</p>
          <label>
            Chave de acesso
            <input
              type="password"
              required
              value={key}
              onChange={(e) => setKey(e.target.value)}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="primary">Entrar</button>
        </form>
      </main>
    );
  const open = orders.filter((o) => o.step >= 0 && o.step < 3),
    done = orders.filter((o) => o.step === 3);
  return (
    <>
      <header>
        <Logo />
        <nav>
          <button
            className="quiet"
            onClick={() => {
              activeKey.current = "";
              setLogged(false);
              setProducts([]);
              setOrders([]);
              setEdit(null);
            }}
          >
            <LogOut size={18} /> Sair
          </button>
        </nav>
      </header>
      <main>
        <h1>Gestão da distribuidora</h1>
        <div className="metrics">
          <div>
            <small>Pedidos abertos</small>
            <strong>{open.length}</strong>
          </div>
          <div>
            <small>Produtos ativos</small>
            <strong>{products.filter((p) => p.active).length}</strong>
          </div>
          <div>
            <small>Entregues (últimos 250 carregados)</small>
            <strong>{money(done.reduce((s, o) => s + o.total, 0))}</strong>
          </div>
        </div>
        <div className="categories">
          <button
            className={tab === "orders" ? "selected" : "quiet"}
            onClick={() => setTab("orders")}
          >
            <ClipboardList size={18} /> Pedidos
          </button>
          <button
            className={tab === "products" ? "selected" : "quiet"}
            onClick={() => setTab("products")}
          >
            <Package size={18} /> Estoque
          </button>
        </div>
        {error && (
          <p className="notice" role="alert">
            {error}
          </p>
        )}
        {tab === "orders" ? (
          <div className="ordergrid">
            {orders.map((o) => (
              <article className="panel" key={o.id}>
                <p className="between">
                  <b>#{o.id.slice(0, 8)}</b>
                  <small>{o.status}</small>
                </p>
                <h3>{o.name}</h3>
                <p>
                  {o.phone}
                  <br />
                  {o.address}
                </p>
                {o.items.map((i) => (
                  <p key={i.id}>
                    {i.qty} × {i.name} {i.volume}
                  </p>
                ))}
                <h3>
                  {money(o.total)} · {o.payment}
                </h3>
                {o.step >= 0 && o.step < 3 && (
                  <div className="categories">
                    <button
                      disabled={busy}
                      onClick={() => change(o, o.step + 1)}
                      className="primary"
                    >
                      {["Separar", "Despachar", "Confirmar entrega"][o.step]}
                    </button>
                    {o.step < 2 && (
                      <button
                        className="quiet"
                        disabled={busy}
                        onClick={() => change(o, -1)}
                      >
                        Cancelar
                      </button>
                    )}
                  </div>
                )}
              </article>
            ))}
            {!orders.length && <p>Nenhum pedido recebido.</p>}
          </div>
        ) : (
          <>
            <button className="primary" onClick={() => setEdit({ ...blank })}>
              <Plus size={18} /> Novo produto
            </button>
            {edit && (
              <form className="panel editor" onSubmit={save}>
                <h2>{edit.id ? "Editar produto" : "Novo produto"}</h2>
                <div className="fields">
                  {[
                    ["name", "Nome"],
                    ["category", "Categoria"],
                    ["volume", "Volume"],
                    ["price", "Preço (R$)"],
                    ["stock", "Estoque"],
                    ["image", "URL HTTPS da foto"],
                  ].map(([k, label]) => (
                    <label key={k}>
                      {label}
                      <input
                        required={k !== "image"}
                        type={
                          ["price", "stock"].includes(k) ? "number" : "text"
                        }
                        min={k === "price" ? 0.01 : 0}
                        step={k === "price" ? 0.01 : 1}
                        value={edit[k]}
                        onChange={(e) =>
                          setEdit({ ...edit, [k]: e.target.value })
                        }
                      />
                    </label>
                  ))}
                </div>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={edit.alcohol}
                    onChange={(e) =>
                      setEdit({ ...edit, alcohol: e.target.checked })
                    }
                  />{" "}
                  Contém álcool
                </label>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={edit.active}
                    onChange={(e) =>
                      setEdit({ ...edit, active: e.target.checked })
                    }
                  />{" "}
                  Publicado no catálogo
                </label>
                <div className="categories">
                  <button className="primary" disabled={busy}>
                    Salvar
                  </button>
                  <button
                    type="button"
                    className="quiet"
                    onClick={() => setEdit(null)}
                  >
                    Fechar
                  </button>
                </div>
              </form>
            )}
            <div className="panel table">
              <table>
                <thead>
                  <tr>
                    <th>Produto</th>
                    <th>Preço</th>
                    <th>Estoque</th>
                    <th>Situação</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((p) => (
                    <tr key={p.id}>
                      <td>
                        {p.name} · {p.volume}
                      </td>
                      <td>{money(p.price)}</td>
                      <td>{p.stock}</td>
                      <td>{p.active ? "Ativo" : "Oculto"}</td>
                      <td>
                        <button
                          className="quiet"
                          onClick={() =>
                            setEdit({
                              ...p,
                              price: (p.price / 100).toFixed(2),
                              expectedStock: p.stock,
                              alcohol: !!p.alcohol,
                              active: !!p.active,
                            })
                          }
                        >
                          Editar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById("root")).render(
  location.pathname.startsWith("/admin") ? <Admin /> : <Shop />,
);
