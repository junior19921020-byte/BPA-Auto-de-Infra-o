"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const nodemailer = require("nodemailer");
const { generateAutoPdfBuffer } = require("./lib/pdf-via");

const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.K_SERVICE ? "0.0.0.0" : "127.0.0.1";
const ROOT = __dirname;

try {
  process.loadEnvFile?.(path.join(ROOT, ".env"));
} catch (err) {
  if (err?.code !== "ENOENT") throw err;
}

let FIREBASE_WEB_API_KEY = (process.env.FIREBASE_WEB_API_KEY || "").trim();
if (!FIREBASE_WEB_API_KEY) {
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, "firebase-applet-config.json"), "utf8"));
    FIREBASE_WEB_API_KEY = String(cfg?.apiKey || "").trim();
  } catch { /* fallback handled at verify time */ }
}

const emailRateMap = new Map(); // uid -> [timestamps]
const EMAIL_RATE_MAX = 20;
const EMAIL_RATE_WINDOW_MS = 10 * 60 * 1000;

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

const BLOCKED_DIRS = new Set(["lib", "node_modules"]);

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

const appAnaliseCache = new Map(); // "lat,lng" -> { ts, payload }
const APP_CACHE_TTL_MS = 15 * 60 * 1000;
const APP_CACHE_MAX = 500;
const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter"
];

function pointToSegDistMeters(lat, lng, aLat, aLng, bLat, bLng) {
  const cosLat = Math.cos((lat * Math.PI) / 180);
  const mLat = 111319.4908;
  const mLng = mLat * cosLat;
  const ax = (aLng - lng) * mLng;
  const ay = (aLat - lat) * mLat;
  const bx = (bLng - lng) * mLng;
  const by = (bLat - lat) * mLat;
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lenSq)) : 0;
  return Math.hypot(ax + t * dx, ay + t * dy);
}

function minDistToOverpassElement(lat, lng, el) {
  if (el.type === "node" && Number.isFinite(el.lat) && Number.isFinite(el.lon)) {
    return pointToSegDistMeters(lat, lng, el.lat, el.lon, el.lat, el.lon);
  }
  let minD = Infinity;
  const scanGeom = (geom) => {
    if (!Array.isArray(geom) || !geom.length) return;
    if (geom.length === 1) {
      const p = geom[0];
      const d = pointToSegDistMeters(lat, lng, p.lat, p.lon, p.lat, p.lon);
      if (d < minD) minD = d;
      return;
    }
    for (let i = 0; i < geom.length - 1; i++) {
      const a = geom[i], b = geom[i + 1];
      if (!a || !b) continue;
      const d = pointToSegDistMeters(lat, lng, a.lat, a.lon, b.lat, b.lon);
      if (d < minD) minD = d;
    }
  };
  if (Array.isArray(el.geometry)) scanGeom(el.geometry);
  if (Array.isArray(el.members)) {
    for (const m of el.members) {
      if (Array.isArray(m?.geometry)) scanGeom(m.geometry);
    }
  }
  return minD;
}

function classifyAppElement(tags, distM) {
  const nat = String(tags?.natural || "").toLowerCase();
  const wet = String(tags?.wetland || "").toLowerCase();
  const ww = String(tags?.waterway || "").toLowerCase();
  const nome = String(tags?.name || "").trim();

  if (nat === "spring") {
    return {
      tipo: "Nascente",
      nome: nome || "Nascente mapeada",
      faixaLegal: "Raio mínimo de 50 m (Lei nº 12.651/2012, art. 4º, IV)",
      nivel: distM <= 50 ? "alto" : "medio"
    };
  }
  if (nat === "mangrove" || wet === "mangrove") {
    return {
      tipo: "Manguezal",
      nome: nome || "Área de manguezal",
      faixaLegal: "APP em toda sua extensão (Lei nº 12.651/2012, art. 4º, VII)",
      nivel: distM <= 30 ? "alto" : "medio"
    };
  }
  if (nat === "wetland") {
    return {
      tipo: "Área úmida / várzea / brejo",
      nome: nome || "Área úmida / alagadiça",
      faixaLegal: "Possível APP — verificar vereda/mangue/margem (art. 4º)",
      nivel: distM <= 30 ? "alto" : "medio"
    };
  }
  if (nat === "sand" || nat === "beach" || nat === "coastline") {
    return {
      tipo: "Restinga / Duna / Orla",
      nome: nome || "Feição costeira / restinga",
      faixaLegal: "Possível APP de restinga/duna (Lei nº 12.651/2012, art. 4º, VI)",
      nivel: distM <= 50 ? "medio" : "baixo"
    };
  }
  if (ww) {
    const labelMap = {
      river: "Rio",
      stream: "Igarapé / Córrego",
      canal: "Canal",
      drain: "Vala / Dreno",
      brook: "Riacho"
    };
    return {
      tipo: "Curso d'água",
      nome: nome || labelMap[ww] || "Curso d'água mapeado",
      faixaLegal: "30 m a 500 m conforme largura da calha (Lei nº 12.651/2012, art. 4º, I)",
      nivel: distM <= 50 ? "alto" : "medio"
    };
  }
  if (nat === "water") {
    return {
      tipo: "Lago / Lagoa / Corpo d'água",
      nome: nome || "Corpo d'água mapeado",
      faixaLegal: "30 m a 100 m conforme área/zona (Lei nº 12.651/2012, art. 4º, II/III)",
      nivel: distM <= 50 ? "alto" : "medio"
    };
  }
  return null;
}

