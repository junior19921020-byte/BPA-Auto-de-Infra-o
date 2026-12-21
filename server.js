"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.K_SERVICE ? "0.0.0.0" : "127.0.0.1";
const ROOT = __dirname;

try {
  process.loadEnvFile?.(path.join(ROOT, ".env"));
} catch (err) {
  if (err?.code !== "ENOENT") throw err;
}

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8"
};

const BLOCKED_FILES = new Set([
  "server.js",
  "package.json",
  "package-lock.json",
  "firestore.rules",
  "firebase-blueprint.json",
  "firebase-applet-config.json"
]);

function sendJson(res, status, data, cacheControl = "no-store") {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": cacheControl,
    "X-Content-Type-Options": "nosniff"
  });
  res.end(JSON.stringify(data));
}

function pickComp(components, types, useShort = false) {
  if (!Array.isArray(components)) return "";
  for (const t of types) {
    const found = components.find((c) => Array.isArray(c.types) && c.types.includes(t));
    if (found) {
      if (useShort) return found.shortText || found.short_name || found.longText || found.long_name || "";
      return found.longText || found.long_name || found.shortText || found.short_name || "";
    }
  }
  return "";
}

function parseReverseGeocodeResult(result, topPlusCode = null) {
  const comps = result?.addressComponents || result?.address_components || [];
  const municipio = pickComp(comps, ["administrative_area_level_2", "locality"]);
  const uf = pickComp(comps, ["administrative_area_level_1"], true);
  const bairro = pickComp(comps, ["sublocality_level_1", "sublocality", "neighborhood"]);
  const logradouro = pickComp(comps, ["route"]);
  const numero = pickComp(comps, ["street_number"]);
  const cep = pickComp(comps, ["postal_code"]);
  const formattedAddress = result?.formattedAddress || result?.formatted_address || "";
  const plusCode =
    result?.plusCode?.compoundCode ||
    result?.plus_code?.compound_code ||
    topPlusCode?.compoundCode ||
    topPlusCode?.compound_code ||
    result?.plusCode?.globalCode ||
    result?.plus_code?.global_code ||
    topPlusCode?.globalCode ||
    topPlusCode?.global_code ||
    "";

  const via = [logradouro, numero && numero !== "S/N" ? `nº ${numero}` : ""].filter(Boolean).join(", ");
  const refParts = [via, bairro && `Bairro ${bairro}`, cep && `CEP ${cep}`].filter(Boolean);
  const referencia = refParts.length
    ? refParts.join(" — ")
    : (formattedAddress || (plusCode ? `Plus Code ${plusCode}` : ""));

  return {
    municipio,
    uf,
    bairro,
    logradouro,
    numero,
    cep,
    formattedAddress,
    plusCode,
    referencia
  };
}

