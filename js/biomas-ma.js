/*
 * Classificador offline exato de Biomas do Maranhão (IBGE 1:250.000)
 * + Sistema Costeiro-Marinho + recorte legal do Meridiano 44° W (Amazônia Legal).
 *
 * Fontes oficiais:
 *  - IBGE — Biomas e Sistema Costeiro-Marinho do Brasil (1:250.000)
 *  - Lei Complementar nº 124/2007, art. 2º (Amazônia Legal)
 *  - Lei Federal nº 12.651/2012, arts. 3º, I e 12 (Código Florestal — Reserva Legal)
 */
(function () {
  const BIOMA_COSTEIRO = "Zona Costeira e Marinha (Manguezal/Restinga)";
  const DATA_URL = "./data/biomas-ma.json?v=1";

  let dataset = null;
  let loadPromise = null;

  function inBbox(lat, lng, b) {
    return b && lng >= b[0] && lng <= b[2] && lat >= b[1] && lat <= b[3];
  }

  function ptInRing(lat, lng, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], yi = ring[i][1];
      const xj = ring[j][0], yj = ring[j][1];
      const intersect = ((yi > lat) !== (yj > lat)) &&
        (lng < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-15) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function ptInContainer(lat, lng, container) {
    if (!container || !Array.isArray(container.polys) || !inBbox(lat, lng, container.bbox)) {
      return false;
    }
    for (let p = 0; p < container.polys.length; p++) {
      const poly = container.polys[p];
      if (!inBbox(lat, lng, poly.bbox)) continue;
      const rings = poly.rings;
      if (!Array.isArray(rings) || !rings.length) continue;
      if (!ptInRing(lat, lng, rings[0])) continue;
      let inHole = false;
      for (let h = 1; h < rings.length; h++) {
        if (ptInRing(lat, lng, rings[h])) {
          inHole = true;
          break;
        }
      }
      if (!inHole) return true;
    }
    return false;
  }

  function classificarRecorteLegal(lat, lng, bioma) {
    const la = Number(lat);
    const lo = Number(lng);
    if (!Number.isFinite(la) || !Number.isFinite(lo) || la < -90 || la > 90 || lo < -180 || lo > 180) {
      return {
        amazoniaLegal: null,
        recorteLabel: "",
        reservaLegalRef: ""
      };
    }
    // No Maranhão, a Amazônia Legal abrange o território a oeste do meridiano de 44° W (lng < -44.0)
    const amazoniaLegal = lo < -44.0;
    const recorteLabel = amazoniaLegal
      ? "Amazônia Legal (Oeste de 44° W)"
      : "Fora da Amazônia Legal (Leste de 44° W)";

    let reservaLegalRef;
    if (amazoniaLegal && bioma === "Amazônia") {
      reservaLegalRef = "RL 80% (floresta na Amazônia Legal — art. 12, I, a)";
    } else if (amazoniaLegal && bioma === "Cerrado") {
      reservaLegalRef = "RL 35% (cerrado na Amazônia Legal — art. 12, I, b)";
    } else if (amazoniaLegal) {
      reservaLegalRef = "RL 80% floresta / 35% cerrado / 20% campos (art. 12, I)";
    } else {
      reservaLegalRef = "RL 20% (fora da Amazônia Legal — art. 12, II)";
    }

    return { amazoniaLegal, recorteLabel, reservaLegalRef };
  }

  function rlCurto(amazoniaLegal, bioma) {
    if (amazoniaLegal && bioma === "Amazônia") return "RL 80%, art. 12, I, a";
    if (amazoniaLegal && bioma === "Cerrado") return "RL 35%, art. 12, I, b";
    if (amazoniaLegal) return "art. 12, I";
    return "RL 20%, art. 12, II";
  }

  function buildDetalhe(sistemaCosteiro, legal, bioma, offshore) {
    const partes = ["IBGE 1:250.000"];
    if (offshore) {
      partes.push("Sistema Costeiro-Marinho");
    } else if (sistemaCosteiro) {
      partes.push("Também em Sistema Costeiro-Marinho");
    }
    if (legal.amazoniaLegal !== null) {
      const lado = legal.amazoniaLegal ? "Amazônia Legal (Oeste de 44° W" : "Fora da Amazônia Legal (Leste de 44° W";
      partes.push(`${lado} — ${rlCurto(legal.amazoniaLegal, bioma)})`);
    }
    return partes.join(" · ");
  }

  function detectarSincrono(lat, lng) {
    if (!dataset) return null;
    const la = Number(lat);
    const lo = Number(lng);
    if (!Number.isFinite(la) || !Number.isFinite(lo) || la < -90 || la > 90 || lo < -180 || lo > 180) {
      return null;
    }

    let bioma = null;
    const biomas = Array.isArray(dataset.biomas) ? dataset.biomas : [];
    for (let i = 0; i < biomas.length; i++) {
      if (ptInContainer(la, lo, biomas[i])) {
        bioma = biomas[i].nome;
        break;
      }
    }
    const sistemaCosteiro = ptInContainer(la, lo, dataset.costeiro);

    if (bioma) {
      const legal = classificarRecorteLegal(la, lo, bioma);
      return {
        bioma,
        sistemaCosteiro,
        amazoniaLegal: legal.amazoniaLegal,
        recorteLabel: legal.recorteLabel,
        reservaLegalRef: legal.reservaLegalRef,
        origem: "gps",
        precisao: "ibge_250k",
        detalhe: buildDetalhe(sistemaCosteiro, legal, bioma, false)
      };
    }

    if (sistemaCosteiro) {
      const legal = classificarRecorteLegal(la, lo, BIOMA_COSTEIRO);
      return {
        bioma: BIOMA_COSTEIRO,
        sistemaCosteiro: true,
        amazoniaLegal: legal.amazoniaLegal,
        recorteLabel: legal.recorteLabel,
        reservaLegalRef: legal.reservaLegalRef,
        origem: "gps",
        precisao: "ibge_250k",
        detalhe: buildDetalhe(true, legal, BIOMA_COSTEIRO, true)
      };
    }

    return null;
  }

  function load() {
    if (dataset) return Promise.resolve(dataset);
    if (loadPromise) return loadPromise;
    if (typeof fetch !== "function") return Promise.resolve(null);
    loadPromise = fetch(DATA_URL)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json && Array.isArray(json.biomas)) {
          dataset = json;
        }
        return dataset;
      })
      .catch(() => null);
    return loadPromise;
  }

  function setDataset(json) {
    if (json && Array.isArray(json.biomas)) {
      dataset = json;
    }
  }

  window.BiomasMA = {
    load,
    isLoaded: () => Boolean(dataset),
    setDataset,
    classificarRecorteLegal,
    detectarSincrono
  };

  if (typeof window !== "undefined" && typeof fetch === "function") {
    load();
  }
})();
