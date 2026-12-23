import { seed } from "./domain.js";
export async function database(url, file, seedDemo = true) {
  let query, transaction, close;
  if (url) {
    const { createPool } = await import("mysql2/promise");
    const pool = createPool(url);
    const run = async (c, q, a = []) => (await c.execute(q, a))[0];
    query = (q, a) => run(pool, q, a);
    transaction = async (fn) => {
      const con = await pool.getConnection();
      try {
        await con.beginTransaction();
        const result = await fn((q, a) => run(con, q, a), true);
        await con.commit();
        return result;
      } catch (e) {
        await con.rollback();
        throw e;
      } finally {
        con.release();
      }
    };
    close = () => pool.end();
  } else {
    const { DatabaseSync } = await import("node:sqlite");
    const db = new DatabaseSync(file || "ibeer.sqlite");
    const run = async (q, a = []) =>
      /^SELECT/i.test(q) ? db.prepare(q).all(...a) : db.prepare(q).run(...a);
    let tail = Promise.resolve();
    const serial = (fn) => {
      const result = tail.then(fn);
      tail = result.catch(() => {});
      return result;
    };
    query = (q, a) => serial(() => run(q, a));
    transaction = (fn) =>
      serial(async () => {
        db.exec("BEGIN IMMEDIATE");
        try {
          const result = await fn(run, false);
          db.exec("COMMIT");
          return result;
        } catch (e) {
          db.exec("ROLLBACK");
          throw e;
        }
      });
    close = () => db.close();
  }
  await query(
    "CREATE TABLE IF NOT EXISTS ibeer_products (id VARCHAR(36) PRIMARY KEY,name VARCHAR(80) NOT NULL,category VARCHAR(40) NOT NULL,volume VARCHAR(30) NOT NULL,price INT NOT NULL,stock INT NOT NULL,image VARCHAR(500) NOT NULL,alcohol INT NOT NULL,active INT NOT NULL)",
  );
  await query(
    "CREATE TABLE IF NOT EXISTS ibeer_orders (id VARCHAR(36) PRIMARY KEY,created BIGINT NOT NULL,step INT NOT NULL,payload TEXT NOT NULL)",
  );
  await query("CREATE TABLE IF NOT EXISTS ibeer_settings (id INT PRIMARY KEY)");
  await transaction(async (q) => {
    if ((await q("SELECT id FROM ibeer_settings WHERE id=1")).length) return;
    for (const p of seedDemo ? seed : [])
      await q(
        "INSERT INTO ibeer_products (id,name,category,volume,price,stock,image,alcohol,active) VALUES (?,?,?,?,?,?,?,?,?)",
        [
          p.id,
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
    await q("INSERT INTO ibeer_settings (id) VALUES (1)");
  });
  return { query, transaction, close };
}
export const changed = (result) =>
  Number(result.affectedRows ?? result.changes);
