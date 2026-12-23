import React, { useState, useEffect, useContext, createContext } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  Image,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { io } from "socket.io-client";
const url = (
  process.env.EXPO_PUBLIC_API_URL || "http://localhost:3000"
).replace(/\/$/, "");
const context = createContext(),
  Stack = createNativeStackNavigator(),
  green = "#183e2f",
  bg = "#f5f7f1";
const money = (n) => "R$ " + (n / 100).toFixed(2).replace(".", ",");
async function api(path, data) {
  const r = await fetch(
    url + path,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {},
  );
  const value = await r.json();
  if (!r.ok) throw Error(value.error);
  return value;
}
function Btn({ label, onPress, light, disabled }) {
  return (
    <Pressable
      disabled={disabled}
      accessibilityRole="button"
      onPress={onPress}
      style={[
        s.button,
        light && { backgroundColor: "#e5ece3" },
        disabled && { opacity: 0.4 },
      ]}
    >
      <Text
        style={{
          color: light ? green : "white",
          fontWeight: "800",
          textAlign: "center",
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
function Page({ children, bottom }) {
  return (
    <SafeAreaView
      edges={["bottom", "left", "right"]}
      style={{ flex: 1, backgroundColor: bg }}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 18, gap: 14 }}
      >
        {children}
      </ScrollView>
      {bottom && (
        <View style={{ padding: 16, backgroundColor: "white" }}>{bottom}</View>
      )}
    </SafeAreaView>
  );
}
function Home({ navigation: n }) {
  const { products, cart, adjust, last, fee, error, refresh } =
    useContext(context);
  const [category, setCategory] = useState("Todos"),
    [search, setSearch] = useState("");
  const qty = Object.values(cart).reduce((a, b) => a + b, 0);
  return (
    <Page
      bottom={
        qty > 0 && (
          <Btn
            label={"Ver sacola · " + qty + " itens"}
            onPress={() => n.navigate("Sacola")}
          />
        )
      }
    >
      <View style={s.hero}>
        <Text style={{ color: "#ffdc80", fontSize: 14, fontWeight: "700" }}>
          ENTREGA DE BEBIDAS
        </Text>
        <Text style={[s.title, { color: "white" }]}>Abasteça seu dia.</Text>
        <Text style={{ color: "white" }}>Taxa de entrega {money(fee)}</Text>
      </View>
      {!!last && (
        <Btn
          light
          label="Acompanhar último pedido"
          onPress={() => n.navigate("Pedido", { id: last })}
        />
      )}
      {!!error && (
        <>
          <Text>{error}</Text>
          <Btn label="Tentar novamente" onPress={refresh} />
        </>
      )}
      <TextInput
        style={s.input}
        value={search}
        onChangeText={setSearch}
        placeholder="Buscar bebida"
        placeholderTextColor="#727e70"
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8 }}
      >
        {["Todos", ...new Set(products.map((p) => p.category))].map((c) => (
          <Btn
            key={c}
            label={c}
            light={category !== c}
            onPress={() => setCategory(c)}
          />
        ))}
      </ScrollView>
      <Text style={s.h}>Catálogo</Text>
      {products
        .filter(
          (p) =>
            (category === "Todos" || p.category === category) &&
            p.name.toLowerCase().includes(search.toLowerCase()),
        )
        .map((p) => (
          <View key={p.id} style={[s.card, s.row]}>
            <View style={s.photo}>
              {p.image ? (
                <Image
                  source={{ uri: p.image }}
                  style={{ width: 78, height: 78, borderRadius: 12 }}
                  resizeMode="contain"
                />
              ) : (
                <Text style={{ fontWeight: "800", color: green }}>
                  {p.volume}
                </Text>
              )}
            </View>
            <View style={{ flex: 1, gap: 5 }}>
              <Text style={s.bold}>{p.name}</Text>
              <Text>
                {p.volume} {p.alcohol ? "· 18+" : ""}
              </Text>
              <Text style={s.bold}>{money(p.price)}</Text>
              <Text style={{ color: "#647464" }}>
                {p.stock ? "Disponível" : "Esgotado"}
              </Text>
            </View>
            <Btn
              label={cart[p.id] ? "+" + cart[p.id] : "+"}
              disabled={!p.stock || (cart[p.id] || 0) >= Math.min(100, p.stock)}
              onPress={() => adjust(p, 1)}
            />
          </View>
        ))}
    </Page>
  );
}
function Cart({ navigation: n }) {
  const { products, cart, adjust, remove, reset, fee, remember } =
    useContext(context);
  const [form, setForm] = useState({
      name: "",
      phone: "",
      address: "",
      payment: "Pix",
      adult: false,
    }),
    [busy, setBusy] = useState(false);
  const lines = Object.entries(cart).map(([id, qty]) => ({
    id,
    qty,
    p: products.find((p) => p.id === id),
  }));
  const total = lines.reduce((sum, l) => sum + (l.p?.price || 0) * l.qty, fee),
    invalid = lines.some((l) => !l.p || l.qty > l.p.stock);
  if (!lines.length)
    return (
      <Page>
        <Text style={s.h}>Sua sacola está vazia</Text>
        <Btn label="Voltar" onPress={() => n.popToTop()} />
      </Page>
    );
  async function submit() {
    if (busy || invalid) return;
    setBusy(true);
    try {
      const o = await api("/orders", {
        ...form,
        total,
        items: lines.map(({ id, qty }) => ({ id, qty })),
      });
      remember(o.id);
      reset();
      n.reset({
        index: 1,
        routes: [{ name: "Início" }, { name: "Pedido", params: { id: o.id } }],
      });
    } catch (e) {
      Alert.alert("Pedido", e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page
      bottom={
        <Btn
          disabled={busy || invalid}
          label={busy ? "Enviando…" : "Enviar pedido · " + money(total)}
          onPress={submit}
        />
      }
    >
      {lines.map(({ id, p, qty }) => (
        <View style={[s.card, s.row]} key={id}>
          <View style={{ flex: 1 }}>
            <Text style={s.bold}>{p?.name || "Indisponível"}</Text>
            <Text>{p ? money(p.price * qty) : "Remova o item"}</Text>
          </View>
          <Btn
            light
            label="−"
            onPress={() => (p ? adjust(p, -1) : remove(id))}
          />
          <Text>{qty}</Text>
          <Btn
            light
            label="+"
            disabled={!p || qty >= Math.min(p.stock, 100)}
            onPress={() => adjust(p, 1)}
          />
        </View>
      ))}
      {invalid && <Text>Ajuste o estoque antes de enviar.</Text>}
      <Text style={s.h}>Entrega · {money(fee)}</Text>
      {[
        ["name", "Seu nome"],
        ["phone", "Telefone somente números"],
        ["address", "Rua, número, bairro e cidade"],
      ].map(([k, label]) => (
        <TextInput
          key={k}
          style={s.input}
          placeholder={label}
          placeholderTextColor="#687567"
          value={form[k]}
          keyboardType={k === "phone" ? "phone-pad" : "default"}
          maxLength={k === "phone" ? 11 : k === "address" ? 240 : 80}
          onChangeText={(v) => setForm((f) => ({ ...f, [k]: v }))}
        />
      ))}
      <Text style={s.h}>Pague no recebimento</Text>
      <View style={s.row}>
        {["Pix", "Cartão", "Dinheiro"].map((p) => (
          <Btn
            key={p}
            label={p}
            light={form.payment !== p}
            onPress={() => setForm((f) => ({ ...f, payment: p }))}
          />
        ))}
      </View>
      {lines.some((l) => l.p?.alcohol) && (
        <>
          <Btn
            light={!form.adult}
            label={
              form.adult
                ? "✓ Confirmo ter 18 anos ou mais"
                : "Confirmar maioridade (18+)"
            }
            onPress={() => setForm((f) => ({ ...f, adult: !f.adult }))}
          />
          <Text>Documento deverá ser verificado na entrega.</Text>
        </>
      )}
    </Page>
  );
}
function Track({ route, navigation: n }) {
  const { id } = route.params,
    [order, set] = useState(null),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    async function update() {
      try {
        const o = await api("/orders/" + id);
        if (active) {
          set(o);
          setError("");
        }
      } catch (e) {
        if (active) setError("Sem atualização. Tentando novamente…");
      }
    }
    const socket = io(url, { auth: { id } });
    socket.on("order", update);
    socket.on("connect", update);
    update();
    const t = setInterval(update, 15000);
    return () => {
      active = false;
      socket.disconnect();
      clearInterval(t);
    };
  }, [id]);
  return (
    <Page>
      <Text>Pedido #{id.slice(0, 8)}</Text>
      {error && <Text>{error}</Text>}
      {!order ? (
        <ActivityIndicator />
      ) : (
        <>
          <Text style={s.title}>{order.status}</Text>
          {order.step !== -1 && (
            <View style={s.card}>
              {["Recebido", "Separando", "Saiu para entrega", "Entregue"].map(
                (x, i) => (
                  <Text
                    key={x}
                    style={{
                      fontSize: 17,
                      color: i <= order.step ? green : "#899388",
                      fontWeight: i <= order.step ? "700" : "400",
                      paddingVertical: 6,
                    }}
                  >
                    {i <= order.step ? "●" : "○"} {x}
                  </Text>
                ),
              )}
            </View>
          )}
          {order.items.map((p, i) => (
            <Text key={i}>
              {p.qty} × {p.name} · {p.volume}
            </Text>
          ))}
          <Text style={s.bold}>{money(order.total)}</Text>
        </>
      )}
      <Btn label="Voltar ao catálogo" onPress={() => n.popToTop()} />
    </Page>
  );
}
export default function App() {
  const [catalog, setCatalog] = useState({ products: [], fee: 600 }),
    [cart, setCart] = useState({}),
    [last, setLast] = useState(""),
    [error, setError] = useState("");
  async function refresh() {
    try {
      setCatalog(await api("/catalog"));
      setError("");
    } catch {
      setError(
        "Não foi possível acessar o catálogo. Confira a conexão e o endereço da API.",
      );
    }
  }
  useEffect(() => {
    refresh();
    AsyncStorage.getItem("ibeer:last:" + url)
      .then(setLast)
      .catch(() => {});
    const socket = io(url);
    socket.on("catalog", refresh);
    socket.on("connect", refresh);
    const t = setInterval(refresh, 30000);
    return () => {
      clearInterval(t);
      socket.disconnect();
    };
  }, []);
  function adjust(p, delta) {
    setCart((old) => {
      const n = Math.max(0, Math.min(100, p.stock, (old[p.id] || 0) + delta)),
        next = { ...old };
      if (n) next[p.id] = n;
      else delete next[p.id];
      return next;
    });
  }
  function remove(id) {
    setCart((old) =>
      Object.fromEntries(Object.entries(old).filter(([k]) => k !== id)),
    );
  }
  function remember(id) {
    setLast(id);
    AsyncStorage.setItem("ibeer:last:" + url, id).catch(() => {});
  }
  return (
    <SafeAreaProvider>
      <context.Provider
        value={{
          ...catalog,
          cart,
          adjust,
          remove,
          last,
          remember,
          reset: () => setCart({}),
          error,
          refresh,
        }}
      >
        <NavigationContainer>
          <Stack.Navigator
            screenOptions={{
              headerStyle: { backgroundColor: bg },
              headerTintColor: green,
              headerShadowVisible: false,
            }}
          >
            <Stack.Screen
              name="Início"
              component={Home}
              options={{ title: "i·beer" }}
            />
            <Stack.Screen name="Sacola" component={Cart} />
            <Stack.Screen name="Pedido" component={Track} />
          </Stack.Navigator>
        </NavigationContainer>
      </context.Provider>
    </SafeAreaProvider>
  );
}
const s = StyleSheet.create({
  title: { fontSize: 32, fontWeight: "900", color: green, letterSpacing: -1 },
  h: { fontSize: 22, fontWeight: "800", color: green },
  bold: { fontSize: 16, fontWeight: "800", color: green },
  hero: { backgroundColor: green, borderRadius: 24, padding: 23, gap: 12 },
  card: { backgroundColor: "white", borderRadius: 20, padding: 14, gap: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  photo: {
    width: 78,
    height: 78,
    borderRadius: 12,
    backgroundColor: "#e5ece3",
    alignItems: "center",
    justifyContent: "center",
  },
  input: {
    padding: 15,
    backgroundColor: "white",
    borderRadius: 12,
    fontSize: 16,
    color: green,
  },
  button: { backgroundColor: green, padding: 13, borderRadius: 12 },
});