async function handleReverseGeocode(res, searchParams) {
  const rawLat = String(searchParams.get("lat") || "").trim().replace(",", ".");
  const rawLng = String(searchParams.get("lng") || "").trim().replace(",", ".");
  const lat = Number(rawLat);
  const lng = Number(rawLng);

  if (!rawLat || !rawLng || !Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return sendJson(res, 400, { error: "Coordenadas inválidas. Informe latitude (-90 a 90) e longitude (-180 a 180)." });
  }

  const apiKey = process.env.GOOGLE_MAPS_API_KEY || "";
  if (!apiKey) {
    return sendJson(res, 500, { error: "Serviço de identificação de endereço não configurado no servidor." });
  }

  try {
    // Source: Google Maps Platform Code Assist — Geocoding API v4 Reverse Geocoding
    const u4 = new URL("https://geocode.googleapis.com/v4/geocode/location");
    u4.searchParams.set("location.latitude", lat.toFixed(6));
    u4.searchParams.set("location.longitude", lng.toFixed(6));
    u4.searchParams.set("languageCode", "pt-BR");
    u4.searchParams.set("regionCode", "BR");

    const r4 = await fetch(u4, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": "results.placeId,results.formattedAddress,results.addressComponents,results.types,plusCode",
        "X-Goog-Maps-Solution-ID": "gmp_git_agentskills_v1"
      }
    });

    if (r4.ok) {
      const d4 = await r4.json().catch(() => ({}));
      const first = d4?.results?.[0];
      if (!first) {
        return sendJson(res, 404, { error: "Nenhum endereço encontrado para estas coordenadas." });
      }
      return sendJson(res, 200, {
        ok: true,
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        ...parseReverseGeocodeResult(first, d4.plusCode)
      });
    }

    if (r4.status === 429) {
      return sendJson(res, 429, { error: "Limite diário de identificação de endereço atingido. Preencha o município manualmente e tente mais tarde." });
    }

    // Fallback único para endpoint v3 caso a chave não responda no v4
    const u3 = new URL("https://maps.googleapis.com/maps/api/geocode/json");
    u3.searchParams.set("latlng", `${lat.toFixed(6)},${lng.toFixed(6)}`);
    u3.searchParams.set("language", "pt-BR");
    u3.searchParams.set("region", "BR");
    u3.searchParams.set("key", apiKey);

    const r3 = await fetch(u3, { method: "GET" });
    const d3 = await r3.json().catch(() => ({}));
    if (r3.ok && d3?.status === "OK" && d3?.results?.[0]) {
      return sendJson(res, 200, {
        ok: true,
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        ...parseReverseGeocodeResult(d3.results[0], d3.plus_code)
      });
    }
    if (d3?.status === "ZERO_RESULTS") {
      return sendJson(res, 404, { error: "Nenhum endereço encontrado para estas coordenadas." });
    }
    if (d3?.status === "OVER_DAILY_LIMIT" || d3?.status === "OVER_QUERY_LIMIT" || r3.status === 429) {
      return sendJson(res, 429, { error: "Limite diário de identificação de endereço atingido. Preencha o município manualmente." });
    }
    if (d3?.status === "REQUEST_DENIED" || r4.status === 403) {
      return sendJson(res, 403, { error: "Serviço de geolocalização recusado pela configuração da chave no servidor." });
    }
    return sendJson(res, 502, { error: "Não foi possível identificar o endereço automaticamente neste momento." });
  } catch {
    return sendJson(res, 502, { error: "Falha ao conectar ao serviço de identificação de endereço." });
  }
}

function resolveSafePath(urlPathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPathname);
  } catch {
    return null;
  }
  const clean = decoded === "/" ? "/index.html" : decoded;
  const rel = path.normalize(clean).replace(/^(\.\.(\/|\\|$))+/, "").replace(/^[/\\]+/, "");
  if (!rel) return path.join(ROOT, "index.html");

  const parts = rel.split(/[/\\]+/);
  if (parts.some((p) => p.startsWith("."))) return null;
  if (parts.length === 1 && BLOCKED_FILES.has(parts[0].toLowerCase())) return null;

  const fullPath = path.resolve(ROOT, rel);
  if (!fullPath.startsWith(ROOT + path.sep) && fullPath !== path.join(ROOT, "index.html")) {
    return null;
  }
  return fullPath;
}

const server = http.createServer((req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Method Not Allowed");
    return;
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  } catch {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Bad Request");
    return;
  }

  if (parsedUrl.pathname === "/api/reverse-geocode") {
    if (req.method === "HEAD") {
      res.writeHead(405);
      res.end();
      return;
    }
    handleReverseGeocode(res, parsedUrl.searchParams);
    return;
  }

  const filePath = resolveSafePath(parsedUrl.pathname);
  if (!filePath) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not Found");
    return;
  }

  fs.stat(filePath, (statErr, stats) => {
    if (statErr || !stats.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not Found");
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || "application/octet-stream";
    const base = path.basename(filePath).toLowerCase();
    const cacheControl =
      ext === ".html" || base === "sw.js" || ext === ".webmanifest"
        ? "no-cache"
        : "public, max-age=3600";

    res.writeHead(200, {
      "Content-Type": contentType,
      "Cache-Control": cacheControl,
      "X-Content-Type-Options": "nosniff"
    });

    if (req.method === "HEAD") {
      res.end();
      return;
    }

    const stream = fs.createReadStream(filePath);
    stream.on("error", () => {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
    stream.pipe(res);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`AI-e BPA listening on http://localhost:${PORT}`);
});