async function handleAnaliseApp(res, searchParams) {
  const rawLat = String(searchParams.get("lat") || "").trim().replace(",", ".");
  const rawLng = String(searchParams.get("lng") || "").trim().replace(",", ".");
  const lat = Number(rawLat);
  const lng = Number(rawLng);

  if (!rawLat || !rawLng || !Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return sendJson(res, 400, { error: "Coordenadas inválidas. Informe latitude (-90 a 90) e longitude (-180 a 180)." });
  }

  const cacheKey = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  const cached = appAnaliseCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < APP_CACHE_TTL_MS) {
    return sendJson(res, 200, cached.payload);
  }

  const query = `[out:json][timeout:6];(
    way["waterway"~"^(river|stream|canal|drain|brook)$"](around:200,${lat.toFixed(6)},${lng.toFixed(6)});
    node["natural"="spring"](around:100,${lat.toFixed(6)},${lng.toFixed(6)});
    way["natural"~"^(water|wetland|mangrove|beach|sand|coastline)$"](around:150,${lat.toFixed(6)},${lng.toFixed(6)});
    relation["natural"~"^(water|wetland|mangrove)$"](around:150,${lat.toFixed(6)},${lng.toFixed(6)});
  );out geom qt;`;

  let elements = null;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const resp = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded; charset=utf-8",
          "User-Agent": "AI-e-BPA-PMMA/1.0"
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(6500)
      });
      if (!resp.ok) continue;
      const json = await resp.json().catch(() => null);
      if (json && Array.isArray(json.elements)) {
        elements = json.elements;
        break;
      }
    } catch {
      // tenta próximo espelho Overpass
    }
  }

  if (!elements) {
    return sendJson(res, 200, {
      ok: true,
      status: "indisponivel",
      itens: [],
      avisoLegal: "Consulta online de hidrografia indisponível no momento. Verificar em campo se há curso d'água, nascente, manguezal ou restinga (Lei nº 12.651/2012, art. 4º)."
    });
  }

  const dedup = new Map();
  for (const el of elements) {
    const distM = minDistToOverpassElement(lat, lng, el);
    if (!Number.isFinite(distM) || distM > 250) continue;
    const info = classifyAppElement(el.tags, distM);
    if (!info) continue;
    const key = `${info.tipo}|${info.nome.toLowerCase()}`;
    const roundedDist = Math.round(distM);
    const prev = dedup.get(key);
    if (!prev || roundedDist < prev.distanciaM) {
      dedup.set(key, { ...info, distanciaM: roundedDist });
    }
  }

  const itens = Array.from(dedup.values())
    .sort((a, b) => a.distanciaM - b.distanciaM)
    .slice(0, 5);

  const payload = {
    ok: true,
    status: itens.length ? "encontrado" : "sem_indicios",
    itens,
    avisoLegal: "Indicativo técnico auxiliar (hidrografia OpenStreetMap). Confirmar em campo a calha regular, nascentes, manguezais ou declividade > 45° (Lei nº 12.651/2012, art. 4º)."
  };

  if (appAnaliseCache.size >= APP_CACHE_MAX) {
    const firstKey = appAnaliseCache.keys().next().value;
    if (firstKey !== undefined) appAnaliseCache.delete(firstKey);
  }
  appAnaliseCache.set(cacheKey, { ts: Date.now(), payload });

  return sendJson(res, 200, payload);
}

function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, (m) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[m]));
}

