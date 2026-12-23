/*
 * Verificador Offline de Unidades de Conservação (CNUC/MMA · SEMA-MA)
 * e Terras Indígenas (FUNAI/INPE TerraBrasilis) — Maranhão
 */
(function () {
  "use strict";

  const DATA_URL = "./data/areas-protegidas-ma.json?v=1";
  const EARTH_RADIUS_M = 6378137;
  const DEG_TO_RAD = Math.PI / 180;
  const NEAR_BBOX_PAD_DEG = 0.04; // ~4.4 km
  const NEAR_MAX_DIST_M = 3000;

  let cachedData = null;
  let loadPromise = null;

  function load() {
    if (cachedData) return Promise.resolve(cachedData);
    if (loadPromise) return loadPromise;
    loadPromise = fetch(DATA_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json) => {
        if (json && Array.isArray(json.features)) {
          cachedData = json;
          return cachedData;
        }
        throw new Error("Formato GeoJSON inválido");
      })
      .catch((err) => {
        loadPromise = null; // permite nova tentativa depois
        console.warn("[AreasProtegidas] Falha ao carregar base:", err?.message || err);
        return null;
      });
    return loadPromise;
  }

  function pointInRing(lat, lng, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], yi = ring[i][1]; // GeoJSON: [lng, lat]
      const xj = ring[j][0], yj = ring[j][1];
      const intersect = ((yi > lat) !== (yj > lat)) &&
        (lng < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-12) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function pointInPolygonRings(lat, lng, rings) {
    if (!Array.isArray(rings) || !rings.length) return false;
    if (!pointInRing(lat, lng, rings[0])) return false;
    // Verifica furos (buracos)
    for (let i = 1; i < rings.length; i++) {
      if (pointInRing(lat, lng, rings[i])) return false;
    }
    return true;
  }

  function pointInGeometry(lat, lng, geom) {
    if (!geom) return false;
    if (geom.type === "Polygon") {
      return pointInPolygonRings(lat, lng, geom.coordinates);
    }
    if (geom.type === "MultiPolygon") {
      for (const poly of geom.coordinates) {
        if (pointInPolygonRings(lat, lng, poly)) return true;
      }
    }
    return false;
  }

  function pointToSegmentDistM(lat, lng, a, b) {
    const cosLat = Math.cos(lat * DEG_TO_RAD);
    const mPerDegLat = 111319.4908;
    const mPerDegLng = mPerDegLat * cosLat;

    const ax = (a[0] - lng) * mPerDegLng;
    const ay = (a[1] - lat) * mPerDegLat;
    const bx = (b[0] - lng) * mPerDegLng;
    const by = (b[1] - lat) * mPerDegLat;

    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    const t = lenSq > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lenSq)) : 0;
    return Math.hypot(ax + t * dx, ay + t * dy);
  }

  function distanceToGeometryM(lat, lng, geom) {
    let minD = Infinity;
    const scanRing = (ring) => {
      for (let i = 0; i < ring.length - 1; i++) {
        const d = pointToSegmentDistM(lat, lng, ring[i], ring[i + 1]);
        if (d < minD) minD = d;
      }
    };
    if (geom?.type === "Polygon") {
      geom.coordinates.forEach(scanRing);
    } else if (geom?.type === "MultiPolygon") {
      geom.coordinates.forEach((poly) => poly.forEach(scanRing));
    }
    return minD;
  }

  function bboxContains(bbox, lat, lng, pad = 0) {
    if (!Array.isArray(bbox) || bbox.length !== 4) return true;
    return lat >= bbox[0] - pad && lat <= bbox[2] + pad && lng >= bbox[1] - pad && lng <= bbox[3] + pad;
  }

  function sampleTestPoints(lat, lng, vertices) {
    const pts = [];
    const seen = new Set();
    const push = (la, lo) => {
      const nLat = Number(la), nLng = Number(lo);
      if (!Number.isFinite(nLat) || !Number.isFinite(nLng) || nLat < -90 || nLat > 90 || nLng < -180 || nLng > 180) return;
      const key = `${nLat.toFixed(5)},${nLng.toFixed(5)}`;
      if (seen.has(key)) return;
      seen.add(key);
      pts.push([nLat, nLng]);
    };

    push(lat, lng);
    const verts = Array.isArray(vertices) ? vertices : [];
    for (const v of verts) {
      if (Array.isArray(v) && v.length >= 2) push(v[0], v[1]);
    }
    if (verts.length >= 3) {
      let sLat = 0, sLng = 0;
      for (let i = 0; i < verts.length; i++) {
        const a = verts[i], b = verts[(i + 1) % verts.length];
        sLat += Number(a[0]);
        sLng += Number(a[1]);
        push((Number(a[0]) + Number(b[0])) / 2, (Number(a[1]) + Number(b[1])) / 2);
      }
      push(sLat / verts.length, sLng / verts.length);
    }
    return pts;
  }

  function simplifyProps(p) {
    return {
      tipo: p.tipo || "UC",
      nome: p.nome || "",
      esfera: p.esfera || "",
      grupo: p.grupo || "",
      categoria: p.categoria || "",
      orgao: p.orgao || "",
      ato: p.ato || "",
      etnia: p.etnia || "",
      fase: p.fase || "",
      ha: p.ha || 0
    };
  }

  function analisarSincrono(lat, lng, vertices = [], dataOverride = null) {
    const data = dataOverride || cachedData;
    if (!data || !Array.isArray(data.features)) {
      return {
        carregado: false,
        ucs: [],
        tis: [],
        proximas: [],
        fonte: "CNUC/MMA 2026 · SEMA-MA · FUNAI/INPE"
      };
    }

    const pts = sampleTestPoints(lat, lng, vertices);
    if (!pts.length) {
      return {
        carregado: true,
        ucs: [],
        tis: [],
        proximas: [],
        fonte: data.fonte || "CNUC/MMA 2026 · SEMA-MA · FUNAI/INPE"
      };
    }

    const ucs = [];
    const tis = [];
    const proximas = [];

    for (const f of data.features) {
      const p = f.properties || {};
      const bbox = p.bbox;
      let hit = false;

      for (const [tLat, tLng] of pts) {
        if (!bboxContains(bbox, tLat, tLng, 0)) continue;
        if (pointInGeometry(tLat, tLng, f.geometry)) {
          hit = true;
          break;
        }
      }

      if (hit) {
        const info = simplifyProps(p);
        if (p.tipo === "TI") tis.push(info);
        else ucs.push(info);
        continue;
      }

      // Verifica entorno próximo (até 3 km) — Zona de Amortecimento / proximidade
      let minDist = Infinity;
      for (const [tLat, tLng] of pts) {
        if (!bboxContains(bbox, tLat, tLng, NEAR_BBOX_PAD_DEG)) continue;
        const d = distanceToGeometryM(tLat, tLng, f.geometry);
        if (d < minDist) minDist = d;
      }
      if (minDist <= NEAR_MAX_DIST_M) {
        proximas.push({ ...simplifyProps(p), distanciaM: Math.round(minDist) });
      }
    }

    // Ordena Proteção Integral antes de Uso Sustentável (maior restrição legal)
    ucs.sort((a, b) => {
      const pa = /prote[cç][aã]o integral/i.test(a.grupo) ? 0 : 1;
      const pb = /prote[cç][aã]o integral/i.test(b.grupo) ? 0 : 1;
      return pa !== pb ? pa - pb : a.nome.localeCompare(b.nome, "pt-BR");
    });
    tis.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    proximas.sort((a, b) => a.distanciaM - b.distanciaM);

    return {
      carregado: true,
      ucs,
      tis,
      proximas: proximas.slice(0, 3),
      fonte: data.fonte || "CNUC/MMA 2026 · SEMA-MA · FUNAI/INPE"
    };
  }

  async function analisar(lat, lng, vertices = []) {
    await load();
    return analisarSincrono(lat, lng, vertices);
  }

  function getFeatures() {
    return cachedData?.features || [];
  }

  function isLoaded() {
    return Boolean(cachedData);
  }

  window.AreasProtegidas = {
    load,
    isLoaded,
    getFeatures,
    analisar,
    analisarSincrono,
    pointInGeometry,
    distanceToGeometryM,
    EARTH_RADIUS_M
  };
})();
