// JARVIS backend — zero dependencies, only Node.js built-ins.
// Serves the static web UI and proxies a couple of "skills" (currently: news)
// so the browser never needs to fight CORS or hide API keys client-side.
import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.join(__dirname, "..", "web");
const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

// News sources: plain RSS feeds. First one that responds wins.
const NEWS_FEEDS = [
  { name: "Tagesschau", url: "https://www.tagesschau.de/xml/rss2/" },
  { name: "heise", url: "https://www.heise.de/rss/heise-atom.xml" },
];

function decodeEntities(str) {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .trim();
}

function extractTag(block, tag) {
  const match = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  return match ? decodeEntities(match[1]) : "";
}

function parseRss(xml, limit = 8) {
  const items = [...xml.matchAll(/<item[^>]*>([\s\S]*?)<\/item>/gi)].slice(0, limit);
  return items.map((m) => {
    const block = m[1];
    return {
      title: extractTag(block, "title"),
      summary: extractTag(block, "description"),
      link: extractTag(block, "link"),
      pubDate: extractTag(block, "pubDate"),
    };
  });
}

async function fetchNews(limit = 8) {
  let lastError;
  for (const feed of NEWS_FEEDS) {
    try {
      const res = await fetch(feed.url, {
        headers: { "user-agent": "jarvis-assistant/1.0" },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) throw new Error(`${feed.name} antwortete mit ${res.status}`);
      const xml = await res.text();
      const items = parseRss(xml, limit).filter((i) => i.title);
      if (items.length) return { source: feed.name, items };
      throw new Error(`${feed.name} lieferte keine Meldungen`);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError ?? new Error("Keine Nachrichtenquelle erreichbar");
}

async function serveStatic(req, res) {
  const urlPath = decodeURIComponent(req.url.split("?")[0]);
  const relPath = urlPath === "/" ? "/index.html" : urlPath;
  const filePath = path.join(WEB_DIR, relPath);

  if (!filePath.startsWith(WEB_DIR)) {
    res.writeHead(403).end("Forbidden");
    return;
  }

  try {
    const data = await readFile(filePath);
    const ext = path.extname(filePath);
    res.writeHead(200, { "content-type": MIME[ext] ?? "application/octet-stream" });
    res.end(data);
  } catch {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("Not found");
  }
}

const server = http.createServer(async (req, res) => {
  if (req.url.startsWith("/api/news")) {
    try {
      const url = new URL(req.url, "http://localhost");
      const limit = Math.min(Number(url.searchParams.get("limit")) || 6, 15);
      const data = await fetchNews(limit);
      res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(data));
    } catch (err) {
      res.writeHead(502, { "content-type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ error: err.message ?? "Unbekannter Fehler" }));
    }
    return;
  }

  await serveStatic(req, res);
});

server.listen(PORT, () => {
  console.log(`JARVIS backend läuft auf http://localhost:${PORT}`);
});
