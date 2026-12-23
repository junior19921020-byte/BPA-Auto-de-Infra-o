"use strict";

const fs = require("node:fs");
const path = require("node:path");
const PDFDocument = require("pdfkit");

const BRASAO_PATH = path.join(__dirname, "..", "assets", "brasao.png");
const BRASAO_BUFFER = fs.existsSync(BRASAO_PATH) ? fs.readFileSync(BRASAO_PATH) : null;

const COLORS = {
  verde900: "#0f291e",
  verde800: "#164e35",
  verdeSoft: "#e6f2ec",
  ambar: "#d97706",
  ambarLight: "#fbbf24",
  ambarBg: "#fef3c7",
  avisoBg: "#fffbeb",
  border: "#94a3a0",
  gridBorder: "#d1d9d6",
  text: "#111827",
  muted: "#4b5563",
  danger: "#b91c1c",
  tableHead: "#f3f4f6"
};

function safeText(v) {
  if (v === null || v === undefined) return "";
  return String(v)
    // Replace non-breaking spaces and strip astral-plane emojis unsupported by WinAnsiEncoding
    .replace(/\u00a0/g, " ")
    .replace(/[\u{10000}-\u{10FFFF}]/gu, "")
    .replace(/[\u2600-\u27BF\uFE0F]/g, "")
    .replace(/\r\n/g, "\n")
    .trim();
}

function brl(v) {
  const n = Number(v) || 0;
  return safeText(n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
}

function fmtDataHora(v) {
  if (!v) return "—";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return safeText(v);
  return safeText(d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }));
}

function toDMS(dec, isLat) {
  const raw = String(dec ?? "").trim().replace(",", ".");
  const n = Number(raw);
  if (!raw || !Number.isFinite(n)) return "";
  const dir = isLat ? (n >= 0 ? "N" : "S") : (n >= 0 ? "E" : "W");
  const totalTenths = Math.round(Math.abs(n) * 36000);
  const d = Math.floor(totalTenths / 36000);
  const rem = totalTenths % 36000;
  const m = Math.floor(rem / 600);
  const s = ((rem % 600) / 10).toFixed(1);
  return `${d}°${String(m).padStart(2, "0")}'${String(s).padStart(4, "0")}" ${dir}`;
}

function addDiasUteis(dateInput, dias) {
  const d = new Date(dateInput || Date.now());
  if (Number.isNaN(d.getTime())) return new Date();
  let added = 0;
  while (added < dias) {
    d.setDate(d.getDate() + 1);
    const wd = d.getDay();
    if (wd !== 0 && wd !== 6) added++;
  }
  return d;
}

function decodeDataUrl(dataUrl) {
  if (typeof dataUrl !== "string") return null;
  const m = dataUrl.match(/^data:image\/(png|jpeg|jpg);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!m) return null;
  try {
    return Buffer.from(m[2], "base64");
  } catch {
    return null;
  }
}

function normalizarEnqs(auto) {
  if (Array.isArray(auto?.enquadramentos) && auto.enquadramentos.length) {
    return auto.enquadramentos;
  }
  const f = auto?.f || {};
  if (f.modo === "municipal_manual" && (f.leiMunicipal || f.artigoManual)) {
    return [{
      modo: "municipal_manual",
      artigo: f.artigoManual || "",
      titulo: f.tipoManual || "Infração municipal",
      norma: f.leiMunicipal || "",
      base: f.leiMunicipal || "",
      resumo: f.tipoManual || "",
      total: Number(f.valorManual ?? auto?.total) || 0,
      memoria: auto?.memoria || ""
    }];
  }
  if (auto?.artigoId) {
    return [{
      modo: f.modo || "federal",
      artigo: auto.artigoId,
      titulo: "",
      norma: "",
      base: "",
      resumo: "",
      total: Number(auto?.total) || 0,
      memoria: auto?.memoria || ""
    }];
  }
  return [];
}

