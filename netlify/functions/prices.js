// Sapa price server. The Twelve Data key lives ONLY here, as an environment variable.
// Netlify: Site configuration > Environment variables > TWELVE_KEY (required), PAIRS (optional).
let cache = { t: 0, body: null };

const reply = (code, body) => ({
  statusCode: code,
  headers: {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "public, max-age=30",
    "Netlify-CDN-Cache-Control": "public, s-maxage=60, stale-while-revalidate=30",
  },
  body: JSON.stringify(body),
});

exports.handler = async () => {
  const KEY = process.env.TWELVE_KEY;
  if (!KEY) return reply(500, { error: "Server key is not set" });
  const pairs = (process.env.PAIRS || "EUR/USD,GBP/USD,USD/JPY,AUD/USD")
    .split(",").map((s) => s.trim().toUpperCase()).filter(Boolean).slice(0, 6);

  if (cache.body && Date.now() - cache.t < 55000) return reply(200, cache.body);

  try {
    const url = "https://api.twelvedata.com/time_series?symbol=" + encodeURIComponent(pairs.join(",")) +
      "&interval=1min&outputsize=200&timezone=UTC&apikey=" + KEY;
    const j = await (await fetch(url)).json();
    const out = {}, times = {};
    pairs.forEach((p) => {
      const d = pairs.length === 1 ? j : j[p];
      if (d && Array.isArray(d.values)) {
        out[p] = d.values.map((v) => +v.close).reverse();
        times[p] = d.values.map((v) => v.datetime).reverse();
      }
    });
    if (!Object.keys(out).length) throw new Error(j.message || "No data");
    cache = { t: Date.now(), body: { updated: Date.now(), pairs: out, times } };
    return reply(200, cache.body);
  } catch (e) {
    if (cache.body) return reply(200, cache.body); // serve last good data
    return reply(502, { error: "Price data unavailable" });
  }
};