function readJsonBody(req, maxBytes = 6 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let failed = false;
    req.on("data", (chunk) => {
      if (failed) return;
      total += chunk.length;
      if (total > maxBytes) {
        failed = true;
        reject({ status: 413, error: "Arquivo/dados muito grandes para envio (limite 6 MB)." });
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (failed) return;
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject({ status: 400, error: "Corpo da requisição inválido." });
      }
    });
    req.on("error", () => {
      if (!failed) reject({ status: 400, error: "Erro ao ler os dados da requisição." });
    });
  });
}

async function verifyOfficerToken(req) {
  const authHeader = String(req.headers.authorization || "");
  const m = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!m || !FIREBASE_WEB_API_KEY) return null;
  const idToken = m[1].trim();
  if (!idToken || idToken.length > 4096) return null;

  try {
    const resp = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken })
    });
    if (!resp.ok) return null;
    const data = await resp.json().catch(() => ({}));
    const user = data?.users?.[0];
    if (!user?.localId || user.disabled === true || user.emailVerified !== true) return null;
    return { uid: user.localId, email: String(user.email || "").trim() };
  } catch {
    return null;
  }
}

function checkEmailRateLimit(uid) {
  const now = Date.now();
  const cutoff = now - EMAIL_RATE_WINDOW_MS;
  const prev = (emailRateMap.get(uid) || []).filter((t) => t > cutoff);
  if (prev.length >= EMAIL_RATE_MAX) {
    emailRateMap.set(uid, prev);
    return false;
  }
  prev.push(now);
  emailRateMap.set(uid, prev);
  return true;
}

function safeFileNum(auto) {
  return String(auto?.numero || "bpa").replace(/[^A-Za-z0-9_-]/g, "") || "bpa";
}