function generateAutoPdfBuffer(auto, options = {}) {
  const modoVia = options?.modoVia === "agentes" ? "agentes" : "autuado";
  const isAgentes = modoVia === "agentes";
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margins: { top: 28, bottom: 32, left: 30, right: 30 },
      info: {
        Title: safeText(`${isAgentes ? "Via dos Agentes" : "Via do Autuado"} — ${auto?.numero || "BPA"}`),
        Author: "Batalhão de Polícia Ambiental — PMMA",
        Subject: safeText(auto?.f?.tipoDocumento || "Auto de Infração Ambiental")
      }
    });

    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const f = auto?.f || {};
    const X = doc.page.margins.left;
    const W = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const maxY = () => doc.page.height - doc.page.margins.bottom;
    let y = doc.page.margins.top;

    const ensureSpace = (needed) => {
      if (y + needed > maxY()) {
        doc.addPage();
        y = doc.page.margins.top;
      }
    };

    const drawSectionHeader = (title) => {
      ensureSpace(34);
      doc.rect(X, y, W, 16).fillAndStroke(COLORS.verdeSoft, COLORS.border);
      doc.fillColor(COLORS.verde900).font("Helvetica-Bold").fontSize(8)
        .text(safeText(title).toUpperCase(), X + 6, y + 4.5, { width: W - 12, lineBreak: false });
      y += 16;
    };

    const drawGridRow = (cells) => {
      // cells: [{ label, value, span (1..4) }]
      const colW = W / 4;
      let maxH = 24;
      doc.font("Helvetica-Bold").fontSize(8.2);
      const heights = cells.map((c) => {
        const cw = colW * (c.span || 1);
        const val = safeText(c.value) || "—";
        const h = doc.heightOfString(val, { width: cw - 10 });
        return Math.max(24, h + 14);
      });
      maxH = Math.max(...heights);
      ensureSpace(maxH + 2);

      let cx = X;
      cells.forEach((c) => {
        const cw = colW * (c.span || 1);
        doc.rect(cx, y, cw, maxH).strokeColor(COLORS.gridBorder).lineWidth(0.6).stroke();
        doc.fillColor(COLORS.muted).font("Helvetica").fontSize(6.2)
          .text(safeText(c.label).toUpperCase(), cx + 5, y + 3.5, { width: cw - 10, lineBreak: false });
        doc.fillColor(COLORS.text).font("Helvetica-Bold").fontSize(8.2)
          .text(safeText(c.value) || "—", cx + 5, y + 11, { width: cw - 10 });
        cx += cw;
      });
      y += maxH;
    };

    const drawBoxBorderAround = (startY, endY) => {
      doc.rect(X, startY, W, endY - startY).strokeColor(COLORS.border).lineWidth(0.8).stroke();
    };

    // Watermark if draft
    if (auto?.status === "rascunho") {
      doc.rect(X, y, W, 18).dash(4, { space: 3 }).strokeColor(COLORS.danger).lineWidth(1.2).stroke();
      doc.undash();
      doc.fillColor(COLORS.danger).font("Helvetica-Bold").fontSize(8.5)
        .text("RASCUNHO — DOCUMENTO SEM VALIDADE OFICIAL", X, y + 5, { width: W, align: "center" });
      y += 24;
    }

    // Header with Crest
    const headerStartY = y;
    if (BRASAO_BUFFER) {
      try {
        doc.image(BRASAO_BUFFER, X + 2, y, { fit: [54, 52], align: "center", valign: "center" });
      } catch { /* ignore invalid image */ }
    }
    const instX = X + 62;
    const instW = W - 124;
    doc.fillColor(COLORS.text).font("Helvetica").fontSize(7.2)
      .text("ESTADO DO MARANHÃO · SECRETARIA DE ESTADO DA SEGURANÇA PÚBLICA", instX, y + 2, { width: instW, align: "center" });
    doc.text("POLÍCIA MILITAR DO MARANHÃO — PMMA", instX, y + 12, { width: instW, align: "center" });
    doc.fillColor(COLORS.verde900).font("Helvetica-Bold").fontSize(12)
      .text("BATALHÃO DE POLÍCIA AMBIENTAL", instX, y + 23, { width: instW, align: "center" });
    doc.fillColor(COLORS.muted).font("Helvetica").fontSize(7.1)
      .text(isAgentes
        ? "VIA DOS AGENTES / PROCESSO (BPA) · AUTUAÇÃO ELETRÔNICA EM CAMPO (AI-e)"
        : "VIA DO AUTUADO · AUTUAÇÃO ELETRÔNICA EM CAMPO (AI-e)",
      instX, y + 39, { width: instW, align: "center" });

    y = Math.max(headerStartY + 55, doc.y + 4);
    doc.moveTo(X, y).lineTo(X + W, y).strokeColor(COLORS.verde900).lineWidth(1.6).stroke();
    doc.moveTo(X, y + 2.5).lineTo(X + W, y + 2.5).strokeColor(COLORS.verde900).lineWidth(0.7).stroke();
    y += 9;

    // Document title bar
    const tipoDoc = safeText(f.tipoDocumento || "Auto de Infração Ambiental").toUpperCase();
    const numTxt = safeText(`Nº ${auto?.numero || "—"}`);
    doc.rect(X, y, W, 23).fill(COLORS.verde900);
    doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(10.5)
      .text(tipoDoc, X + 8, y + 6.5, { width: W - 160, lineBreak: false });
    doc.fillColor(COLORS.ambarLight).font("Helvetica-Bold").fontSize(10)
      .text(numTxt, X + W - 155, y + 7, { width: 147, align: "right", lineBreak: false });
    y += 29;

    // Section 1 — Documento e Local
    const s1Start = y;
    const regiao = { ilha: "Grande Ilha de São Luís", interior: "Interior do Maranhão (Fora da Grande Ilha)" }[auto?.regiao] || "—";
    const latTxt = f.latitude ? `${f.latitude} (${toDMS(f.latitude, true)})` : "—";
    const lngTxt = f.longitude ? `${f.longitude} (${toDMS(f.longitude, false)})` : "—";
    drawSectionHeader("1. Documento e Local da Ocorrência");
    const biomaParts = [f.bioma || "—"];
    if (f.bioma) {
      const bm = auto?.biomaMeta || null;
      if (bm?.sistemaCosteiro && !String(f.bioma).includes("Zona Costeira")) {
        biomaParts.push("Sistema Costeiro-Marinho");
      }
      const lngNum = Number(String(f.longitude || "").replace(",", "."));
      const hasLng = String(f.longitude || "").trim() !== "" && Number.isFinite(lngNum);
      const amzLegal = typeof bm?.amazoniaLegal === "boolean"
        ? bm.amazoniaLegal
        : (hasLng ? lngNum < -44.0 : null);
      if (amzLegal === true) biomaParts.push("Amazônia Legal — Oeste 44° W");
      else if (amzLegal === false) biomaParts.push("Fora da Amazônia Legal");
    }
    const biomaTxt = biomaParts.length > 1 ? `${biomaParts[0]} (${biomaParts.slice(1).join(" · ")})` : biomaParts[0];
    drawGridRow([
      { label: "Data/Hora da Lavratura", value: fmtDataHora(f.dataHora), span: 1 },
      { label: "Unidade", value: f.unidade || "Batalhão de Polícia Ambiental", span: 1 },
      { label: "UF", value: f.uf || "MA", span: 1 },
      { label: "Bioma", value: biomaTxt, span: 1 }
    ]);
    drawGridRow([
      { label: "Município", value: f.municipio || "—", span: 2 },
      { label: "Região", value: regiao, span: 2 }
    ]);
    drawGridRow([
      { label: "Latitude", value: latTxt, span: 1 },
      { label: "Longitude", value: lngTxt, span: 1 },
      { label: "Precisão GPS", value: f.gpsPrecisao ? `±${f.gpsPrecisao} m` : "Manual", span: 1 },
      { label: "CAR", value: f.car || "—", span: 1 }
    ]);
    drawGridRow([
      { label: "Endereço / Referência", value: f.referencia || "—", span: 4 }
    ]);
    if (auto?.areaMedida && Number(auto.areaMedida.areaM2) > 0) {
      const am = auto.areaMedida;
      const m2Str = Number(am.areaM2).toLocaleString("pt-BR", { maximumFractionDigits: 1 });
      const haStr = Number(am.areaHa).toLocaleString("pt-BR", { minimumFractionDigits: 4, maximumFractionDigits: 4 });
      const pStr = Number(am.perimetroM || 0).toLocaleString("pt-BR", { maximumFractionDigits: 1 });
      const verts = Array.isArray(am.vertices) ? am.vertices : [];
      drawGridRow([
        { label: "Área Medida no Mapa", value: `${m2Str} m² (${haStr} ha)`, span: 2 },
        { label: "Perímetro / Vértices", value: `${pStr} m · ${verts.length} vértice(s)`, span: 2 }
      ]);
      if (verts.length >= 3) {
        const shown = verts.slice(0, 20).map((pt, idx) => `V${idx + 1}: ${toDMS(pt[0], true)} ${toDMS(pt[1], false)}`).join(" | ");
        const extra = verts.length > 20 ? ` (+${verts.length - 20} vértices)` : "";
        drawGridRow([
          { label: "Vértices do Polígono (GMS)", value: `${shown}${extra}`, span: 4 }
        ]);
      }
    }
    if (auto?.analiseAmbiental) {
      const aa = auto.analiseAmbiental;
      const partes = [];
      if (Array.isArray(aa.ucs) && aa.ucs.length) {
        partes.push(`UC: ${aa.ucs.map((u) => `${u.nome} (${u.grupo || u.categoria}${u.esfera ? " · " + u.esfera : ""})`).join("; ")}`);
      }
      if (Array.isArray(aa.tis) && aa.tis.length) {
        partes.push(`TI: ${aa.tis.map((t) => `${t.nome}${t.fase ? " (" + t.fase + ")" : ""}`).join("; ")}`);
      }
      const appHits = Array.isArray(aa.app?.itens) ? aa.app.itens.filter((i) => i.nivel === "alto" || i.nivel === "medio") : [];
      if (appHits.length) {
        partes.push(`APP (indicativo — confirmar em campo): ${appHits.slice(0, 3).map((i) => `${i.tipo} "${i.nome}" a ~${i.distanciaM} m`).join("; ")}`);
      }
      if (partes.length) {
        drawGridRow([
          { label: "Sobreposição / Análise Ambiental", value: partes.join(" | "), span: 4 }
        ]);
      }
    }
    drawBoxBorderAround(s1Start, y);
    y += 7;

    // Section 2 — Autuado
    const pj = f.tipoPessoa === "PJ";
    const ender = [
      f.logradouro,
      f.numeroEnd,
      f.bairro,
      f.cidadeEnd && `${f.cidadeEnd}/${f.ufEnd || ""}`,
      f.cep && `CEP ${f.cep}`
    ].filter(Boolean).join(", ");

    const s2Start = y;
    drawSectionHeader("2. Identificação do Autuado");
    drawGridRow([
      { label: pj ? "Razão Social" : "Nome Completo", value: f.nome || "—", span: 3 },
      { label: pj ? "CNPJ" : "CPF", value: f.documento || "—", span: 1 }
    ]);
    drawGridRow([
      { label: pj ? "Inscrição Estadual" : "RG / Órgão Emissor", value: f.rgIe || "—", span: 1 },
      { label: "Telefone", value: f.telefone || "—", span: 1 },
      { label: "E-mail", value: f.email || "—", span: 2 }
    ]);
    drawGridRow([
      { label: "Endereço para Notificação", value: ender || "—", span: 4 }
    ]);
    drawBoxBorderAround(s2Start, y);
    y += 7;

    // Section 3 — Dispositivo(s) Legal(is)
    const enqs = normalizarEnqs(auto);
    const isAI = (f.tipoDocumento || "Auto de Infração Ambiental") === "Auto de Infração Ambiental";
    const sec3Title = enqs.length > 1
      ? `3. Dispositivos Legais Infringidos (${enqs.length} artigos)`
      : "3. Dispositivo Legal Infringido";

    const s3Start = y;
    drawSectionHeader(sec3Title);
    if (enqs.length > 1) {
      // Table header
      const cIdx = 22;
      const cArt = 152;
      const cSub = 82;
      const cCond = W - cIdx - cArt - cSub;
      ensureSpace(18);
      doc.rect(X, y, W, 15).fillAndStroke(COLORS.tableHead, COLORS.gridBorder);
      doc.fillColor(COLORS.verde900).font("Helvetica-Bold").fontSize(6.6);
      doc.text("#", X + 4, y + 4.5, { width: cIdx - 6 });
      doc.text("ARTIGO / NORMA / FUNDAMENTO", X + cIdx + 4, y + 4.5, { width: cArt - 8 });
      doc.text("CONDUTA / MEMÓRIA DE CÁLCULO", X + cIdx + cArt + 4, y + 4.5, { width: cCond - 8 });
      doc.text("SUBTOTAL", X + cIdx + cArt + cCond + 2, y + 4.5, { width: cSub - 6, align: "right" });
      y += 15;

      enqs.forEach((e, idx) => {
        const vincTxt = safeText(e.vinculoLei || e.base || "");
        const artBlock = [safeText(e.artigo), safeText(e.norma), vincTxt && vincTxt !== safeText(e.norma) ? `Vínculo: ${vincTxt}` : ""].filter(Boolean).join("\n");
        const condBlock = [safeText(e.resumo || e.titulo || "—"), e.memoria ? `Cálculo: ${safeText(e.memoria)}` : ""].filter(Boolean).join("\n");
        doc.font("Helvetica").fontSize(7.4);
        const h1 = doc.heightOfString(artBlock, { width: cArt - 8 });
        const h2 = doc.heightOfString(condBlock, { width: cCond - 8 });
        const rowH = Math.max(24, Math.max(h1, h2) + 8);
        ensureSpace(rowH + 4);

        doc.rect(X, y, cIdx, rowH).strokeColor(COLORS.gridBorder).lineWidth(0.5).stroke();
        doc.rect(X + cIdx, y, cArt, rowH).stroke();
        doc.rect(X + cIdx + cArt, y, cCond, rowH).stroke();
        doc.rect(X + cIdx + cArt + cCond, y, cSub, rowH).stroke();

        doc.fillColor(COLORS.text).font("Helvetica-Bold").fontSize(7.5)
          .text(String(idx + 1), X + 4, y + 4, { width: cIdx - 6 });
        doc.font("Helvetica-Bold").fontSize(7.4)
          .text(safeText(e.artigo || "—"), X + cIdx + 4, y + 4, { width: cArt - 8 });
        const artTitleY = doc.y + 1;
        doc.fillColor(COLORS.muted).font("Helvetica").fontSize(6.6)
          .text([safeText(e.norma), vincTxt && vincTxt !== safeText(e.norma) ? `Vínculo: ${vincTxt}` : ""].filter(Boolean).join("\n"), X + cIdx + 4, artTitleY, { width: cArt - 8 });

        doc.fillColor(COLORS.text).font("Helvetica").fontSize(7.3)
          .text(safeText(e.resumo || e.titulo || "—"), X + cIdx + cArt + 4, y + 4, { width: cCond - 8 });
        if (e.memoria) {
          doc.fillColor(COLORS.muted).font("Helvetica-Oblique").fontSize(6.6)
            .text(`Cálculo: ${safeText(e.memoria)}`, X + cIdx + cArt + 4, doc.y + 1.5, { width: cCond - 8 });
        }

        doc.fillColor(COLORS.text).font("Helvetica-Bold").fontSize(7.8)
          .text(brl(e.total), X + cIdx + cArt + cCond + 2, y + 4, { width: cSub - 6, align: "right" });
        y += rowH;
      });
    } else {
      const prim = enqs[0] || {};
      const modoLabel = {
        federal: "Automático — Federal / Estadual (MA)",
        municipal_ilha: "Automático — Municipal (Grande Ilha)",
        municipal_manual: "Manual — Infração Municipal (Fora da Grande Ilha)"
      }[prim.modo || f.modo] || "—";
      drawGridRow([
        { label: "Modo de Enquadramento", value: modoLabel, span: 2 },
        { label: "Norma", value: prim.norma || f.leiMunicipal || "—", span: 2 }
      ]);
      drawGridRow([
        { label: "Artigo", value: prim.artigo || f.artigoManual || "—", span: 2 },
        { label: "Lei Vinculada / Fundamento", value: prim.vinculoLei || prim.base || prim.titulo || f.tipoManual || "—", span: 2 }
      ]);
      if (prim.resumo) {
        drawGridRow([{ label: "Conduta Tipificada", value: prim.resumo, span: 4 }]);
      }
      if (prim.memoria || auto?.memoria) {
        drawGridRow([{ label: "Memória de Cálculo", value: prim.memoria || auto?.memoria, span: 4 }]);
      }
    }

    // Descrição circunstanciada
    const descTxt = safeText(f.descricao || "—");
    doc.font("Helvetica").fontSize(8);
    const descH = Math.max(26, doc.heightOfString(`Descrição circunstanciada: ${descTxt}`, { width: W - 12 }) + 10);
    if (y + descH > maxY()) {
      drawBoxBorderAround(s3Start, y);
      doc.addPage();
      y = doc.page.margins.top;
      drawSectionHeader("3. Dispositivo(s) Legal(is) Infringido(s) — Continuação");
    }
    doc.rect(X, y, W, descH).strokeColor(COLORS.gridBorder).lineWidth(0.6).stroke();
    doc.fillColor(COLORS.text).font("Helvetica-Bold").fontSize(7.9)
      .text("Descrição circunstanciada: ", X + 6, y + 5, { continued: true, width: W - 12 });
    doc.font("Helvetica").fontSize(7.9).text(descTxt, { width: W - 12 });
    y += descH;

    // Total bar
    ensureSpace(24);
    doc.rect(X, y, W, 22).fillAndStroke(COLORS.ambarBg, COLORS.border);
    const totalLabel = isAI
      ? (enqs.length > 1 ? `VALOR TOTAL DA MULTA (${enqs.length} ARTIGOS)` : "VALOR TOTAL DA MULTA")
      : "VALOR DE REFERÊNCIA";
    doc.fillColor(COLORS.verde900).font("Helvetica-Bold").fontSize(8.5)
      .text(totalLabel, X + 8, y + 7, { width: W - 150, lineBreak: false });
    doc.fillColor(COLORS.verde900).font("Helvetica-Bold").fontSize(11.5)
      .text(brl(auto?.total || 0), X + W - 145, y + 5.5, { width: 137, align: "right", lineBreak: false });
    y += 22;
    drawBoxBorderAround(Math.min(s3Start, y - 22), y);
    y += 7;

    // Prazo de defesa box
    const prazo = addDiasUteis(f.dataHora || Date.now(), 10).toLocaleDateString("pt-BR");
    const avisoTxt = isAI
      ? `PRAZO DE DEFESA — RITO ESTADUAL DO MARANHÃO: o autuado poderá, no prazo de 10 (dez) dias úteis contados da ciência desta autuação, apresentar defesa ou impugnação dirigida à autoridade ambiental competente, conforme a IN SEMA nº 01/2024 e a Lei Estadual nº 5.405/1992. O não oferecimento de defesa no prazo implicará o prosseguimento do processo administrativo. Data limite estimada: ${prazo} (desconsiderados feriados).`
      : `${safeText(f.tipoDocumento || "NOTIFICAÇÃO").toUpperCase()}: o autuado fica ${f.tipoDocumento === "Termo de Notificação" ? "NOTIFICADO a apresentar documentação/regularizar a situação" : "ADVERTIDO quanto à irregularidade constatada"} no prazo de 10 (dez) dias úteis, conforme a IN SEMA nº 01/2024 e a Lei Estadual nº 5.405/1992, sob pena de lavratura de auto de infração.`;
    doc.font("Helvetica").fontSize(7.6);
    const avisoH = doc.heightOfString(avisoTxt, { width: W - 14 }) + 10;
    ensureSpace(avisoH + 6);
    doc.rect(X, y, W, avisoH).fillAndStroke(COLORS.avisoBg, COLORS.ambar);
    doc.fillColor(COLORS.text).font("Helvetica").fontSize(7.6)
      .text(avisoTxt, X + 7, y + 5, { width: W - 14 });
    y += avisoH + 7;

    // Section 4 — Termo de Apreensão
    if (f.apreensaoAtivo) {
      const itens = Array.isArray(auto?.itens) ? auto.itens : [];
      const totalItens = itens.reduce((s, i) => s + (Number(i.valor) || 0), 0);
      const s4Start = y;
      drawSectionHeader("4. Termo de Apreensão / Depósito");

      const c1 = 22, c3 = 46, c4 = 62, c5 = 82, c2 = W - c1 - c3 - c4 - c5;
      ensureSpace(16);
      doc.rect(X, y, W, 14).fillAndStroke(COLORS.tableHead, COLORS.gridBorder);
      doc.fillColor(COLORS.verde900).font("Helvetica-Bold").fontSize(6.6);
      doc.text("#", X + 4, y + 4, { width: c1 - 6 });
      doc.text("DESCRIÇÃO", X + c1 + 4, y + 4, { width: c2 - 8 });
      doc.text("QTD.", X + c1 + c2 + 2, y + 4, { width: c3 - 6, align: "right" });
      doc.text("UNID.", X + c1 + c2 + c3 + 4, y + 4, { width: c4 - 8 });
      doc.text("VALOR EST.", X + c1 + c2 + c3 + c4 + 2, y + 4, { width: c5 - 6, align: "right" });
      y += 14;

      itens.forEach((it, idx) => {
        const desc = safeText(it.descricao || "—");
        doc.font("Helvetica").fontSize(7.6);
        const rh = Math.max(16, doc.heightOfString(desc, { width: c2 - 8 }) + 6);
        ensureSpace(rh + 2);
        doc.rect(X, y, c1, rh).strokeColor(COLORS.gridBorder).lineWidth(0.5).stroke();
        doc.rect(X + c1, y, c2, rh).stroke();
        doc.rect(X + c1 + c2, y, c3, rh).stroke();
        doc.rect(X + c1 + c2 + c3, y, c4, rh).stroke();
        doc.rect(X + c1 + c2 + c3 + c4, y, c5, rh).stroke();

        doc.fillColor(COLORS.text).font("Helvetica").fontSize(7.5);
        doc.text(String(idx + 1), X + 4, y + 3.5, { width: c1 - 6 });
        doc.text(desc, X + c1 + 4, y + 3.5, { width: c2 - 8 });
        doc.text(safeText(it.quantidade), X + c1 + c2 + 2, y + 3.5, { width: c3 - 6, align: "right" });
        doc.text(safeText(it.unidade), X + c1 + c2 + c3 + 4, y + 3.5, { width: c4 - 8 });
        doc.text(it.valor !== "" && it.valor != null ? brl(it.valor) : "—", X + c1 + c2 + c3 + c4 + 2, y + 3.5, { width: c5 - 6, align: "right" });
        y += rh;
      });

      ensureSpace(16);
      doc.rect(X, y, W - c5, 16).strokeColor(COLORS.gridBorder).lineWidth(0.5).stroke();
      doc.rect(X + W - c5, y, c5, 16).stroke();
      doc.fillColor(COLORS.text).font("Helvetica-Bold").fontSize(7.8)
        .text("Total estimado dos bens apreendidos", X + 6, y + 4.5, { width: W - c5 - 12 });
      doc.text(brl(totalItens), X + W - c5 + 2, y + 4.5, { width: c5 - 6, align: "right" });
      y += 16;

      drawGridRow([{ label: "Fiel Depositário / Local de Depósito", value: f.depositario || "—", span: 4 }]);
      drawBoxBorderAround(s4Start, y);
      y += 7;
    }

    // Section 5 — Termo de Embargo
    if (f.embargoAtivo) {
      const s5Start = y;
      drawSectionHeader(`${f.apreensaoAtivo ? "5" : "4"}. Termo de Embargo / Interdição`);
      drawGridRow([
        { label: "Área Embargada", value: f.embargoArea ? `${Number(f.embargoArea).toLocaleString("pt-BR")} ha` : "—", span: 1 },
        { label: "Área / Atividade Interditada", value: f.embargoDescricao || "—", span: 3 }
      ]);
      ensureSpace(16);
      doc.rect(X, y, W, 15).strokeColor(COLORS.gridBorder).lineWidth(0.5).stroke();
      doc.fillColor(COLORS.muted).font("Helvetica-Oblique").fontSize(6.9)
        .text("O descumprimento do embargo constitui infração prevista no art. 79 do Decreto nº 6.514/2008.", X + 6, y + 4.5, { width: W - 12 });
      y += 15;
      drawBoxBorderAround(s5Start, y);
      y += 7;
    }

    // Registro Fotográfico
    const fotos = Array.isArray(auto?.fotos) ? auto.fotos.slice(0, 4).map(decodeDataUrl).filter(Boolean) : [];
    if (fotos.length) {
      const imgGap = 8;
      const cols = fotos.length <= 2 ? 2 : Math.min(4, fotos.length);
      const cellW = (W - 12 - imgGap * (cols - 1)) / cols;
      const cellH = Math.min(115, cellW * 0.72);
      ensureSpace(cellH + 30);
      const fStart = y;
      drawSectionHeader("Registro Fotográfico");
      let fx = X + 6;
      const fy = y + 6;
      fotos.forEach((buf) => {
        try {
          doc.rect(fx, fy, cellW, cellH).strokeColor(COLORS.border).lineWidth(0.6).stroke();
          doc.image(buf, fx + 1, fy + 1, { fit: [cellW - 2, cellH - 2], align: "center", valign: "center" });
        } catch { /* ignore unreadable image */ }
        fx += cellW + imgGap;
      });
      y = fy + cellH + 6;
      drawBoxBorderAround(fStart, y);
      y += 7;
    }

    // Assinaturas
    const sigAgBuf = decodeDataUrl(auto?.sig?.agente);
    const sigAuBuf = decodeDataUrl(auto?.sig?.autuado);
    const sigNeed = f.recusa ? 132 : 98;
    ensureSpace(sigNeed);
    const sigStart = y;
    drawSectionHeader("Assinaturas");
    const halfW = (W - 24) / 2;
    const leftX = X + 8;
    const rightX = X + 16 + halfW;
    const boxTop = y + 6;
    const sigImgH = 44;

    if (sigAgBuf) {
      try { doc.image(sigAgBuf, leftX + 10, boxTop, { fit: [halfW - 20, sigImgH], align: "center", valign: "center" }); } catch { /* ignore */ }
    }
    if (f.recusa) {
      doc.rect(rightX + 8, boxTop + 6, halfW - 16, sigImgH - 12).dash(3, { space: 2 }).strokeColor(COLORS.danger).lineWidth(1).stroke();
      doc.undash();
      doc.fillColor(COLORS.danger).font("Helvetica-Bold").fontSize(8)
        .text("AUTUADO RECUSOU-SE A ASSINAR", rightX + 8, boxTop + 18, { width: halfW - 16, align: "center" });
    } else if (sigAuBuf) {
      try { doc.image(sigAuBuf, rightX + 10, boxTop, { fit: [halfW - 20, sigImgH], align: "center", valign: "center" }); } catch { /* ignore */ }
    }

    const lineY = boxTop + sigImgH + 3;
    doc.moveTo(leftX, lineY).lineTo(leftX + halfW, lineY).strokeColor("#000000").lineWidth(0.7).stroke();
    doc.moveTo(rightX, lineY).lineTo(rightX + halfW, lineY).strokeColor("#000000").lineWidth(0.7).stroke();

    doc.fillColor(COLORS.text).font("Helvetica-Bold").fontSize(7.6)
      .text(safeText(`${f.agentePosto || ""} ${f.agenteNome || "Agente"}`), leftX, lineY + 3, { width: halfW, align: "center" });
    doc.font("Helvetica").fontSize(7)
      .text(safeText(`Matrícula/RE ${f.agenteMatricula || "—"} — Agente Autuador`), leftX, lineY + 13, { width: halfW, align: "center" });

    doc.font("Helvetica-Bold").fontSize(7.6)
      .text(safeText(f.nome || "Autuado"), rightX, lineY + 3, { width: halfW, align: "center" });
    doc.font("Helvetica").fontSize(7)
      .text(safeText(`Autuado — ${pj ? "CNPJ" : "CPF"} ${f.documento || "—"}`), rightX, lineY + 13, { width: halfW, align: "center" });

    y = lineY + 28;
    if (f.recusa) {
      const tLineY = y + 18;
      doc.moveTo(leftX, tLineY).lineTo(leftX + halfW, tLineY).strokeColor("#000000").lineWidth(0.7).stroke();
      doc.moveTo(rightX, tLineY).lineTo(rightX + halfW, tLineY).strokeColor("#000000").lineWidth(0.7).stroke();

      doc.fillColor(COLORS.text).font("Helvetica-Bold").fontSize(7.5)
        .text(safeText(f.test1Nome || "Testemunha 1"), leftX, tLineY + 3, { width: halfW, align: "center" });
      doc.font("Helvetica").fontSize(6.9)
        .text(safeText(`Testemunha 1 — ${f.test1Doc || "—"}`), leftX, tLineY + 13, { width: halfW, align: "center" });

      doc.font("Helvetica-Bold").fontSize(7.5)
        .text(safeText(f.test2Nome || "Testemunha 2"), rightX, tLineY + 3, { width: halfW, align: "center" });
      doc.font("Helvetica").fontSize(6.9)
        .text(safeText(`Testemunha 2 — ${f.test2Doc || "—"}`), rightX, tLineY + 13, { width: halfW, align: "center" });
      y = tLineY + 27;
    }
    drawBoxBorderAround(sigStart, y);
    y += 10;

    // Footer
    ensureSpace(16);
    doc.moveTo(X, y).lineTo(X + W, y).strokeColor(COLORS.border).lineWidth(0.6).stroke();
    y += 4;
    const statusMap = { rascunho: "Rascunho", pendente: "Pendente", sincronizado: "Sincronizado" };
    const footLeft = safeText(`Status: ${statusMap[auto?.status] || "Registrado"}${auto?.protocolo ? ` · Protocolo ${auto.protocolo}` : ""}`);
    const footRight = safeText(`Emitido em ${new Date().toLocaleString("pt-BR")} · AI-e BPA/PMMA`);
    doc.fillColor(COLORS.muted).font("Helvetica").fontSize(6.8)
      .text(footLeft, X, y, { width: W / 2, lineBreak: false })
      .text(footRight, X + W / 2, y, { width: W / 2, align: "right", lineBreak: false });

    // Anexo — Documentos do Autuado (EXCLUSIVO da Via dos Agentes)
    if (isAgentes) {
      const docsList = Array.isArray(auto?.docsAutuado)
        ? auto.docsAutuado.slice(0, 4).map((d) => ({
            tipo: safeText(d?.tipo || "Documento"),
            descricao: safeText(d?.descricao || ""),
            buf: decodeDataUrl(d?.dataUrl)
          })).filter((d) => d.buf)
        : [];
      if (docsList.length) {
        doc.addPage();
        y = doc.page.margins.top;

        doc.rect(X, y, W, 32).fillAndStroke(COLORS.verde900, COLORS.verde900);
        doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(9.5)
          .text("ANEXO — DOCUMENTOS DO AUTUADO (USO INTERNO / PROCESSO BPA)", X + 8, y + 6, { width: W - 16, lineBreak: false });
        doc.fillColor(COLORS.ambarLight).font("Helvetica").fontSize(7.6)
          .text(safeText(`Auto Nº ${auto?.numero || "—"} · Autuado: ${f.nome || "—"} (${pj ? "CNPJ" : "CPF"} ${f.documento || "—"})`), X + 8, y + 19, { width: W - 16, lineBreak: false });
        y += 40;

        const gap = 12;
        const colW = (W - gap) / 2;
        const imgH = 225;
        const capH = 22;
        const cardH = imgH + capH + 10;

        docsList.forEach((d, idx) => {
          const col = idx % 2;
          if (col === 0 && idx > 0) {
            y += cardH + gap;
          }
          if (col === 0 && y + cardH > maxY()) {
            doc.addPage();
            y = doc.page.margins.top;
          }
          const cx = X + col * (colW + gap);
          doc.rect(cx, y, colW, cardH).strokeColor(COLORS.border).lineWidth(0.7).stroke();
          try {
            doc.image(d.buf, cx + 5, y + 5, { fit: [colW - 10, imgH], align: "center", valign: "center" });
          } catch { /* ignore unreadable image */ }
          const capTxt = safeText(`${idx + 1}. ${d.tipo}${d.descricao ? ` — ${d.descricao}` : ""}`);
          doc.rect(cx, y + imgH + 10, colW, capH).fillAndStroke(COLORS.verdeSoft, COLORS.gridBorder);
          doc.fillColor(COLORS.verde900).font("Helvetica-Bold").fontSize(7.5)
            .text(capTxt, cx + 5, y + imgH + 15, { width: colW - 10, align: "center", ellipsis: true, lineBreak: false });
        });
      }
    }

    doc.end();
  });
}

module.exports = { generateAutoPdfBuffer };
