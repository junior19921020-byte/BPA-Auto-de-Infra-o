/*
 * Mapa Interativo e Medição Geodésica de Área — AI-e BPA (PMMA)
 * Baseado em Leaflet 1.9.4 (hospedado localmente em vendor/leaflet/).
 */
(function () {
  "use strict";

  const EARTH_RADIUS_M = 6378137; // WGS84 raio equatorial
  const DEG_TO_RAD = Math.PI / 180;

  function toDMS(dec, isLat) {
    const n = Number(dec);
    if (!Number.isFinite(n)) return "";
    const hemi = isLat ? (n < 0 ? "S" : "N") : (n < 0 ? "W" : "E");
    const totalTenths = Math.round(Math.abs(n) * 36000);
    const g = Math.floor(totalTenths / 36000);
    const rem = totalTenths % 36000;
    const m = Math.floor(rem / 600);
    const s = ((rem % 600) / 10).toFixed(1);
    return `${g}°${String(m).padStart(2, "0")}'${String(s).padStart(4, "0")}" ${hemi}`;
  }

  function normalizePoints(points) {
    if (!Array.isArray(points)) return [];
    const out = [];
    for (const p of points) {
      if (!p) continue;
      const lat = Array.isArray(p) ? Number(p[0]) : Number(p.lat);
      const lng = Array.isArray(p) ? Number(p[1]) : Number(p.lng);
      if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        out.push([Number(lat.toFixed(6)), Number(lng.toFixed(6))]);
      }
    }
    return out;
  }

  function haversineMeters(a, b) {
    const lat1 = a[0] * DEG_TO_RAD;
    const lat2 = b[0] * DEG_TO_RAD;
    const dLat = (b[0] - a[0]) * DEG_TO_RAD;
    const dLng = (b[1] - a[1]) * DEG_TO_RAD;
    const s1 = Math.sin(dLat / 2);
    const s2 = Math.sin(dLng / 2);
    const h = s1 * s1 + Math.cos(lat1) * Math.cos(lat2) * s2 * s2;
    return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  /**
   * Fórmula esférica de Chamberlain & Duquette (usada pelo Turf.js / Leaflet.draw)
   * para cálculo geodésico de área em m².
   */
  function calcularAreaGeodesicaM2(points) {
    const pts = normalizePoints(points);
    const n = pts.length;
    if (n < 3) return 0;
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const p3 = pts[(i + 2) % n];
      sum += (p3[1] - p1[1]) * DEG_TO_RAD * Math.sin(p2[0] * DEG_TO_RAD);
    }
    return Math.abs((sum * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2);
  }

  function calcularPerimetroM(points) {
    const pts = normalizePoints(points);
    if (pts.length < 2) return 0;
    let total = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      total += haversineMeters(pts[i], pts[i + 1]);
    }
    if (pts.length >= 3) {
      total += haversineMeters(pts[pts.length - 1], pts[0]);
    }
    return total;
  }

  function calcularMetricas(points) {
    const pts = normalizePoints(points);
    const areaM2 = calcularAreaGeodesicaM2(pts);
    const perimetroM = calcularPerimetroM(pts);
    return {
      vertices: pts.length,
      areaM2,
      areaHa: areaM2 / 10000,
      perimetroM
    };
  }

  function init(opts = {}) {
    const containerId = opts.containerId || "gps-map-canvas";
    const onVerticesChange = typeof opts.onVerticesChange === "function" ? opts.onVerticesChange : () => {};
    const isOnlineFn = typeof opts.isOnline === "function" ? opts.isOnline : () => navigator.onLine !== false;

    let map = null;
    let layers = null;
    let activeLayerMode = "sat";
    let gpsMarker = null;
    let shapeLayer = null;
    let protectedLayer = null;
    let protectedVisible = true;
    let pendingProtectedFeatures = null;
    let vertexMarkers = [];
    let vertices = [];
    let drawing = false;
    let activePopupIdx = -1;

    function getContainer() {
      return document.getElementById(containerId);
    }

    function buildGpsIcon() {
      return window.L.divIcon({
        className: "bpa-pin-gps-wrap",
        html: '<span class="bpa-pin-gps" aria-hidden="true"></span>',
        iconSize: [22, 22],
        iconAnchor: [11, 11]
      });
    }

    function buildVertexIcon(idx) {
      return window.L.divIcon({
        className: "bpa-pin-vertex-wrap",
        html: `<span class="bpa-pin-vertex">${idx + 1}</span>`,
        iconSize: [26, 26],
        iconAnchor: [13, 13]
      });
    }

    function buildMetricPayload() {
      const m = calcularMetricas(vertices);
      return {
        vertices: vertices.map((p) => [p[0], p[1]]),
        areaM2: m.areaM2,
        areaHa: m.areaHa,
        perimetroM: m.perimetroM,
        hasPolygon: vertices.length >= 3
      };
    }

    function emitChange({ silent = false } = {}) {
      renderGeometry();
      if (!silent) onVerticesChange(buildMetricPayload());
    }

    function renderGeometry() {
      if (!map || !window.L) return;

      if (shapeLayer) {
        map.removeLayer(shapeLayer);
        shapeLayer = null;
      }
      vertexMarkers.forEach((mk) => map.removeLayer(mk));
      vertexMarkers = [];

      if (vertices.length >= 3) {
        shapeLayer = window.L.polygon(vertices, {
          color: "#d97706",
          weight: 2.5,
          opacity: 0.95,
          fillColor: "#f59e0b",
          fillOpacity: 0.25
        }).addTo(map);
      } else if (vertices.length === 2) {
        shapeLayer = window.L.polyline(vertices, {
          color: "#d97706",
          weight: 2.5,
          dashArray: "6, 6"
        }).addTo(map);
      }

      vertices.forEach((pt, idx) => {
        const mk = window.L.marker(pt, {
          icon: buildVertexIcon(idx),
          draggable: true,
          autoPan: true,
          title: `Vértice ${idx + 1} — arraste para ajustar`
        }).addTo(map);

        mk.on("drag", (ev) => {
          const ll = ev.target.getLatLng();
          vertices[idx] = [Number(ll.lat.toFixed(6)), Number(ll.lng.toFixed(6))];
          if (shapeLayer) {
            if (vertices.length >= 3 && typeof shapeLayer.setLatLngs === "function") {
              shapeLayer.setLatLngs(vertices);
            } else if (vertices.length === 2) {
              shapeLayer.setLatLngs(vertices);
            }
          }
        });

        mk.on("dragend", (ev) => {
          const ll = ev.target.getLatLng();
          vertices[idx] = [Number(ll.lat.toFixed(6)), Number(ll.lng.toFixed(6))];
          emitChange();
        });

        mk.on("click", (ev) => {
          if (window.L.DomEvent) window.L.DomEvent.stopPropagation(ev);
          activePopupIdx = idx;
          const [la, lo] = vertices[idx];
          const popupEl = document.createElement("div");
          popupEl.className = "bpa-vertex-popup";
          popupEl.innerHTML =
            `<strong>Vértice ${idx + 1}</strong>` +
            `<div class="mono">${toDMS(la, true)}<br>${toDMS(lo, false)}</div>` +
            `<button type="button" class="bpa-vertex-del">Remover ponto</button>`;
          popupEl.querySelector(".bpa-vertex-del")?.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            map.closePopup();
            removeVertex(idx);
          });
          mk.bindPopup(popupEl, { offset: [0, -10] }).openPopup();
        });

        vertexMarkers.push(mk);
      });
    }

    function applyBaseLayer() {
      if (!map || !layers) return;
      Object.values(layers).forEach((ly) => {
        if (map.hasLayer(ly)) map.removeLayer(ly);
      });
      const chosen = layers[activeLayerMode] || layers.sat;
      if (chosen) chosen.addTo(map);
    }

    function invalidate() {
      if (!map) return;
      requestAnimationFrame(() => {
        if (map) map.invalidateSize({ animate: false });
      });
      setTimeout(() => {
        if (map) map.invalidateSize({ animate: false });
      }, 150);
    }

    function ensureMap(lat = -2.529722, lng = -44.302778, zoom = 16) {
      const container = getContainer();
      if (!container || !window.L) return null;

      if (!map) {
        const initLat = Number.isFinite(Number(lat)) ? Number(lat) : -2.529722;
        const initLng = Number.isFinite(Number(lng)) ? Number(lng) : -44.302778;

        map = window.L.map(container, {
          center: [initLat, initLng],
          zoom,
          zoomControl: true,
          attributionControl: true
        });

        const satImagery = window.L.tileLayer(
          "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
          {
            attribution: "Tiles &copy; Esri",
            maxNativeZoom: 17,
            maxZoom: 19
          }
        );
        const satLabels = window.L.tileLayer(
          "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
          {
            maxNativeZoom: 17,
            maxZoom: 19,
            opacity: 0.9
          }
        );
        const satGroup = window.L.layerGroup([satImagery, satLabels]);

        const osmLayer = window.L.tileLayer(
          "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
          {
            attribution: "&copy; OpenStreetMap",
            maxZoom: 19
          }
        );

        layers = { sat: satGroup, osm: osmLayer };
        applyBaseLayer();

        map.on("click", (ev) => {
          if (!drawing) return;
          addVertex(ev.latlng.lat, ev.latlng.lng, { pan: false });
        });

        if (pendingProtectedFeatures) {
          buildProtectedLayer(pendingProtectedFeatures);
        }
        renderGeometry();
      }

      container.classList.toggle("drawing", drawing);
      invalidate();
      return map;
    }

    function setCenter(lat, lng, zoom) {
      if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) return;
      const la = Number(lat);
      const lo = Number(lng);
      ensureMap(la, lo, zoom ?? (map ? map.getZoom() : 16));
      if (!map) return;

      if (!gpsMarker) {
        gpsMarker = window.L.marker([la, lo], {
          icon: buildGpsIcon(),
          zIndexOffset: 200,
          interactive: true,
          title: "Ponto de referência GPS"
        }).addTo(map);
      } else {
        gpsMarker.setLatLng([la, lo]);
      }

      if (vertices.length >= 2) {
        // Se já houver polígono desenhado, evita perder os vértices de vista
        const bounds = window.L.latLngBounds([...vertices, [la, lo]]);
        if (bounds.isValid()) {
          map.fitBounds(bounds, { padding: [32, 32], maxZoom: 18 });
        }
      } else {
        map.setView([la, lo], zoom ?? 16, { animate: false });
      }
      invalidate();
    }

    function setLayer(mode) {
      activeLayerMode = mode === "osm" ? "osm" : "sat";
      if (map && isOnlineFn()) {
        applyBaseLayer();
      } else if (map) {
        applyBaseLayer();
      }
      invalidate();
    }

    function setDrawing(active) {
      drawing = Boolean(active);
      const container = getContainer();
      if (container) container.classList.toggle("drawing", drawing);
      return drawing;
    }

    function isDrawing() {
      return drawing;
    }

    function addVertex(lat, lng, { pan = false, ensure = false } = {}) {
      const la = Number(lat);
      const lo = Number(lng);
      if (!Number.isFinite(la) || !Number.isFinite(lo) || la < -90 || la > 90 || lo < -180 || lo > 180) {
        return null;
      }
      const pt = [Number(la.toFixed(6)), Number(lo.toFixed(6))];
      vertices.push(pt);
      if (ensure && !map) {
        ensureMap(pt[0], pt[1], 17);
      }
      emitChange();
      if (pan && map) {
        if (vertices.length >= 3) {
          fitPolygon();
        } else {
          map.setView(pt, Math.max(map.getZoom() || 16, 16), { animate: true });
        }
      }
      return buildMetricPayload();
    }

    function removeVertex(idx) {
      if (idx < 0 || idx >= vertices.length) return null;
      vertices.splice(idx, 1);
      emitChange();
      return buildMetricPayload();
    }

    function undoVertex() {
      if (!vertices.length) return null;
      vertices.pop();
      emitChange();
      return buildMetricPayload();
    }

    function clearVertices({ silent = false } = {}) {
      vertices = [];
      if (map && activePopupIdx >= 0) {
        map.closePopup();
        activePopupIdx = -1;
      }
      emitChange({ silent });
      return buildMetricPayload();
    }

    function setVertices(verts, { silent = true, fit = false } = {}) {
      vertices = normalizePoints(verts);
      emitChange({ silent });
      if (fit && map && vertices.length >= 2) fitPolygon();
      return buildMetricPayload();
    }

    function getVertices() {
      return vertices.map((p) => [p[0], p[1]]);
    }

    function getData() {
      if (vertices.length < 3) return null;
      const m = calcularMetricas(vertices);
      return {
        vertices: vertices.map((p) => [p[0], p[1]]),
        areaM2: Number(m.areaM2.toFixed(2)),
        areaHa: Number(m.areaHa.toFixed(4)),
        perimetroM: Number(m.perimetroM.toFixed(2))
      };
    }

    function fitPolygon() {
      if (!map || !window.L || vertices.length === 0) return;
      if (vertices.length === 1) {
        map.setView(vertices[0], 17, { animate: false });
      } else {
        const b = window.L.latLngBounds(vertices);
        if (b.isValid()) map.fitBounds(b, { padding: [32, 32], maxZoom: 18 });
      }
      invalidate();
    }

    function escHtml(v) {
      return String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    }

    function buildProtectedLayer(features) {
      if (!map || !window.L || !Array.isArray(features)) return;
      if (protectedLayer) {
        map.removeLayer(protectedLayer);
        protectedLayer = null;
      }
      protectedLayer = window.L.geoJSON(
        { type: "FeatureCollection", features },
        {
          style: (feature) => {
            const p = feature?.properties || {};
            if (p.tipo === "TI") {
              return { color: "#9333ea", fillColor: "#a855f7", fillOpacity: 0.2, weight: 2 };
            }
            if (/prote[cç][aã]o integral/i.test(p.grupo || "")) {
              return { color: "#047857", fillColor: "#10b981", fillOpacity: 0.2, weight: 2 };
            }
            return { color: "#0284c7", fillColor: "#38bdf8", fillOpacity: 0.12, weight: 1.8, dashArray: "6, 4" };
          },
          onEachFeature: (feature, layer) => {
            layer.on("click", (ev) => {
              if (drawing) {
                if (window.L.DomEvent) window.L.DomEvent.stopPropagation(ev);
                addVertex(ev.latlng.lat, ev.latlng.lng, { pan: false });
                return;
              }
              const p = feature?.properties || {};
              const html =
                `<div class="bpa-vertex-popup">` +
                `<strong>${escHtml(p.nome || "Área Protegida")}</strong>` +
                `<div>${escHtml(p.categoria || p.tipo)} · ${escHtml(p.esfera || "")}</div>` +
                (p.grupo && p.grupo !== p.categoria ? `<div>${escHtml(p.grupo)}</div>` : "") +
                (p.etnia ? `<div>Etnia: ${escHtml(p.etnia)}${p.fase ? " · " + escHtml(p.fase) : ""}</div>` : "") +
                (p.orgao ? `<div style="color:#4b5563;font-size:11px;">${escHtml(p.orgao)}</div>` : "") +
                `</div>`;
              layer.bindPopup(html).openPopup(ev.latlng);
            });
          }
        }
      );
      if (protectedVisible) {
        protectedLayer.addTo(map);
        protectedLayer.bringToBack();
      }
    }

    function loadProtectedOverlay(features) {
      if (!Array.isArray(features) || !features.length) return;
      pendingProtectedFeatures = features;
      if (map) {
        buildProtectedLayer(features);
      }
    }

    function setProtectedVisible(visible) {
      protectedVisible = Boolean(visible);
      if (!map || !protectedLayer) return protectedVisible;
      if (protectedVisible) {
        if (!map.hasLayer(protectedLayer)) {
          protectedLayer.addTo(map);
          protectedLayer.bringToBack();
        }
      } else if (map.hasLayer(protectedLayer)) {
        map.removeLayer(protectedLayer);
      }
      return protectedVisible;
    }

    function isProtectedVisible() {
      return protectedVisible;
    }

    return {
      ensureMap,
      setCenter,
      setLayer,
      setDrawing,
      isDrawing,
      addVertex,
      removeVertex,
      undoVertex,
      clearVertices,
      setVertices,
      getVertices,
      getData,
      fitPolygon,
      invalidate,
      loadProtectedOverlay,
      setProtectedVisible,
      isProtectedVisible
    };
  }

  window.MapaArea = {
    EARTH_RADIUS_M,
    haversineMeters,
    calcularAreaGeodesicaM2,
    calcularPerimetroM,
    calcularMetricas,
    toDMS,
    init
  };
})();