async function handlePdf(req, res) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendJson(res, err.status || 400, { error: err.error || "Requisição inválida." });
  }
  const auto = body?.auto;
  if (!auto || typeof auto !== "object" || !auto.f) {
    return sendJson(res, 400, { error: "Dados do auto ausentes para gerar o PDF." });
  }
  const modoVia = body?.modoVia === "agentes" ? "agentes" : "autuado";
  try {
    const pdfBuf = await generateAutoPdfBuffer(auto, { modoVia });
    const filename = `via-${modoVia}-${safeFileNum(auto)}.pdf`;
    res.writeHead(200, {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Content-Length": pdfBuf.length,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    });
    res.end(pdfBuf);
  } catch (err) {
    console.error("PDF generation error:", err?.message || err);
    return sendJson(res, 500, { error: "Falha ao gerar o PDF da Via Oficial." });
  }
}

async function handleSendAutoEmail(req, res) {
  const officer = await verifyOfficerToken(req);
  if (!officer) {
    return sendJson(res, 401, {
      error: "Sessão expirada ou não autenticada. Entre com sua conta Google conectado à internet para enviar e-mails."
    });
  }
  if (!checkEmailRateLimit(officer.uid)) {
    return sendJson(res, 429, {
      error: "Limite temporário de envios atingido (20 e-mails a cada 10 minutos). Aguarde alguns minutos e tente novamente."
    });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendJson(res, err.status || 400, { error: err.error || "Requisição inválida." });
  }

  const to = String(body?.to || "").trim();
  if (!to || to.length > 320 || !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(to)) {
    return sendJson(res, 400, { error: "Informe um endereço de e-mail válido para o destinatário." });
  }

  const auto = body?.auto;
  if (!auto || typeof auto !== "object" || !auto.f) {
    return sendJson(res, 400, { error: "Dados do auto ausentes para gerar e enviar o PDF." });
  }

  const smtpUser = String(process.env.SMTP_USER || "junior19921020@gmail.com").trim();
  const smtpPass = String(process.env.SMTP_PASS || "").replace(/\s+/g, "");
  const smtpHost = String(process.env.SMTP_HOST || "smtp.gmail.com").trim();
  const smtpPort = Number(process.env.SMTP_PORT) || 465;
  const fromName = String(process.env.SMTP_FROM_NAME || "Batalhão de Polícia Ambiental — PMMA").trim().replace(/[\r\n"]/g, "");

  if (!smtpPass) {
    return sendJson(res, 500, { error: "Envio de e-mail não configurado no servidor (SMTP_PASS ausente)." });
  }

  const safeNum = safeFileNum(auto);
  // Segurança: o envio por e-mail ao autuado SEMPRE usa a Via do Autuado (sem o anexo interno de documentos pessoais).
  const filename = `via-autuado-${safeNum}.pdf`;
  const subject = String(body?.subject || `Via Oficial — Auto Nº ${auto.numero || ""} (BPA/PMMA)`)
    .replace(/[\r\n]+/g, " ")
    .trim()
    .slice(0, 180);
  const message = String(body?.message || "Segue em anexo a Via Oficial do Auto de Infração Ambiental lavrado pelo Batalhão de Polícia Ambiental (PMMA).")
    .trim()
    .slice(0, 4000);

  let pdfBuf;
  try {
    pdfBuf = await generateAutoPdfBuffer(auto, { modoVia: "autuado" });
  } catch (err) {
    console.error("PDF generation error (email):", err?.message || err);
    return sendJson(res, 500, { error: "Falha ao gerar o PDF oficial para anexar ao e-mail." });
  }

  const htmlBody = `<!doctype html>
<html lang="pt-BR"><body style="margin:0;padding:18px;background:#f4f7f5;font-family:Inter,Arial,sans-serif;color:#111827;">
  <div style="max-width:600px;margin:0 auto;background:#fff;border:1px solid #cbd5d1;border-radius:10px;overflow:hidden;">
    <div style="background:#0f291e;color:#fff;padding:14px 18px;border-bottom:3px solid #d97706;">
      <div style="font-size:11px;letter-spacing:.05em;text-transform:uppercase;color:#d1fae5;">Polícia Militar do Maranhão — PMMA</div>
      <div style="font-size:16px;font-weight:700;margin-top:2px;">Batalhão de Polícia Ambiental</div>
    </div>
    <div style="padding:18px;font-size:14px;line-height:1.5;white-space:pre-line;">${escapeHtml(message)}</div>
    <div style="margin:0 18px 18px;padding:10px 12px;background:#fffbeb;border:1px solid #d97706;border-radius:8px;font-size:12px;color:#78350f;">
      📎 <strong>Documento anexo:</strong> ${escapeHtml(filename)} (PDF oficial com brasão, dispositivos legais, fotos e assinaturas).
    </div>
    <div style="padding:10px 18px;background:#f3f4f6;font-size:11px;color:#4b5563;border-top:1px solid #e5e7eb;">
      Mensagem automática enviada pelo sistema AI-e BPA/PMMA.
    </div>
  </div>
</body></html>`;

  try {
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: { user: smtpUser, pass: smtpPass }
    });
    const info = await transporter.sendMail({
      from: `"${fromName}" <${smtpUser}>`,
      to,
      replyTo: officer.email || smtpUser,
      subject,
      text: message,
      html: htmlBody,
      attachments: [
        { filename, content: pdfBuf, contentType: "application/pdf" }
      ]
    });
    return sendJson(res, 200, {
      ok: true,
      to,
      filename,
      messageId: info?.messageId || "",
      sentAt: new Date().toISOString()
    });
  } catch (err) {
    console.error("SMTP send error:", err?.code || "ERR", err?.responseCode || "", err?.message || "");
    if (err?.code === "EAUTH" || err?.responseCode === 535 || err?.responseCode === 534) {
      return sendJson(res, 502, {
        error: "Falha de autenticação no servidor de e-mail (verifique a Senha de App e o e-mail remetente configurado)."
      });
    }
    return sendJson(res, 502, {
      error: "Não foi possível enviar o e-mail pelo servidor. Verifique a conexão e tente novamente."
    });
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
  if (parts.length >= 1 && BLOCKED_DIRS.has(parts[0].toLowerCase())) return null;
  if (parts.length === 1 && BLOCKED_FILES.has(parts[0].toLowerCase())) return null;

  const fullPath = path.resolve(ROOT, rel);
  if (!fullPath.startsWith(ROOT + path.sep) && fullPath !== path.join(ROOT, "index.html")) {
    return null;
  }
  return fullPath;
}

const server = http.createServer((req, res) => {
  let parsedUrl;
  try {
    parsedUrl = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  } catch {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Bad Request");
    return;
  }

  if (parsedUrl.pathname === "/api/pdf") {
    if (req.method !== "POST") {
      res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Method Not Allowed");
      return;
    }
    handlePdf(req, res);
    return;
  }

  if (parsedUrl.pathname === "/api/send-auto-email") {
    if (req.method !== "POST") {
      res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Method Not Allowed");
      return;
    }
    handleSendAutoEmail(req, res);
    return;
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Method Not Allowed");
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

  if (parsedUrl.pathname === "/api/analise-app") {
    if (req.method === "HEAD") {
      res.writeHead(405);
      res.end();
      return;
    }
    handleAnaliseApp(res, parsedUrl.searchParams);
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
