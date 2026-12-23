/*
 * AI-e BPA — Auto de Infração Eletrônico do Batalhão de Polícia Ambiental (PMMA)
 * Aplicação offline-first (vanilla JS, sem build).
 */
(function () {
  "use strict";

  // ======================================================================
  // Utilidades
  // ======================================================================
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const form = $("#form-auto");
  const F = (name) => form.elements.namedItem(name);

  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const brl = (v) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const digits = (s) => String(s || "").replace(/\D/g, "");
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function nowLocalInput(d = new Date()) {
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  function fmtDataHora(v) {
    if (!v) return "—";
    const d = new Date(v);
    return isNaN(d) ? v : d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  }
  function toDMS(dec, isLat) {
    const raw = String(dec ?? "").trim().replace(",", ".");
    const n = Number(raw);
    if (!raw || !isFinite(n)) return "";
    const hemi = isLat ? (n < 0 ? "S" : "N") : (n < 0 ? "W" : "E");
    const totalTenths = Math.round(Math.abs(n) * 36000);
    const g = Math.floor(totalTenths / 36000);
    const rem = totalTenths % 36000;
    const m = Math.floor(rem / 600);
    const s = ((rem % 600) / 10).toFixed(1);
    return `${g}°${String(m).padStart(2, "0")}'${String(s).padStart(4, "0")}" ${hemi}`;
  }
  function decimalToDmsParts(dec, isLat) {
    const raw = String(dec ?? "").trim().replace(",", ".");
    const n = Number(raw);
    if (!raw || !isFinite(n)) return null;
    const hemi = isLat ? (n < 0 ? "S" : "N") : (n < 0 ? "W" : "E");
    const totalCentis = Math.round(Math.abs(n) * 360000);
    const g = Math.floor(totalCentis / 360000);
    const rem = totalCentis % 360000;
    const m = Math.floor(rem / 6000);
    const s = ((rem % 6000) / 100).toFixed(2);
    return { graus: String(g), minutos: String(m).padStart(2, "0"), segundos: s, hemi };
  }
  /** Soma dias úteis (seg–sex), desconsiderando feriados. */
  function addDiasUteis(date, n) {
    const d = new Date(date);
    let c = 0;
    while (c < n) { d.setDate(d.getDate() + 1); const w = d.getDay(); if (w !== 0 && w !== 6) c++; }
    return d;
  }

  let toastTimer;
  function toast(msg, isErr = false) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.toggle("err", isErr);
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 3200);
  }

  // ---------- CPF / CNPJ ----------
  function validaCPF(v) {
    const c = digits(v);
    if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
    let s = 0; for (let i = 0; i < 9; i++) s += +c[i] * (10 - i);
    let d1 = (s * 10) % 11; if (d1 === 10) d1 = 0; if (d1 !== +c[9]) return false;
    s = 0; for (let i = 0; i < 10; i++) s += +c[i] * (11 - i);
    let d2 = (s * 10) % 11; if (d2 === 10) d2 = 0; return d2 === +c[10];
  }
  function validaCNPJ(v) {
    const c = digits(v);
    if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
    const calc = (len) => {
      const w = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
      const s = w.reduce((a, wi, i) => a + +c[i] * wi, 0);
      const r = s % 11; return r < 2 ? 0 : 11 - r;
    };
    return calc(12) === +c[12] && calc(13) === +c[13];
  }
  function maskCPF(v) { const d = digits(v).slice(0, 11); return d.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2"); }
  function maskCNPJ(v) { const d = digits(v).slice(0, 14); return d.replace(/^(\d{2})(\d)/, "$1.$2").replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d)/, ".$1/$2").replace(/(\d{4})(\d)/, "$1-$2"); }
  function maskTel(v) { const d = digits(v).slice(0, 11); if (d.length <= 10) return d.replace(/^(\d{2})(\d)/, "($1) $2").replace(/(\d{4})(\d)/, "$1-$2"); return d.replace(/^(\d{2})(\d)(\d{4})(\d)/, "($1) $2 $3-$4"); }
  function maskCEP(v) { return digits(v).slice(0, 8).replace(/^(\d{5})(\d)/, "$1-$2"); }

  // ======================================================================
  // Brasão oficial (PNG transparente) + preload dataURL para exportação HTML
  // ======================================================================
  const BRASAO = "assets/brasao.png?v=5";
  let brasaoDataUrl = null;
  fetch(BRASAO).then((r) => r.ok ? r.blob() : null).then((blob) => {
    if (!blob) return;
    const fr = new FileReader();
    fr.onload = () => { brasaoDataUrl = fr.result; };
    fr.readAsDataURL(blob);
  }).catch(() => {});

  // ======================================================================
  // Municípios / região
  // ======================================================================
  const MUNICIPIOS = [...window.MUNICIPIOS_MA].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const MUN_MAP = new Map(MUNICIPIOS.map((m) => [norm(m), m]));
  const ILHA = new Set(window.GRANDE_ILHA.map(norm));
  $("#dl-municipios").innerHTML = MUNICIPIOS.map((m) => `<option value="${esc(m)}">`).join("");

  function detectaRegiao(municipio) {
    const n = norm(municipio);
    if (!n) return { valido: false, codigo: "", label: "Informe o município" };
    if (!MUN_MAP.has(n)) return { valido: false, codigo: "invalido", label: "Município não encontrado na lista do Maranhão" };
    return ILHA.has(n)
      ? { valido: true, codigo: "ilha", nome: MUN_MAP.get(n), label: "Grande Ilha de São Luís" }
      : { valido: true, codigo: "interior", nome: MUN_MAP.get(n), label: "Interior do Maranhão (Fora da Grande Ilha)" };
  }

  // ======================================================================
  // Conectividade
  // ======================================================================
  const net = { simOffline: localStorage.getItem("bpa-sim-offline") === "1" };
  const isOnline = () => navigator.onLine && !net.simOffline;
  function renderNet() {
    const b = $("#net-toggle"), on = isOnline();
    b.classList.toggle("offline", !on);
    $(".net-label", b).textContent = on ? "Online" : (navigator.onLine ? "Modo Campo (offline)" : "Offline (sem rede)");
    b.setAttribute("aria-pressed", String(!on));
  }
  $("#net-toggle").addEventListener("click", () => {
    net.simOffline = !net.simOffline;
    localStorage.setItem("bpa-sim-offline", net.simOffline ? "1" : "0");
    renderNet();
    toast(isOnline() ? "Conectado — autos pendentes podem ser sincronizados." : "Modo campo ativado — os autos ficam salvos no dispositivo.");
    if (currentRoute === "sync") renderSync();
  });
  window.addEventListener("online", () => {
    renderNet();
    updateAccessGate();
    if (isAccessUnlocked()) ensureTalaoIfNeeded(false).catch(() => {});
  });
  window.addEventListener("offline", () => { renderNet(); updateAccessGate(); renderTalaoBanner(); });

  // ======================================================================
  // Numeração automática por Talão Eletrônico (PMA-AAAA-XXXXXX)
  // ======================================================================
  let cacheAutos = [];
  const TALAO_PADRAO_LOCAL = 30;
  const TALAO_AVISO_BAIXO = 5;

  function anoAtualTalao() {
    return new Date().getFullYear();
  }
  function getActiveAgenteUid() {
    return window.Cloud?.getUser?.()?.uid || window.Cloud?.getCachedSession?.()?.uid || "";
  }
  function talaoCacheKeyLocal(uid, ano) {
    return `bpa-taloes-${uid}-${ano}`;
  }
  function fmtNumAuto(ano, seq) {
    return `PMA-${ano}-${String(Math.max(0, Number(seq) || 0)).padStart(6, "0")}`;
  }
  function getTaloesLocais(ano = anoAtualTalao()) {
    const uidAg = getActiveAgenteUid();
    if (!uidAg) return [];
    try {
      const raw = JSON.parse(localStorage.getItem(talaoCacheKeyLocal(uidAg, ano)) || "[]");
      if (!Array.isArray(raw)) return [];
      return raw
        .map((t) => {
          const inicio = Number(t?.inicio) || 0;
          const fim = Number(t?.fim) || 0;
          if (inicio <= 0 || fim < inicio) return null;
          const usadoAte = Math.min(fim, Math.max(inicio - 1, Number(t?.usadoAte ?? (inicio - 1))));
          return {
            ...t,
            ano: Number(t?.ano) || ano,
            inicio,
            fim,
            tamanho: Number(t?.tamanho) || (fim - inicio + 1),
            usadoAte,
            status: usadoAte >= fim ? "esgotado" : "ativo"
          };
        })
        .filter((t) => t && t.ano === Number(ano))
        .sort((a, b) => a.inicio - b.inicio);
    } catch {
      return [];
    }
  }
  function saveTaloesLocais(ano, list) {
    const uidAg = getActiveAgenteUid();
    if (!uidAg) return;
    try {
      localStorage.setItem(talaoCacheKeyLocal(uidAg, ano), JSON.stringify(list));
    } catch { /* ignore quota */ }
  }
  function parseTalaoNumero(numero) {
    const m = String(numero || "").match(/^PMA-(\d{4})-(\d{1,6})$/);
    if (!m) return null;
    return { ano: Number(m[1]), seq: Number(m[2]) };
  }
  function reconciliarTaloesComAutos(ano = anoAtualTalao()) {
    const list = getTaloesLocais(ano);
    if (!list.length) return list;
    let changed = false;
    for (const a of cacheAutos || []) {
      const p = parseTalaoNumero(a?.numero);
      if (!p || p.ano !== Number(ano)) continue;
      const t = list.find((item) => p.seq >= item.inicio && p.seq <= item.fim);
      if (t && p.seq > t.usadoAte) {
        t.usadoAte = p.seq;
        t.status = t.usadoAte >= t.fim ? "esgotado" : "ativo";
        changed = true;
      }
    }
    if (changed) saveTaloesLocais(ano, list);
    return list;
  }
  function resumoTalaoAtual(ano = anoAtualTalao()) {
    const taloes = reconciliarTaloesComAutos(ano);
    const ativo = taloes.find((t) => t.usadoAte < t.fim) || null;
    const restantes = taloes.reduce((s, t) => s + Math.max(0, t.fim - t.usadoAte), 0);
    const totalAlocado = taloes.reduce((s, t) => s + (Number(t.tamanho) || (t.fim - t.inicio + 1)), 0);
    const proximo = ativo ? fmtNumAuto(ano, ativo.usadoAte + 1) : "";
    const faixaTexto = ativo ? `${fmtNumAuto(ano, ativo.inicio)} a ${fmtNumAuto(ano, ativo.fim)}` : "";
    return {
      ano: Number(ano),
      temTalao: taloes.length > 0,
      taloes,
      ativo,
      proximo,
      faixaTexto,
      restantes,
      totalAlocado
    };
  }
  function isContingenciaNumero(numero) {
    return /^PMA-\d{4}-R\d{4}-\d{3,}$/.test(String(numero || ""));
  }
  function isDemoNumero(numero) {
    return /^PMA-\d{4}-DEMO-/.test(String(numero || ""));
  }
  function atualizarHintNumeroAuto(numero) {
    const el = $("#numero-talao-hint");
    if (!el) return;
    if (isDemoNumero(numero)) {
      el.className = "talao-hint";
      el.textContent = "Exemplo demonstrativo (não consome seu talão oficial).";
      return;
    }
    if (isContingenciaNumero(numero)) {
      el.className = "talao-hint warn";
      el.textContent = "⚠ Contingência offline (sem talão disponível). Ao reconectar, baixe novo talão (+30).";
      return;
    }
    const r = resumoTalaoAtual();
    if (r.ativo) {
      el.className = r.restantes <= TALAO_AVISO_BAIXO ? "talao-hint warn" : "talao-hint";
      el.textContent = `Talão exclusivo (${r.faixaTexto}) · ${r.restantes} restante(s)`;
    } else {
      el.className = "talao-hint";
      el.textContent = "Número exclusivo do agente.";
    }
  }
  function renderTalaoBanner() {
    const banner = $("#talao-banner");
    const titulo = $("#talao-banner-titulo");
    const meta = $("#talao-banner-meta");
    const btn = $("#btn-talao-renovar");
    if (!banner || !titulo || !meta || !btn) return;
    if (!getActiveAgenteUid()) {
      banner.hidden = true;
      return;
    }
    const r = resumoTalaoAtual();
    banner.hidden = false;
    if (!r.temTalao) {
      banner.classList.add("warn");
      titulo.textContent = `📘 Talão ${r.ano} ainda não baixado neste aparelho`;
      meta.innerHTML = `<span>Conecte-se à internet para receber seu bloco exclusivo de <b>${TALAO_PADRAO_LOCAL} números</b>. Sem sinal, será usada numeração de contingência por RE.</span>`;
      btn.hidden = false;
      btn.textContent = `⟳ Baixar talão (+${TALAO_PADRAO_LOCAL})`;
      return;
    }
    if (!r.ativo || r.restantes === 0) {
      banner.classList.add("warn");
      titulo.textContent = `⚠ Talão ${r.ano} esgotado (0 restantes)`;
      meta.innerHTML = `<span>Baixe um novo bloco de ${TALAO_PADRAO_LOCAL} números ao conectar. Enquanto estiver offline, novos autos usam contingência por RE.</span>`;
      btn.hidden = false;
      btn.textContent = `⟳ Baixar novo talão (+${TALAO_PADRAO_LOCAL})`;
      return;
    }
    const baixo = r.restantes <= TALAO_AVISO_BAIXO;
    banner.classList.toggle("warn", baixo);
    titulo.textContent = `${baixo ? "⚠" : "📘"} Talão ${r.ano}: ${r.faixaTexto}`;
    meta.innerHTML = `<span>Próximo: <b class="mono">${esc(r.proximo)}</b></span><span>Saldo: <b>${r.restantes} restante(s)</b></span>`;
    btn.hidden = r.restantes > 10;
    btn.textContent = `⟳ Baixar novo talão (+${TALAO_PADRAO_LOCAL})`;
  }
  function renderTalaoRowHtml(t, { showAgente = false } = {}) {
    const usados = Math.max(0, t.usadoAte - t.inicio + 1);
    const tam = Number(t.tamanho) || (t.fim - t.inicio + 1);
    const rest = Math.max(0, t.fim - t.usadoAte);
    const pct = Math.min(100, Math.round((usados / Math.max(1, tam)) * 100));
    const esg = rest === 0 || t.status === "esgotado";
    return `<div class="talao-row${esg ? " esgotado" : ""}">
      <div class="talao-row-main">
        <strong class="mono">${esc(fmtNumAuto(t.ano, t.inicio))} — ${esc(fmtNumAuto(t.ano, t.fim))}</strong>
        <div class="talao-row-meta">
          ${showAgente ? `<span><b>${esc(t.agentePosto)} ${esc(t.agenteNome)}</b> (RE ${esc(t.agenteMatricula)})</span>` : ""}
          <span>Usados: <b>${usados}/${tam}</b></span>
          <span>Restantes: <b>${rest}</b></span>
          ${!esg ? `<span>Próximo: <b class="mono">${esc(fmtNumAuto(t.ano, t.usadoAte + 1))}</b></span>` : ""}
        </div>
      </div>
      <div class="talao-row-stat">
        <div class="talao-progress" aria-hidden="true"><span style="width:${pct}%"></span></div>
        <span class="status ${esg ? "st-rascunho" : "badge-ativo"}">${esg ? "Esgotado" : "Ativo"}</span>
      </div>
    </div>`;
  }
  function renderSyncTalao() {
    const resEl = $("#sync-talao-resumo");
    const listEl = $("#sync-talao-lista");
    const btn = $("#btn-sync-talao-renovar");
    if (!resEl || !listEl) return;
    const r = resumoTalaoAtual();
    if (!r.temTalao) {
      resEl.textContent = `Nenhum talão baixado em ${r.ano}. Conecte-se para receber ${TALAO_PADRAO_LOCAL} números exclusivos.`;
      listEl.innerHTML = `<div class="vazio">Sem talão ativo no momento.</div>`;
      if (btn) btn.hidden = false;
      return;
    }
    resEl.textContent = `${r.taloes.length} talão(ões) em ${r.ano} · ${r.restantes} número(s) disponível(is) · Próximo: ${r.proximo || "—"}`;
    listEl.innerHTML = [...r.taloes].reverse().map((t) => renderTalaoRowHtml(t)).join("");
    if (btn) btn.hidden = r.restantes > 10;
  }
  async function ensureTalaoIfNeeded(forceNew = false, { feedback = false } = {}) {
    if (!window.Cloud?.ensureTalao) return null;
    if (!isOnline() || !window.Cloud.getUser?.()) {
      if (feedback) toast("Conecte-se à internet com sua conta para baixar o talão.", true);
      return null;
    }
    try {
      const res = await window.Cloud.ensureTalao({ ano: anoAtualTalao(), forceNew, minRemaining: TALAO_AVISO_BAIXO });
      reconciliarTaloesComAutos();
      renderTalaoBanner();
      if (currentRoute === "sync") renderSyncTalao();
      if (feedback) {
        if (res?.novoTalao) {
          toast(`📘 Novo talão entregue: ${fmtNumAuto(res.novoTalao.ano, res.novoTalao.inicio)} a ${fmtNumAuto(res.novoTalao.ano, res.novoTalao.fim)} (${res.novoTalao.tamanho} números).`);
        } else if (res?.remaining > 10) {
          toast(`Você ainda possui ${res.remaining} números disponíveis no talão atual.`);
        } else {
          toast(`Talão atualizado (${res?.remaining || 0} restante(s)).`);
        }
      }
      return res;
    } catch (err) {
      if (feedback) toast(err.message || "Falha ao baixar talão.", true);
      return null;
    }
  }
  function proximoNumero({ peek = false, demo = false } = {}) {
    const ano = anoAtualTalao();
    if (demo) {
      const key = `bpa-demo-seq-${ano}`;
      const maxDemo = (cacheAutos || []).filter((a) => String(a.numero || "").startsWith(`PMA-${ano}-DEMO-`))
        .reduce((m, a) => Math.max(m, parseInt(String(a.numero).split("-").pop(), 10) || 0), 0);
      const n = Math.max(parseInt(localStorage.getItem(key) || "0", 10), maxDemo) + 1;
      localStorage.setItem(key, String(n));
      return `PMA-${ano}-DEMO-${String(n).padStart(3, "0")}`;
    }

    const taloes = reconciliarTaloesComAutos(ano);
    const ativo = taloes.find((t) => t.usadoAte < t.fim);
    if (ativo) {
      const nextSeq = ativo.usadoAte + 1;
      if (!peek) {
        ativo.usadoAte = nextSeq;
        ativo.status = ativo.usadoAte >= ativo.fim ? "esgotado" : "ativo";
        saveTaloesLocais(ano, taloes);
        if (isOnline() && window.Cloud?.getUser?.() && window.Cloud?.syncTalaoUsage) {
          window.Cloud.syncTalaoUsage(ativo.id, ativo.usadoAte, ativo.fim).catch(() => {});
        }
      }
      return fmtNumAuto(ano, nextSeq);
    }

    // Contingência offline sem colisão entre agentes usando os 4 últimos dígitos da Matrícula/RE
    const agente = JSON.parse(localStorage.getItem("bpa-agente") || "{}");
    const sess = window.Cloud?.getCachedSession?.() || {};
    const reDigits = digits(agente.agenteMatricula || sess.matricula || "0000");
    const re4 = (reDigits.slice(-4) || "0000").padStart(4, "0");
    const prefix = `PMA-${ano}-R${re4}-`;
    const key = `bpa-cont-${ano}-${re4}`;
    const maxExist = (cacheAutos || []).filter((a) => String(a.numero || "").startsWith(prefix))
      .reduce((m, a) => Math.max(m, parseInt(String(a.numero).slice(prefix.length), 10) || 0), 0);
    const n = Math.max(parseInt(localStorage.getItem(key) || "0", 10), maxExist) + 1;
    if (!peek) localStorage.setItem(key, String(n));
    return prefix + String(n).padStart(3, "0");
  }
  function confirmarUsoNumero(numero) {
    if (!numero || isDemoNumero(numero)) return;
    if (isContingenciaNumero(numero)) {
      const m = String(numero).match(/^PMA-(\d{4})-R(\d{4})-(\d+)$/);
      if (m) {
        const key = `bpa-cont-${m[1]}-${m[2]}`;
        const prev = parseInt(localStorage.getItem(key) || "0", 10);
        const cur = parseInt(m[3], 10) || 0;
        if (cur > prev) localStorage.setItem(key, String(cur));
      }
      renderTalaoBanner();
      return;
    }
    const p = parseTalaoNumero(numero);
    if (!p) return;
    const taloes = getTaloesLocais(p.ano);
    const t = taloes.find((item) => p.seq >= item.inicio && p.seq <= item.fim);
    if (!t) return;
    if (p.seq > t.usadoAte) {
      t.usadoAte = p.seq;
      t.status = t.usadoAte >= t.fim ? "esgotado" : "ativo";
      saveTaloesLocais(p.ano, taloes);
      if (isOnline() && window.Cloud?.getUser?.() && window.Cloud?.syncTalaoUsage) {
        window.Cloud.syncTalaoUsage(t.id, t.usadoAte, t.fim).catch(() => {});
      }
    }
    const rest = taloes.reduce((s, item) => s + Math.max(0, item.fim - item.usadoAte), 0);
    renderTalaoBanner();
    if (currentRoute === "sync") renderSyncTalao();
    if (rest <= TALAO_AVISO_BAIXO && isOnline()) {
      ensureTalaoIfNeeded(false).catch(() => {});
    }
  }

  // ======================================================================
  // Modelo
  // ======================================================================
  function novoAuto({ demo = false } = {}) {
    const agente = JSON.parse(localStorage.getItem("bpa-agente") || "{}");
    const numero = proximoNumero({ peek: !demo, demo });
    return {
      id: uid(), numero, status: "rascunho", criadoEm: new Date().toISOString(),
      f: {
        tipoDocumento: "Auto de Infração Ambiental", numero, dataHora: nowLocalInput(),
        unidade: "Batalhão de Polícia Ambiental", uf: "MA", bioma: "Amazônia",
        tipoPessoa: "PF", ufEnd: "MA", modo: "federal", quantidade: 1,
        agentePosto: agente.agentePosto || "Sd PM", agenteNome: agente.agenteNome || "", agenteMatricula: agente.agenteMatricula || ""
      },
      artigoId: null, enquadramentos: [], itens: [], fotos: [], docsAutuado: [], sig: { agente: null, autuado: null },
      total: 0, memoria: "", regiao: "", areaMedida: null, analiseAmbiental: null, biomaMeta: null
    };
  }
  const artigoById = (id) => window.LEGISLACAO.find((a) => a.id === id);

  function normalizarEnquadramentos(auto) {
    if (!auto) return [];
    if (Array.isArray(auto.enquadramentos) && auto.enquadramentos.length) {
      return auto.enquadramentos;
    }
    const f = auto.f || {};
    if (f.modo === "municipal_manual" && (f.leiMunicipal || f.artigoManual)) {
      const val = Number(f.valorManual ?? auto.total) || 0;
      return [{
        uid: uid(),
        modo: "municipal_manual",
        artigoId: null,
        categoria: "Municipal",
        artigo: f.artigoManual || "",
        titulo: f.tipoManual || "Infração municipal",
        norma: f.leiMunicipal || "",
        base: f.leiMunicipal || "",
        resumo: f.tipoManual || "",
        quantidade: "",
        valorBase: String(val || ""),
        acrescimo: "",
        total: Math.round(val * 100) / 100,
        memoria: auto.memoria || (val ? `Valor arbitrado pelo agente conforme ${f.leiMunicipal || "lei municipal"}` : "")
      }];
    }
    const art = artigoById(auto.artigoId);
    if (art) {
      const calcRes = window.calcularMulta(art.calc, {
        quantidade: f.quantidade || 1,
        valorBase: f.valorBase,
        acrescimo: f.acrescimo
      });
      const total = Number(auto.total) > 0 ? Number(auto.total) : calcRes.total;
      return [{
        uid: uid(),
        modo: art.esfera === "municipal" ? "municipal_ilha" : "federal",
        artigoId: art.id,
        categoria: art.categoria,
        artigo: art.artigo,
        titulo: art.titulo,
        norma: art.norma,
        base: art.base,
        resumo: art.resumo,
        quantidade: f.quantidade ?? 1,
        valorBase: f.valorBase ?? (art.calc.min ?? ""),
        acrescimo: f.acrescimo ?? (art.calc.acrescimo ?? ""),
        total: Math.round(total * 100) / 100,
        memoria: auto.memoria || calcRes.memoria
      }];
    }
    return [];
  }

  // ======================================================================
  // Roteamento
  // ======================================================================
  let currentRoute = "painel";
  const wiz = { auto: null, step: 1, dirty: false, pendingArtigo: null, editEnqUid: null, situacaoDica: "" };

  function parseHash() {
    const hash = location.hash.replace(/^#\/?/, "") || "painel";
    const [name, param] = hash.split("/");
    return { name, param };
  }

  async function navigate(name, param, { updateHash = true } = {}) {
    if (!isAccessUnlocked()) return;

    // Ao sair do assistente com alterações, salva como rascunho
    if (currentRoute === "novo" && wiz.dirty && wiz.auto && (name !== "novo" && name !== "editar" || param !== wiz.auto.id)) {
      await salvar("rascunho", { silencioso: true });
      toast(`Rascunho ${wiz.auto.numero} salvo automaticamente.`);
    }

    const view = name === "editar" ? "novo" : name;
    if (!$(`[data-view="${view}"]`)) {
      return navigate("painel", null, { updateHash });
    }
    if (view === "admin" && !isCurrentUserAdmin()) {
      toast("Acesso restrito a administradores.", true);
      return navigate("painel", null, { updateHash });
    }
    currentRoute = view;
    $$(".view").forEach((v) => (v.hidden = v.dataset.view !== view));
    $$("[data-route]").forEach((a) => { if (a.dataset.route === view) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    if (updateHash) {
      const target = name === "editar" && param ? `editar/${param}` : view;
      try { history.replaceState(null, "", `#/${target}`); } catch { /* ambiente restrito */ }
    }
    window.scrollTo({ top: 0 });

    if (view === "painel") await renderPainel();
    else if (view === "legislacao") renderLegislacao();
    else if (view === "sync") await renderSync();
    else if (view === "admin") await renderAdmin();
    else if (view === "novo") {
      if (name === "editar" && param) {
        if (!wiz.auto || wiz.auto.id !== param) {
          const a = await DB.get(param);
          if (!a) { toast("Auto não encontrado.", true); return navigate("painel"); }
          if (a.status === "sincronizado") { toast("Autos sincronizados não podem ser editados.", true); return navigate("painel"); }
          abrirAssistente(structuredClone(a));
        }
      } else {
        const reaproveitar = wiz.auto && !wiz.dirty && !cacheAutos.some((a) => a.id === wiz.auto.id);
        if (reaproveitar) {
          const numAtual = proximoNumero({ peek: true });
          wiz.auto.numero = numAtual;
          wiz.auto.f.numero = numAtual;
          wiz.auto.f.dataHora = nowLocalInput();
          wiz.auto.artigoId = null;
          wiz.auto.enquadramentos = [];
          abrirAssistente(wiz.auto);
        }
        else abrirAssistente(novoAuto());
      }
    }
  }

  function route() {
    const { name, param } = parseHash();
    return navigate(name, param, { updateHash: false });
  }

  document.addEventListener("click", (e) => {
    const nav = e.target.closest("[data-route], [data-nav]");
    if (!nav) return;
    e.preventDefault();
    navigate(nav.dataset.route || nav.dataset.nav);
  });
  window.addEventListener("hashchange", route);

  async function refreshCache() {
    cacheAutos = await DB.list();
    const pend = cacheAutos.filter((a) => a.status === "pendente").length;
    $$("[data-pending-count]").forEach((b) => { b.textContent = pend; b.hidden = pend === 0; });
    return cacheAutos;
  }

  // ======================================================================
  // Painel
  // ======================================================================
  const statusLabel = { rascunho: "Rascunho", pendente: "Pendente", sincronizado: "Sincronizado" };
  const artigoTexto = (a) => {
    const list = normalizarEnquadramentos(a);
    if (!list.length) return "";
    if (list.length === 1) {
      const e = list[0];
      if (e.modo === "municipal_manual") return `${e.artigo || ""} — ${e.norma || ""}`.trim();
      return norm(e.artigo) === norm(e.titulo) ? e.artigo : `${e.artigo} — ${e.titulo}`;
    }
    return `${list.map((e) => e.artigo || e.titulo).join("; ")} (${list.length} artigos)`;
  };

  function cardAuto(a, { sync = false } = {}) {
    const termos = [a.f?.apreensaoAtivo && "Apreensão", a.f?.embargoAtivo && "Embargo"].filter(Boolean).join(" · ");
    return `<article class="auto-card">
      <div>
        <div class="auto-top">
          <span class="auto-num">${esc(a.numero)}</span>
          <span class="status st-${a.status}">${statusLabel[a.status]}</span>
        </div>
        <div class="auto-meta">
          <span>${esc(a.f?.tipoDocumento)}</span>
          <span><b>${esc(a.f?.nome || "Autuado não informado")}</b></span>
          <span>📍 ${esc(a.f?.municipio || "—")}</span>
          <span>🕑 ${esc(fmtDataHora(a.f?.dataHora))}</span>
        </div>
        <div class="auto-meta">
          <span>${esc(artigoTexto(a) || "Sem enquadramento")}</span>
          ${termos ? `<span>🔗 ${esc(termos)}</span>` : ""}
          ${a.protocolo ? `<span>Protocolo: <b>${esc(a.protocolo)}</b></span>` : ""}
        </div>
        <div class="auto-valor">${brl(a.total)}</div>
      </div>
      <div class="auto-actions">
        ${sync ? "" : `<button type="button" class="btn btn-ghost btn-sm" data-act="via" data-id="${a.id}">📄 Via Oficial</button>
        <button type="button" class="btn btn-ghost btn-sm" data-act="editar" data-id="${a.id}" ${a.status === "sincronizado" ? 'disabled title="Auto sincronizado — edição bloqueada"' : ""}>✎ Editar</button>`}
        <button type="button" class="btn btn-primary btn-sm" data-act="sync" data-id="${a.id}" ${a.status !== "pendente" ? "disabled" : ""}
          title="${a.status === "rascunho" ? "Finalize o auto para sincronizar" : ""}">⟳ Sincronizar</button>
        ${sync ? "" : `<button type="button" class="btn btn-ghost btn-sm" data-act="excluir" data-id="${a.id}" aria-label="Excluir ${esc(a.numero)}">🗑 Excluir</button>`}
      </div>
    </article>`;
  }

  async function renderPainel() {
    const autos = await refreshCache();
    reconciliarTaloesComAutos();
    renderTalaoBanner();
    $("#kpi-total").textContent = autos.length;
    $("#kpi-pend").textContent = autos.filter((a) => a.status === "pendente").length;
    $("#kpi-termos").textContent = autos.reduce((n, a) => n + (a.f?.apreensaoAtivo ? 1 : 0) + (a.f?.embargoAtivo ? 1 : 0), 0);
    $("#kpi-valor").textContent = brl(autos.filter((a) => a.status !== "rascunho").reduce((s, a) => s + (Number(a.total) || 0), 0));
    filtrarLista();
  }

  function filtrarLista() {
    const q = norm($("#f-busca").value), st = $("#f-status").value;
    const list = cacheAutos.filter((a) => {
      if (st && a.status !== st) return false;
      if (!q) return true;
      const enqSearch = normalizarEnquadramentos(a).map((e) => `${e.artigo} ${e.titulo} ${e.norma}`).join(" ");
      return norm([a.numero, a.f?.nome, a.f?.municipio, artigoTexto(a), enqSearch, a.f?.documento].join(" ")).includes(q);
    });
    $("#lista-autos").innerHTML = list.length ? list.map((a) => cardAuto(a)).join("")
      : `<div class="vazio">${cacheAutos.length ? "Nenhum auto corresponde ao filtro." : "Nenhum auto registrado. Toque em <b>Lavrar Novo Auto</b> ou carregue o exemplo demonstrativo."}</div>`;
  }
  $("#f-busca").addEventListener("input", filtrarLista);
  $("#f-status").addEventListener("change", filtrarLista);

  // Ações dos cartões (delegação)
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const id = b.dataset.id;
    if (b.dataset.act === "via") abrirVia(await DB.get(id));
    else if (b.dataset.act === "editar") navigate("editar", id);
    else if (b.dataset.act === "sync") { await sincronizar([id]); }
    else if (b.dataset.act === "excluir") confirmarExclusao(id);
  });

  function confirmarExclusao(id) {
    const a = cacheAutos.find((x) => x.id === id);
    const dlg = $("#modal-confirm");
    $("#confirm-msg").innerHTML = `O auto <b>${esc(a?.numero)}</b> será removido permanentemente deste dispositivo.` +
      (a?.status === "pendente" ? " <b>Atenção:</b> ele ainda não foi sincronizado." : "");
    dlg.returnValue = "";
    dlg.showModal();
    dlg.addEventListener("close", async function h() {
      dlg.removeEventListener("close", h);
      if (dlg.returnValue === "ok") {
        await DB.remove(id);
        toast("Auto excluído.");
        currentRoute === "sync" ? renderSync() : renderPainel();
      }
      dlg.returnValue = "";
    });
  }

  // ======================================================================
  // Assistente de lavratura
  // ======================================================================
  const sigs = {};

  function lerForm() {
    const f = {};
    for (const el of form.elements) {
      if (!el.name) continue;
      if (el.type === "radio") { if (el.checked) f[el.name] = el.value; }
      else if (el.type === "checkbox") f[el.name] = el.checked;
      else f[el.name] = el.value;
    }
    return f;
  }
  function escreverForm(f) {
    form.reset();
    for (const el of form.elements) {
      if (!el.name || !(el.name in f)) continue;
      const v = f[el.name];
      if (el.type === "radio") el.checked = el.value === v;
      else if (el.type === "checkbox") el.checked = !!v;
      else el.value = v ?? "";
    }
  }

  const GUIA_KEY = "bpa-modo-guiado";
  function aplicarModoGuiado(ativo) {
    document.body.classList.toggle("guia-off", !ativo);
    const btn = $("#btn-guia-toggle");
    if (btn) {
      btn.setAttribute("aria-pressed", String(ativo));
      btn.textContent = ativo ? "🎓 Modo Guiado: ON" : "🎓 Modo Guiado: OFF";
    }
    try { localStorage.setItem(GUIA_KEY, ativo ? "1" : "0"); } catch { /* ignore */ }
  }
  $("#btn-guia-toggle")?.addEventListener("click", () => {
    const ativo = document.body.classList.contains("guia-off");
    aplicarModoGuiado(ativo);
    toast(ativo ? "Modo Guiado ativado." : "Modo Guiado ocultado.");
  });
  $("#btn-guia-modal")?.addEventListener("click", () => {
    const dlg = $("#modal-guia");
    if (dlg && !dlg.open) dlg.showModal();
  });

  function limparErrosEtapa() {
    const box = $("#wiz-erros");
    if (!box) return;
    box.hidden = true;
    box.innerHTML = "";
  }
  function mostrarErrosEtapa(erros) {
    const box = $("#wiz-erros");
    if (!box) return;
    if (!erros || !erros.length) { limparErrosEtapa(); return; }
    box.innerHTML = `<strong>Falta preencher nesta etapa:</strong><ul>${erros.map((m) => `<li>${esc(m)}</li>`).join("")}</ul>`;
    box.hidden = false;
    box.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function abrirAssistente(auto) {
    clearTimeout(analiseDebounce);
    analiseReqSeq++;
    appReqSeq++;
    wiz.auto = auto;
    wiz.auto.enquadramentos = structuredClone(normalizarEnquadramentos(auto));
    wiz.auto.artigoId = null;
    wiz.editEnqUid = null;
    wiz.situacaoDica = "";
    wiz.dirty = false;
    escreverForm(auto.f);
    limparErrosEtapa();
    $("#wiz-title").textContent = auto.criadoEm && cacheAutos.some((a) => a.id === auto.id) ? "Editar Auto" : "Lavrar Novo Auto";
    $("#wiz-numero").textContent = auto.numero;
    atualizarHintNumeroAuto(auto.numero);
    $("#wiz-status-label").textContent = statusLabel[auto.status] || "Novo";
    $$(".invalid", form).forEach((el) => el.classList.remove("invalid"));
    atualizarRegiao(); atualizarPessoa(); validarDocumento(false);
    atualizarModo(false);
    renderEnquadramentos();
    recalcular();
    if (!Array.isArray(auto.docsAutuado)) auto.docsAutuado = [];
    renderItens(); renderFotos(); renderDocsAutuado();
    toggleTermos();
    sigs.agente.set(auto.sig?.agente || null);
    sigs.autuado.set(auto.sig?.autuado || null);
    biomaManual = false;
    wiz.areaParaMulta = null;
    const biomaInfo = $("#bioma-auto-info");
    if (biomaInfo) { biomaInfo.hidden = true; biomaInfo.textContent = ""; biomaInfo.classList.remove("manual"); }
    const mapPrev = $("#gps-map-preview");
    if (mapPrev) mapPrev.hidden = true;
    setAreaDrawUI(false);
    const savedVerts = Array.isArray(auto.areaMedida?.vertices) ? auto.areaMedida.vertices : [];
    if (mapaCtrl) {
      const mData = mapaCtrl.setVertices(savedVerts, { silent: true, fit: false });
      renderAreaResult(mData);
    } else {
      renderAreaResult(auto.areaMedida?.areaM2 > 0 ? { ...auto.areaMedida, hasPolygon: true } : { vertices: [], areaM2: 0, areaHa: 0, perimetroM: 0, hasPolygon: false });
    }
    if (auto.analiseAmbiental) {
      renderAnaliseAmbiental(auto.analiseAmbiental);
    } else {
      const box = $("#geo-analise-box");
      if (box) box.hidden = true;
    }
    carregarOverlayProtegido();
    syncDmsFromDecimal();
    const initLat = parseCoord(auto.f.latitude), initLng = parseCoord(auto.f.longitude);
    const hasCoords = isFinite(initLat) && isFinite(initLng) && initLat >= -90 && initLat <= 90 && initLng >= -180 && initLng <= 180;
    const infoParts = [];
    if (auto.f.gpsPrecisao) infoParts.push(`Precisão ±${auto.f.gpsPrecisao} m`);
    if (hasCoords) infoParts.push(`${toDMS(initLat, true)} ${toDMS(initLng, false)}`);
    $("#gps-info").textContent = infoParts.join(" · ");
    mostrarAlertaGps("");
    atualizarLinkMapa();

    if (wiz.pendingArtigo) {
      const art = artigoById(wiz.pendingArtigo);
      wiz.pendingArtigo = null;
      if (art) {
        if (art.esfera === "municipal" && !F("municipio").value) { F("municipio").value = "São Luís"; atualizarRegiao(); }
        F("modo").value = art.esfera === "municipal" ? "municipal_ilha" : "federal";
        atualizarModo(false);
        const added = adicionarArtigoPorId(art.id);
        if (added) abrirEdicaoEnquadramento(added.uid);
        wiz.dirty = true;
        irEtapa(3);
        toast(`${art.artigo} adicionado ao Auto — ajuste a quantidade/valor se necessário.`);
        return;
      }
    }
    irEtapa(1);
  }

  function irEtapa(n) {
    wiz.step = n;
    limparErrosEtapa();
    $$("fieldset.step").forEach((fs) => (fs.hidden = Number(fs.dataset.step) !== n));
    $$("#stepper button").forEach((b) => {
      const s = Number(b.dataset.step);
      if (s === n) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current");
      b.classList.toggle("done", s < n);
    });
    $("#btn-voltar").disabled = n === 1;
    $("#btn-proximo").hidden = n === 4;
    $("#btn-finalizar").hidden = n !== 4;
    if (n === 4) requestAnimationFrame(() => { sigs.agente.resize(); sigs.autuado.resize(); });
    $("#view-novo").scrollIntoView({ block: "start" });
  }

  $("#stepper").addEventListener("click", (e) => { const b = e.target.closest("button[data-step]"); if (b) irEtapa(Number(b.dataset.step)); });
  $("#btn-voltar").addEventListener("click", () => irEtapa(Math.max(1, wiz.step - 1)));
  $("#btn-proximo").addEventListener("click", () => {
    const erros = validarEtapa(wiz.step);
    if (erros.length) { mostrarErrosEtapa(erros); toast(erros[0], true); return; }
    limparErrosEtapa();
    irEtapa(Math.min(4, wiz.step + 1));
  });
  $("#btn-rascunho").addEventListener("click", async () => { await salvar("rascunho"); });
  $("#btn-finalizar").addEventListener("click", finalizar);

  // ---------- Etapa 1: região / GPS ----------
  function atualizarRegiao() {
    const r = detectaRegiao(F("municipio").value);
    const badge = $("#regiao-badge");
    badge.className = "regiao " + ({ ilha: "regiao-ilha", interior: "regiao-interior", invalido: "regiao-invalido" }[r.codigo] || "regiao-none");
    badge.textContent = r.codigo === "ilha" ? `🏝 ${r.label}` : r.codigo === "interior" ? `🌳 ${r.label}` : r.label;
    if (wiz.auto) wiz.auto.regiao = r.codigo;
    // Liberação dos modos de enquadramento
    const ilhaIn = $('#modo-ilha input'), manIn = $('#modo-manual input');
    ilhaIn.disabled = r.codigo !== "ilha";
    manIn.disabled = r.codigo !== "interior";
    if ((ilhaIn.checked && ilhaIn.disabled) || (manIn.checked && manIn.disabled)) {
      F("modo").value = "federal";
      atualizarModo(true);
    }
    return r;
  }

  let syncingCoords = false;
  let mapLayer = "sat";
  let biomaManual = false;

  function parseCoord(v) {
    const s = String(v ?? "").trim().replace(",", ".");
    if (!s) return NaN;
    return Number(s);
  }

  function isValidLatLng(lat, lng) {
    return isFinite(lat) && isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
  }

  function getDmsEls(prefix) {
    return {
      graus: $(`#${prefix}-graus`),
      minutos: $(`#${prefix}-minutos`),
      segundos: $(`#${prefix}-segundos`),
      hemi: $(`#${prefix}-hemi`)
    };
  }

  function clearDmsInvalid(prefix) {
    const els = getDmsEls(prefix);
    [els.graus, els.minutos, els.segundos].forEach((el) => el?.classList.remove("invalid"));
  }

  function readDmsAxis(prefix) {
    const isLat = prefix === "lat";
    const maxDeg = isLat ? 90 : 180;
    const els = getDmsEls(prefix);
    if (!els.graus || !els.minutos || !els.segundos || !els.hemi) {
      return { empty: true, valid: false, value: NaN, badFields: [] };
    }
    const gRaw = els.graus.value.trim();
    const mRaw = els.minutos.value.trim();
    const sRaw = els.segundos.value.trim().replace(",", ".");
    if (!gRaw && !mRaw && !sRaw) {
      return { empty: true, valid: false, value: NaN, badFields: [] };
    }
    const badFields = [];
    let g = Number(gRaw.replace(",", "."));
    let m = mRaw ? Number(mRaw.replace(",", ".")) : 0;
    let s = sRaw ? Number(sRaw) : 0;
    let hemi = els.hemi.value;

    if (isFinite(g) && g < 0) {
      g = Math.abs(g);
      hemi = isLat ? "S" : "W";
      els.hemi.value = hemi;
    }

    if (!gRaw || !isFinite(g) || !Number.isInteger(g) || g < 0 || g > maxDeg) {
      badFields.push(els.graus);
    }
    if (!isFinite(m) || !Number.isInteger(m) || m < 0 || m > 59) {
      badFields.push(els.minutos);
    }
    if (!isFinite(s) || s < 0 || s >= 60) {
      badFields.push(els.segundos);
    }
    if (!badFields.length && g === maxDeg && (m > 0 || s > 0)) {
      badFields.push(m > 0 ? els.minutos : els.segundos);
    }

    if (badFields.length) {
      return { empty: false, valid: false, value: NaN, badFields };
    }
    const sign = (hemi === "S" || hemi === "W") ? -1 : 1;
    const dec = (g + m / 60 + s / 3600) * sign;
    return { empty: false, valid: true, value: dec, badFields: [] };
  }

  function syncDmsFromDecimal() {
    if (syncingCoords) return;
    syncingCoords = true;
    try {
      [["lat", "latitude", true, "S"], ["lng", "longitude", false, "W"]].forEach(([prefix, fieldName, isLat, defHemi]) => {
        const els = getDmsEls(prefix);
        if (!els.graus) return;
        clearDmsInvalid(prefix);
        const val = parseCoord(F(fieldName)?.value);
        const max = isLat ? 90 : 180;
        if (!isFinite(val) || Math.abs(val) > max) {
          if (!String(F(fieldName)?.value || "").trim()) {
            els.graus.value = "";
            els.minutos.value = "";
            els.segundos.value = "";
            els.hemi.value = defHemi;
          }
          return;
        }
        const parts = decimalToDmsParts(val, isLat);
        if (!parts) return;
        els.graus.value = parts.graus;
        els.minutos.value = parts.minutos;
        els.segundos.value = parts.segundos;
        els.hemi.value = parts.hemi;
      });
    } finally {
      syncingCoords = false;
    }
  }

  function syncDecimalFromDms(prefix) {
    if (syncingCoords) return;
    const fieldName = prefix === "lat" ? "latitude" : "longitude";
    const axis = readDmsAxis(prefix);
    clearDmsInvalid(prefix);
    syncingCoords = true;
    try {
      if (axis.empty) {
        F(fieldName).value = "";
        F(fieldName).classList.remove("invalid");
      } else if (!axis.valid) {
        axis.badFields.forEach((el) => el?.classList.add("invalid"));
        F(fieldName).value = "";
      } else {
        F(fieldName).value = axis.value.toFixed(6);
        F(fieldName).classList.remove("invalid");
      }
    } finally {
      syncingCoords = false;
    }
    const lat = parseCoord(F("latitude").value);
    const lng = parseCoord(F("longitude").value);
    if (isValidLatLng(lat, lng)) {
      $("#gps-info").textContent = `${toDMS(lat, true)} · ${toDMS(lng, false)}`;
      biomaManual = false;
      aplicarBiomaAutomatico(lat, lng, F("municipio").value, { force: true, dirty: true });
      agendarAnaliseAmbiental(lat, lng);
    } else if (axis.empty) {
      $("#gps-info").textContent = "";
    }
    atualizarLinkMapa();
  }

  function formatarBiomaDoc(f, biomaMeta) {
    const base = f?.bioma || "";
    if (!base) return "";
    const partes = [base];
    if (biomaMeta?.sistemaCosteiro && !base.includes("Zona Costeira")) {
      partes.push("Sistema Costeiro-Marinho");
    }
    const lngNum = parseCoord(f?.longitude);
    const amzLegal = typeof biomaMeta?.amazoniaLegal === "boolean"
      ? biomaMeta.amazoniaLegal
      : (Number.isFinite(lngNum) && lngNum >= -180 && lngNum <= 180 ? lngNum < -44.0 : null);
    if (amzLegal === true) partes.push("Amazônia Legal — Oeste 44° W");
    else if (amzLegal === false) partes.push("Fora da Amazônia Legal — Leste 44° W");
    return partes.length > 1 ? `${partes[0]} (${partes.slice(1).join(" · ")})` : partes[0];
  }

  function aplicarBiomaAutomatico(lat, lng, municipio, { force = false, dirty = false } = {}) {
    if (typeof window.detectarBioma !== "function") return null;
    if (biomaManual && !force) return null;
    const res = window.detectarBioma(lat, lng, municipio);
    if (!res?.bioma) return null;
    const sel = F("bioma");
    if (sel && Array.from(sel.options).some((o) => o.value === res.bioma || o.text === res.bioma)) {
      sel.value = res.bioma;
    }
    if (wiz.auto) {
      wiz.auto.biomaMeta = {
        sistemaCosteiro: Boolean(res.sistemaCosteiro),
        amazoniaLegal: typeof res.amazoniaLegal === "boolean" ? res.amazoniaLegal : null,
        recorteLabel: res.recorteLabel || "",
        reservaLegalRef: res.reservaLegalRef || "",
        precisao: res.precisao || ""
      };
    }
    const info = $("#bioma-auto-info");
    if (info) {
      info.textContent = `✨ Identificado automaticamente — ${res.detalhe}`;
      info.classList.remove("manual");
      info.hidden = false;
    }
    if (dirty) wiz.dirty = true;
    return res;
  }

  let analiseReqSeq = 0;
  let appReqSeq = 0;
  let analiseDebounce = null;
  let overlayLoadedOnMap = false;

  async function carregarOverlayProtegido() {
    if (!window.AreasProtegidas) return;
    await window.AreasProtegidas.load();
    if (mapaCtrl && !overlayLoadedOnMap) {
      const feats = window.AreasProtegidas.getFeatures();
      if (feats.length) {
        mapaCtrl.loadProtectedOverlay(feats);
        overlayLoadedOnMap = true;
      }
    }
  }

  function renderAnaliseAmbiental(aa) {
    const box = $("#geo-analise-box");
    const ucCard = $("#analise-uc-card");
    const tiCard = $("#analise-ti-card");
    const appCard = $("#analise-app-card");
    const dicaEl = $("#geo-analise-dica");
    const avisoEl = $("#geo-analise-aviso");
    if (!box || !ucCard || !tiCard || !appCard) return;

    if (!aa) {
      box.hidden = true;
      return;
    }
    box.hidden = false;

    const ucs = Array.isArray(aa.ucs) ? aa.ucs : [];
    const tis = Array.isArray(aa.tis) ? aa.tis : [];
    const prox = Array.isArray(aa.proximas) ? aa.proximas : [];

    // Card 1: Unidade de Conservação
    if (ucs.length) {
      const isPI = ucs.some((u) => /prote[cç][aã]o integral/i.test(u.grupo || ""));
      ucCard.className = `analise-card ${isPI ? "danger" : "warn"}`;
      ucCard.innerHTML = `<small class="analise-k">Unidade de Conservação</small>`
        + ucs.map((u) => `<strong>${isPI && /prote[cç][aã]o integral/i.test(u.grupo || "") ? "🚨 " : "⚠ "}${esc(u.nome)}</strong>`
          + `<span class="analise-sub">${esc(u.grupo || u.categoria)}${u.esfera ? " · " + esc(u.esfera) : ""}${u.orgao ? " · " + esc(u.orgao) : ""}</span>`).join("");
    } else if (prox.some((p) => p.tipo === "UC")) {
      const pUc = prox.find((p) => p.tipo === "UC");
      ucCard.className = "analise-card info";
      ucCard.innerHTML = `<small class="analise-k">Unidade de Conservação</small>`
        + `<strong>Próxima (${pUc.distanciaM} m)</strong>`
        + `<span class="analise-sub">${esc(pUc.nome)} (${esc(pUc.grupo || pUc.categoria)}) — conferir zona de amortecimento.</span>`;
    } else {
      ucCard.className = "analise-card ok";
      ucCard.innerHTML = `<small class="analise-k">Unidade de Conservação</small>`
        + `<strong>${aa.carregado ? "✓ Fora de UC cadastrada" : "Carregando base…"}</strong>`
        + `<span class="analise-sub">${aa.carregado ? "Base CNUC/MMA 2026 + SEMA-MA" : "Aguarde…"}</span>`;
    }

    // Card 2: Terra Indígena
    if (tis.length) {
      tiCard.className = "analise-card danger";
      tiCard.innerHTML = `<small class="analise-k">Terra Indígena (FUNAI)</small>`
        + tis.map((t) => `<strong>🚨 TI ${esc(t.nome)}</strong>`
          + `<span class="analise-sub">${esc(t.fase || "Terra Indígena")}${t.etnia ? " · Etnia: " + esc(t.etnia) : ""}</span>`).join("");
    } else if (prox.some((p) => p.tipo === "TI")) {
      const pTi = prox.find((p) => p.tipo === "TI");
      tiCard.className = "analise-card info";
      tiCard.innerHTML = `<small class="analise-k">Terra Indígena (FUNAI)</small>`
        + `<strong>Próxima (${pTi.distanciaM} m)</strong>`
        + `<span class="analise-sub">TI ${esc(pTi.nome)} (${esc(pTi.fase || "entorno")})</span>`;
    } else {
      tiCard.className = "analise-card ok";
      tiCard.innerHTML = `<small class="analise-k">Terra Indígena (FUNAI)</small>`
        + `<strong>${aa.carregado ? "✓ Fora de TI cadastrada" : "Carregando base…"}</strong>`
        + `<span class="analise-sub">${aa.carregado ? "Base FUNAI / INPE TerraBrasilis" : "Aguarde…"}</span>`;
    }

    // Card 3: Indicativo de APP
    const app = aa.app;
    if (!app || app.status === "carregando") {
      appCard.className = "analise-card info";
      appCard.innerHTML = `<small class="analise-k">Indicativo de APP</small>`
        + `<strong>Consultando hidrografia…</strong>`
        + `<span class="analise-sub">Lei nº 12.651/2012, art. 4º</span>`;
    } else if (app.status === "offline") {
      const isCosteiro = String(F("bioma")?.value || "").includes("Zona Costeira") || Boolean(wiz.auto?.biomaMeta?.sistemaCosteiro);
      appCard.className = `analise-card ${isCosteiro ? "warn" : "info"}`;
      appCard.innerHTML = `<small class="analise-k">Indicativo de APP (offline)</small>`
        + `<strong>${isCosteiro ? "⚠ Área costeira (verificar mangue/restinga)" : "Verificar em campo"}</strong>`
        + `<span class="analise-sub">${isCosteiro ? "Manguezal e restinga podem configurar APP integral (art. 4º, VI/VII)." : "Sem internet para consultar hidrografia OSM. Conferir rios, nascentes e declividade."}</span>`;
    } else if (app.status === "indisponivel") {
      appCard.className = "analise-card info";
      appCard.innerHTML = `<small class="analise-k">Indicativo de APP</small>`
        + `<strong>Consulta indisponível</strong>`
        + `<span class="analise-sub">Conferir em campo (cursos d'água, nascentes, manguezal ou restinga).</span>`;
    } else if (Array.isArray(app.itens) && app.itens.length) {
      const temAlto = app.itens.some((i) => i.nivel === "alto");
      appCard.className = `analise-card ${temAlto ? "warn" : "info"}`;
      appCard.innerHTML = `<small class="analise-k">Indicativo de APP (auxiliar)</small>`
        + app.itens.slice(0, 3).map((i) => `<strong>${i.nivel === "alto" ? "⚠ " : "ℹ "}${esc(i.tipo)}: ${esc(i.nome)} (~${i.distanciaM} m)</strong>`
          + `<span class="analise-sub">${esc(i.faixaLegal)}</span>`).join("");
    } else {
      appCard.className = "analise-card ok";
      appCard.innerHTML = `<small class="analise-k">Indicativo de APP (auxiliar)</small>`
        + `<strong>Sem feições próximas (200 m)</strong>`
        + `<span class="analise-sub">Mapas abertos podem omitir igarapés/nascentes — confirmar em campo.</span>`;
    }

    // Dica jurídica automática
    if (dicaEl) {
      const dicas = [];
      if (ucs.some((u) => /prote[cç][aã]o integral/i.test(u.grupo || ""))) {
        dicas.push("Área em Unidade de Conservação de Proteção Integral: verifique eventual agravante do Decreto nº 6.514/2008 e tipificação específica de UC (ex.: arts. 85–93) na Etapa 3.");
      } else if (ucs.length) {
        dicas.push("Área em UC de Uso Sustentável: confira se a conduta viola o Plano de Manejo ou autorização da unidade gestora.");
      }
      if (tis.length) {
        dicas.push("Sobreposição com Terra Indígena: registre a ocorrência detalhadamente e considere comunicação imediata à FUNAI / PF / MPF.");
      }
      if (app?.itens?.some((i) => i.nivel === "alto")) {
        dicas.push("Proximidade de possível APP: confirme largura da calha/nascente/manguezal em campo (Lei nº 12.651/2012, art. 4º) e avalie enquadramento específico (ex.: art. 43).");
      }
      if (dicas.length) {
        dicaEl.textContent = "💡 " + dicas.join(" ");
        dicaEl.hidden = false;
      } else {
        dicaEl.hidden = true;
      }
    }

    if (avisoEl && app?.avisoLegal) {
      avisoEl.textContent = app.avisoLegal;
    }
  }

  async function atualizarAnaliseAmbiental(lat, lng, vertices = null, { buscarApp = false } = {}) {
    const hasCoords = isValidLatLng(lat, lng);
    const verts = Array.isArray(vertices) ? vertices : (mapaCtrl ? mapaCtrl.getVertices() : []);
    if (!hasCoords && verts.length === 0) {
      clearTimeout(analiseDebounce);
      analiseReqSeq++;
      appReqSeq++;
      const box = $("#geo-analise-box");
      if (box) box.hidden = true;
      if (wiz.auto) wiz.auto.analiseAmbiental = null;
      return null;
    }

    if (buscarApp) clearTimeout(analiseDebounce);

    const reqId = ++analiseReqSeq;
    await carregarOverlayProtegido();
    if (reqId !== analiseReqSeq) return null;

    const baseRes = window.AreasProtegidas
      ? window.AreasProtegidas.analisarSincrono(lat, lng, verts)
      : { carregado: false, ucs: [], tis: [], proximas: [], fonte: "CNUC/MMA 2026 · SEMA-MA · FUNAI/INPE" };

    const prevApp = wiz.auto?.analiseAmbiental?.app;
    const appInicial = buscarApp
      ? (isOnline() && hasCoords ? { status: "carregando", itens: [] } : { status: "offline", itens: [] })
      : (prevApp || { status: isOnline() ? "indisponivel" : "offline", itens: [] });

    const aa = { ...baseRes, app: appInicial, atualizadoEm: new Date().toISOString() };
    if (wiz.auto) wiz.auto.analiseAmbiental = aa;
    renderAnaliseAmbiental(aa);

    if (buscarApp && isOnline() && hasCoords) {
      const myAppReq = ++appReqSeq;
      let appResult;
      try {
        const resp = await fetch(`/api/analise-app?lat=${encodeURIComponent(lat.toFixed(6))}&lng=${encodeURIComponent(lng.toFixed(6))}`);
        const data = await resp.json().catch(() => null);
        if (myAppReq !== appReqSeq) return aa;
        if (resp.ok && data && data.ok) {
          appResult = {
            status: data.status || "sem_indicios",
            itens: Array.isArray(data.itens) ? data.itens : [],
            avisoLegal: data.avisoLegal || ""
          };
        } else {
          appResult = { status: "indisponivel", itens: [] };
        }
      } catch {
        if (myAppReq !== appReqSeq) return aa;
        appResult = { status: "indisponivel", itens: [] };
      }
      if (wiz.auto) {
        const cur = wiz.auto.analiseAmbiental || aa;
        wiz.auto.analiseAmbiental = { ...cur, app: appResult, atualizadoEm: new Date().toISOString() };
        renderAnaliseAmbiental(wiz.auto.analiseAmbiental);
        return wiz.auto.analiseAmbiental;
      }
      aa.app = appResult;
      renderAnaliseAmbiental(aa);
    }
    return aa;
  }

  function agendarAnaliseAmbiental(lat, lng) {
    // Roda UC/TI offline na hora; consulta APP online com debounce de 700 ms
    atualizarAnaliseAmbiental(lat, lng, null, { buscarApp: false });
    clearTimeout(analiseDebounce);
    analiseDebounce = setTimeout(() => {
      if (isValidLatLng(lat, lng) && isOnline()) {
        atualizarAnaliseAmbiental(lat, lng, null, { buscarApp: true });
      }
    }, 700);
  }

  const fmtM2 = (v) => `${Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 1 })} m²`;
  const fmtHa = (v) => `${Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 4, maximumFractionDigits: 4 })} ha`;
  const fmtPerim = (v) => `${Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 1 })} m`;

  function setAreaDrawUI(active) {
    const btn = $("#btn-medir-area");
    const hint = $("#area-draw-hint");
    if (btn) {
      btn.setAttribute("aria-pressed", String(Boolean(active)));
      btn.textContent = active ? "✓ Desenhando (toque no mapa)" : "✏️ Desenhar área no mapa";
    }
    if (hint) hint.hidden = !active;
    if (mapaCtrl) mapaCtrl.setDrawing(Boolean(active));
  }

  function renderAreaResult(data) {
    const bar = $("#area-result-bar");
    const statusMsg = $("#area-status-msg");
    const kpis = $("#area-kpis");
    const actions = $("#area-actions");
    const undoBtn = $("#btn-area-undo");
    const clearBtn = $("#btn-area-clear");
    const verts = Array.isArray(data?.vertices) ? data.vertices : [];
    const n = verts.length;

    if (undoBtn) undoBtn.disabled = n === 0;
    if (clearBtn) clearBtn.disabled = n === 0;

    if (!bar) return;
    if (n === 0) {
      bar.hidden = true;
      if (statusMsg) statusMsg.hidden = true;
      if (kpis) kpis.hidden = true;
      if (actions) actions.hidden = true;
      return;
    }

    bar.hidden = false;
    if (n < 3) {
      if (statusMsg) {
        const falta = 3 - n;
        const distInfo = n === 2 ? ` · distância atual: ${fmtPerim(data.perimetroM)}` : "";
        statusMsg.textContent = `📍 ${n} vértice(s) marcado(s)${distInfo} — marque mais ${falta} ponto(s) para fechar o polígono e calcular a área.`;
        statusMsg.hidden = false;
      }
      if (kpis) kpis.hidden = true;
      if (actions) actions.hidden = true;
    } else {
      if (statusMsg) statusMsg.hidden = true;
      if (kpis) kpis.hidden = false;
      if (actions) actions.hidden = false;
      const m2El = $("#area-val-m2"), haEl = $("#area-val-ha"), pEl = $("#area-val-perim"), vEl = $("#area-val-verts");
      if (m2El) m2El.textContent = fmtM2(data.areaM2);
      if (haEl) haEl.textContent = fmtHa(data.areaHa);
      if (pEl) pEl.textContent = fmtPerim(data.perimetroM);
      if (vEl) vEl.textContent = String(n);
    }
  }

  const mapaCtrl = window.MapaArea?.init({
    containerId: "gps-map-canvas",
    isOnline: () => isOnline(),
    onVerticesChange: (data) => {
      if (!wiz.auto) return;
      if (data.hasPolygon) {
        wiz.auto.areaMedida = {
          vertices: data.vertices,
          areaM2: Number(data.areaM2.toFixed(2)),
          areaHa: Number(data.areaHa.toFixed(4)),
          perimetroM: Number(data.perimetroM.toFixed(2))
        };
      } else {
        wiz.auto.areaMedida = null;
      }
      wiz.dirty = true;
      renderAreaResult(data);

      // Se as coordenadas principais ainda estiverem vazias, preenche a partir do 1º vértice
      if (data.vertices.length === 1 && !String(F("latitude").value || "").trim() && !String(F("longitude").value || "").trim()) {
        const [lat, lng] = data.vertices[0];
        F("latitude").value = lat.toFixed(6);
        F("longitude").value = lng.toFixed(6);
        syncDmsFromDecimal();
        $("#gps-info").textContent = `${toDMS(lat, true)} · ${toDMS(lng, false)}`;
        biomaManual = false;
        aplicarBiomaAutomatico(lat, lng, F("municipio").value, { force: true, dirty: true });
        atualizarLinkMapa();
        const caption = $("#gps-map-caption");
        if (caption) caption.textContent = `${toDMS(lat, true)} · ${toDMS(lng, false)} (${lat.toFixed(6)}, ${lng.toFixed(6)})`;
      }
      const curLat = parseCoord(F("latitude").value), curLng = parseCoord(F("longitude").value);
      atualizarAnaliseAmbiental(curLat, curLng, data.vertices, { buscarApp: false });
    }
  }) || null;

  function setMapLayerUI(layer) {
    mapLayer = layer === "osm" ? "osm" : "sat";
    const sat = $("#btn-map-sat"), road = $("#btn-map-road");
    if (sat) sat.setAttribute("aria-pressed", String(mapLayer === "sat"));
    if (road) road.setAttribute("aria-pressed", String(mapLayer === "osm"));
  }

  function atualizarPreviewMapa(lat, lng, { show = false, reload = false, zoom } = {}) {
    const link = $("#gps-map-link");
    const preview = $("#gps-map-preview");
    const caption = $("#gps-map-caption");
    const offBanner = $("#gps-map-offline-banner");
    const hasLatLng = isValidLatLng(lat, lng);

    if (hasLatLng) {
      if (link) {
        link.href = `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
        link.hidden = false;
      }
      if (caption) {
        caption.textContent = `${toDMS(lat, true)} · ${toDMS(lng, false)} (${lat.toFixed(6)}, ${lng.toFixed(6)})`;
      }
    } else if (link) {
      link.hidden = true;
    }

    if (show || reload) {
      const targetLat = hasLatLng ? lat : -2.529722;
      const targetLng = hasLatLng ? lng : -44.302778;
      const targetZoom = zoom ?? (hasLatLng ? 16 : 12);
      if (offBanner) offBanner.hidden = isOnline();
      if (preview) preview.hidden = false;
      if (mapaCtrl) {
        mapaCtrl.ensureMap(targetLat, targetLng, targetZoom);
        mapaCtrl.setLayer(mapLayer);
        carregarOverlayProtegido();
        if (hasLatLng) {
          mapaCtrl.setCenter(targetLat, targetLng, targetZoom);
        } else {
          if (caption) caption.textContent = "Toque no mapa ou use 📍 + Vértice GPS para medir uma área";
          mapaCtrl.invalidate();
        }
      }
    }
  }

  function mostrarAlertaGps(msg, isErr = false) {
    const el = $("#gps-alert");
    if (!el) return;
    if (!msg) {
      el.hidden = true;
      el.textContent = "";
      el.classList.remove("err");
      return;
    }
    el.textContent = msg;
    el.classList.toggle("err", isErr);
    el.hidden = false;
  }

  function atualizarLinkMapa() {
    const link = $("#gps-map-link");
    const lat = parseCoord(F("latitude").value);
    const lng = parseCoord(F("longitude").value);
    if (isValidLatLng(lat, lng)) {
      if (link) {
        link.href = `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
        link.hidden = false;
      }
      const caption = $("#gps-map-caption");
      if (caption && !$("#gps-map-preview")?.hidden) {
        caption.textContent = `${toDMS(lat, true)} · ${toDMS(lng, false)} (${lat.toFixed(6)}, ${lng.toFixed(6)})`;
      }
    } else {
      if (link) link.hidden = true;
      const preview = $("#gps-map-preview");
      if (preview) preview.hidden = true;
    }
  }

  function capturarPosicaoPrecisa() {
    return new Promise((resolve, reject) => {
      if (!window.isSecureContext && location.hostname !== "localhost") {
        reject(Object.assign(new Error("A captura de GPS exige conexão segura (HTTPS)."), { code: 0 }));
        return;
      }
      if (!("geolocation" in navigator)) {
        reject(Object.assign(new Error("GPS indisponível neste dispositivo. Preencha manualmente."), { code: 0 }));
        return;
      }

      let best = null;
      let done = false;
      let watchId = null;
      let refineTimer = null;

      const finish = (pos) => {
        if (done) return;
        done = true;
        clearTimeout(refineTimer);
        if (watchId !== null) navigator.geolocation.clearWatch(watchId);
        resolve(pos);
      };

      const fail = (err) => {
        if (done) return;
        if (best) { finish(best); return; }
        done = true;
        clearTimeout(refineTimer);
        if (watchId !== null) navigator.geolocation.clearWatch(watchId);
        if (err && (err.code === 2 || err.code === 3)) {
          // Tentativa única de fallback com menor exigência de satélite
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: false,
            timeout: 10000,
            maximumAge: 60000
          });
          return;
        }
        reject(err);
      };

      watchId = navigator.geolocation.watchPosition((pos) => {
        if (!best || pos.coords.accuracy < best.coords.accuracy) {
          best = pos;
        }
        const info = $("#gps-info");
        if (info) {
          info.textContent = `Refinando sinal… ±${Math.round(best.coords.accuracy)} m`;
        }
        if (best.coords.accuracy <= 25) {
          finish(best);
        } else if (!refineTimer) {
          refineTimer = setTimeout(() => finish(best), 5500);
        }
      }, fail, {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0
      });
    });
  }

  async function identificarLocalPorCoordenadas(lat, lng) {
    mostrarAlertaGps("");
    if (!isOnline()) {
      mostrarAlertaGps("Coordenadas convertidas em modo offline (bioma identificado localmente). Selecione o município manualmente — a busca no mapa e o endereço automático requerem internet.");
      return;
    }

    const info = $("#gps-info");
    const baseInfo = info?.textContent || "";
    if (info) info.textContent = `${baseInfo ? baseInfo + " · " : ""}Identificando endereço…`;

    try {
      const resp = await fetch(`/api/reverse-geocode?lat=${encodeURIComponent(lat.toFixed(6))}&lng=${encodeURIComponent(lng.toFixed(6))}`);
      const data = await resp.json().catch(() => ({}));
      if (info) info.textContent = baseInfo;
      if (!resp.ok) {
        mostrarAlertaGps(data?.error || "Não foi possível identificar o endereço automaticamente.", true);
        return;
      }

      if (data.uf) {
        F("uf").value = String(data.uf).toUpperCase().slice(0, 2);
      }

      const munRaw = String(data.municipio || "").trim();
      const munKey = norm(munRaw);
      const isMA = MUN_MAP.has(munKey) && (!data.uf || String(data.uf).toUpperCase() === "MA");
      if (isMA) {
        F("municipio").value = MUN_MAP.get(munKey);
        F("municipio").classList.remove("invalid");
        atualizarRegiao();
      } else if (munRaw) {
        F("municipio").value = munRaw;
        atualizarRegiao();
        mostrarAlertaGps(`Ponto localizado em ${munRaw}${data.uf ? "/" + data.uf : ""} (fora da lista do Maranhão). Confira as coordenadas ou selecione o município manualmente.`);
      }

      const refVal = String(data.referencia || data.formattedAddress || "").trim();
      if (refVal) {
        F("referencia").value = refVal;
      }

      wiz.dirty = true;
      if (isMA) {
        toast(`Localização identificada: ${F("municipio").value}/${F("uf").value}.`);
      }
    } catch {
      if (info) info.textContent = baseInfo;
      mostrarAlertaGps("Sem resposta do serviço de endereço. As coordenadas e o bioma foram mantidos — selecione o município manualmente.", true);
    }
  }

  $$("[data-dms]", form).forEach((el) => {
    const handler = () => {
      wiz.dirty = true;
      limparErrosEtapa();
      syncDecimalFromDms(el.dataset.dms);
    };
    el.addEventListener("input", handler);
    el.addEventListener("change", handler);
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        $("#btn-geo-lookup")?.click();
      }
    });
  });

  $("#btn-map-sat")?.addEventListener("click", () => {
    setMapLayerUI("sat");
    const lat = parseCoord(F("latitude").value), lng = parseCoord(F("longitude").value);
    atualizarPreviewMapa(lat, lng, { reload: true });
  });
  $("#btn-map-road")?.addEventListener("click", () => {
    setMapLayerUI("osm");
    const lat = parseCoord(F("latitude").value), lng = parseCoord(F("longitude").value);
    atualizarPreviewMapa(lat, lng, { reload: true });
  });
  $("#btn-map-uc")?.addEventListener("click", () => {
    const next = !(mapaCtrl ? mapaCtrl.isProtectedVisible() : true);
    if (mapaCtrl) mapaCtrl.setProtectedVisible(next);
    const btn = $("#btn-map-uc");
    if (btn) btn.setAttribute("aria-pressed", String(next));
    const leg = $("#gps-map-legend");
    if (leg) leg.hidden = !next;
    if (next) carregarOverlayProtegido();
  });
  $("#btn-copiar-gms")?.addEventListener("click", async () => {
    const lat = parseCoord(F("latitude").value), lng = parseCoord(F("longitude").value);
    if (!isValidLatLng(lat, lng)) {
      toast("Informe coordenadas válidas antes de copiar.", true);
      return;
    }
    const txt = `${toDMS(lat, true)}, ${toDMS(lng, false)} (${lat.toFixed(6)}, ${lng.toFixed(6)})`;
    try {
      await navigator.clipboard.writeText(txt);
      toast(`Coordenadas copiadas: ${toDMS(lat, true)}, ${toDMS(lng, false)}`);
    } catch {
      toast(txt);
    }
  });
  $("#btn-cf-app")?.addEventListener("click", () => {
    $("#modal-cf-app")?.showModal();
  });
  $("#btn-map-close")?.addEventListener("click", () => {
    setAreaDrawUI(false);
    const preview = $("#gps-map-preview");
    if (preview) preview.hidden = true;
  });

  $("#btn-abrir-mapa")?.addEventListener("click", () => {
    const lat = parseCoord(F("latitude").value), lng = parseCoord(F("longitude").value);
    const hasCoords = isValidLatLng(lat, lng);
    atualizarPreviewMapa(lat, lng, { show: true, zoom: hasCoords ? 17 : 12 });
    setAreaDrawUI(true);
    if (mapaCtrl && mapaCtrl.getVertices().length >= 3) {
      mapaCtrl.fitPolygon();
    }
    $("#gps-map-preview")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  });

  $("#btn-medir-area")?.addEventListener("click", () => {
    const next = !(mapaCtrl?.isDrawing());
    setAreaDrawUI(next);
    if (next) toast("Toque no mapa para marcar os cantos da área.");
  });

  $("#btn-area-add-gps")?.addEventListener("click", async () => {
    const btn = $("#btn-area-add-gps");
    if (btn) btn.disabled = true;
    try {
      const pos = await capturarPosicaoPrecisa();
      const { latitude, longitude, accuracy } = pos.coords;
      const preview = $("#gps-map-preview");
      if (preview && preview.hidden) {
        atualizarPreviewMapa(latitude, longitude, { show: true, zoom: 17 });
      }
      const res = mapaCtrl?.addVertex(latitude, longitude, { pan: true, ensure: true });
      if (res) {
        toast(`Vértice ${res.vertices.length} adicionado pelo GPS (±${Math.round(accuracy)} m).`);
      }
    } catch (err) {
      const msg = err?.code === 1
        ? "Permissão de localização negada. Libere o GPS no navegador ou marque no mapa."
        : (err?.message || "Não foi possível obter o GPS para adicionar o vértice.");
      mostrarAlertaGps(msg, true);
      toast(msg, true);
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  $("#btn-area-undo")?.addEventListener("click", () => {
    mapaCtrl?.undoVertex();
  });

  $("#btn-area-clear")?.addEventListener("click", () => {
    mapaCtrl?.clearVertices();
    if (wiz.auto) wiz.auto.areaMedida = null;
    wiz.areaParaMulta = null;
    toast("Medição de área limpa.");
  });

  $("#btn-area-aplicar-multa")?.addEventListener("click", () => {
    const am = wiz.auto?.areaMedida;
    if (!am || !(am.areaHa > 0)) return;
    const ha = Number(am.areaHa.toFixed(4));
    wiz.areaParaMulta = ha;
    const artSel = wiz.auto?.artigoId ? artigoById(wiz.auto.artigoId) : null;
    if (!artSel || String(artSel.calc?.unidade || "").toLowerCase().includes("hectare")) {
      if (F("quantidade")) F("quantidade").value = ha;
    }
    let updated = 0;
    const enqs = Array.isArray(wiz.auto?.enquadramentos) ? wiz.auto.enquadramentos : [];
    enqs.forEach((e) => {
      const art = e.artigoId ? artigoById(e.artigoId) : null;
      if (art && String(art.calc?.unidade || "").toLowerCase().includes("hectare")) {
        e.quantidade = ha;
        const calcRes = window.calcularMulta(art.calc, { quantidade: ha, valorBase: e.valorBase, acrescimo: e.acrescimo });
        e.total = Math.round(calcRes.total * 100) / 100;
        e.memoria = calcRes.memoria;
        updated++;
      }
    });
    if (updated > 0) {
      renderEnquadramentos();
      recalcular();
      toast(`Área de ${fmtHa(ha)} aplicada ao cálculo da multa (Etapa 3).`);
    } else {
      recalcular();
      toast(`Área de ${fmtHa(ha)} salva — será preenchida ao escolher artigo por hectare na Etapa 3.`);
    }
    wiz.dirty = true;
  });

  $("#btn-area-aplicar-embargo")?.addEventListener("click", () => {
    const am = wiz.auto?.areaMedida;
    if (!am || !(am.areaHa > 0)) return;
    const ha = am.areaHa.toFixed(4);
    F("embargoAtivo").checked = true;
    toggleTermos();
    F("embargoArea").value = ha;
    if (!F("embargoDescricao").value.trim()) {
      F("embargoDescricao").value =
        `Área poligonal georreferenciada com ${fmtHa(am.areaHa)} (${fmtM2(am.areaM2)}, perímetro de ${fmtPerim(am.perimetroM)}, ${am.vertices.length} vértices).`;
    }
    wiz.dirty = true;
    toast(`Área de ${fmtHa(am.areaHa)} aplicada ao Termo de Embargo (Etapa 4).`);
  });

  $("#btn-gps").addEventListener("click", async () => {
    const info = $("#gps-info");
    const btn = $("#btn-gps");
    mostrarAlertaGps("");
    btn.disabled = true;
    info.textContent = "Obtendo posição GPS…";
    try {
      const pos = await capturarPosicaoPrecisa();
      const { latitude, longitude, accuracy } = pos.coords;
      F("latitude").value = latitude.toFixed(6);
      F("longitude").value = longitude.toFixed(6);
      F("latitude").classList.remove("invalid");
      F("longitude").classList.remove("invalid");
      syncDmsFromDecimal();
      wiz.auto.f.gpsPrecisao = Math.round(accuracy);
      info.textContent = `Precisão ±${Math.round(accuracy)} m · ${toDMS(latitude, true)} · ${toDMS(longitude, false)}`;
      biomaManual = false;
      aplicarBiomaAutomatico(latitude, longitude, "", { force: true, dirty: true });
      atualizarPreviewMapa(latitude, longitude, { show: true });
      wiz.dirty = true;
      atualizarAnaliseAmbiental(latitude, longitude, null, { buscarApp: true });
      await identificarLocalPorCoordenadas(latitude, longitude);
    } catch (err) {
      info.textContent = "";
      const msg = err?.code === 1
        ? "Permissão de localização negada. Libere o GPS no navegador ou preencha manualmente."
        : (err?.message || "Não foi possível obter o GPS. Preencha manualmente.");
      mostrarAlertaGps(msg, true);
      toast(msg, true);
    } finally {
      btn.disabled = false;
    }
  });

  $("#btn-geo-lookup")?.addEventListener("click", async () => {
    const latDms = readDmsAxis("lat");
    const lngDms = readDmsAxis("lng");
    clearDmsInvalid("lat");
    clearDmsInvalid("lng");
    if ((!latDms.empty && !latDms.valid) || (!lngDms.empty && !lngDms.valid)) {
      latDms.badFields.forEach((el) => el?.classList.add("invalid"));
      lngDms.badFields.forEach((el) => el?.classList.add("invalid"));
      mostrarAlertaGps("Informe Graus, Minutos (0–59) e Segundos (0–59,99) válidos antes de buscar no mapa.", true);
      return;
    }
    if (latDms.valid) F("latitude").value = latDms.value.toFixed(6);
    if (lngDms.valid) F("longitude").value = lngDms.value.toFixed(6);

    const lat = parseCoord(F("latitude").value);
    const lng = parseCoord(F("longitude").value);
    if (!isValidLatLng(lat, lng)) {
      mostrarAlertaGps("Informe latitude (0° a 90° S/N) e longitude (0° a 180° W/E) válidas antes de buscar no mapa.", true);
      return;
    }
    F("latitude").value = lat.toFixed(6);
    F("longitude").value = lng.toFixed(6);
    F("latitude").classList.remove("invalid");
    F("longitude").classList.remove("invalid");
    syncDmsFromDecimal();
    $("#gps-info").textContent = `${toDMS(lat, true)} · ${toDMS(lng, false)} (${lat.toFixed(6)}, ${lng.toFixed(6)})`;
    biomaManual = false;
    aplicarBiomaAutomatico(lat, lng, F("municipio").value, { force: true, dirty: true });
    atualizarPreviewMapa(lat, lng, { show: true });
    atualizarAnaliseAmbiental(lat, lng, null, { buscarApp: true });
    const btn = $("#btn-geo-lookup");
    btn.disabled = true;
    try {
      await identificarLocalPorCoordenadas(lat, lng);
    } finally {
      btn.disabled = false;
    }
  });

  // ---------- Etapa 2: pessoa ----------
  function atualizarPessoa() {
    const pj = F("tipoPessoa").value === "PJ";
    $$("[data-pf]", form).forEach((e) => (e.hidden = pj));
    $$("[data-pj]", form).forEach((e) => (e.hidden = !pj));
    F("documento").placeholder = pj ? "00.000.000/0000-00" : "000.000.000-00";
  }
  function validarDocumento(mascarar = true) {
    const pj = F("tipoPessoa").value === "PJ";
    const el = F("documento"), msg = $("#doc-msg");
    if (mascarar) el.value = pj ? maskCNPJ(el.value) : maskCPF(el.value);
    const d = digits(el.value);
    if (!d) { msg.textContent = ""; msg.className = "field-msg"; return false; }
    const ok = pj ? validaCNPJ(d) : validaCPF(d);
    msg.textContent = ok ? (pj ? "CNPJ válido" : "CPF válido") : (pj ? "CNPJ inválido" : "CPF inválido");
    msg.className = "field-msg " + (ok ? "ok" : "err");
    return ok;
  }

  // ---------- Etapa 3: guia rápido e múltiplos enquadramentos ----------
  const SITUACOES_COMUNS = [
    {
      id: "sit-madeira", icon: "🪵", titulo: "Madeira / carvão sem DOF",
      sub: "Art. 47 — Dec. 6.514/08", ids: ["D6514-A47"],
      dicaTermo: "Dica: na Etapa 4, marque Termo de Apreensão para registrar a madeira/carga recolhida."
    },
    {
      id: "sit-motosserra", icon: "🪚", titulo: "Motosserra sem licença",
      sub: "Art. 57 — Dec. 6.514/08", ids: ["D6514-A57"],
      dicaTermo: "Dica: na Etapa 4, marque Termo de Apreensão e informe marca, modelo e nº de série da motosserra."
    },
    {
      id: "sit-desmat-combo", icon: "🌳", titulo: "Desmatamento + Motosserra",
      sub: "2 artigos: Arts. 50 e 57", ids: ["D6514-A50", "D6514-A57"],
      dicaTermo: "Dica: na Etapa 4, marque Termo de Embargo para a área desmatada e Termo de Apreensão para a motosserra."
    },
    {
      id: "sit-fogo", icon: "🔥", titulo: "Queimada / fogo sem autorização",
      sub: "Art. 58 — Dec. 12.189/24", ids: ["D6514-A58"],
      dicaTermo: "Dica: registre a área atingida em hectares e anexe fotos na Etapa 4."
    },
    {
      id: "sit-fauna", icon: "🦜", titulo: "Caça / pássaro / fauna silvestre",
      sub: "Art. 24, I — Dec. 6.514/08", ids: ["D6514-A24-I"],
      dicaTermo: "Dica: na Etapa 4, marque Termo de Apreensão para animais, gaiolas ou apetrechos (encaminhar ao CETAS)."
    },
    {
      id: "sit-maustratos", icon: "🐾", titulo: "Maus-tratos a animais",
      sub: "Art. 29 — Dec. 12.877/26", ids: ["D6514-A29"],
      dicaTermo: "Dica: anexe fotos do animal e do local na Etapa 4; marque Apreensão se houver recolhimento."
    },
    {
      id: "sit-pesca", icon: "🎣", titulo: "Pesca ilegal / defeso / petrecho",
      sub: "Art. 35 — Dec. 6.514/08", ids: ["D6514-A35"],
      dicaTermo: "Dica: informe kg de pescado no cálculo e marque Termo de Apreensão para redes ou embarcação na Etapa 4."
    },
    {
      id: "sit-som", icon: "🔊", titulo: "Poluição sonora",
      sub: "Grande Ilha (Lei 7.031) / Interior (Art. 61)", ids: ["LM7031-MEDIA"], fallbackInteriorId: "D6514-A61",
      dicaTermo: "Dica: registre o horário, a fonte sonora e, se houver, a medição em decibéis e equipamentos apreendidos."
    }
  ];

  function renderSituacoes() {
    const el = $("#lista-situacoes");
    if (!el) return;
    el.innerHTML = SITUACOES_COMUNS.map((s) => `
      <button type="button" class="sit-card" data-sit="${esc(s.id)}">
        <span class="sit-icon" aria-hidden="true">${s.icon}</span>
        <span class="sit-title">${esc(s.titulo)}</span>
        <span class="sit-sub">${esc(s.sub)}</span>
      </button>`).join("");
  }

  function obterContextoUcAtual() {
    const ucs = Array.isArray(wiz.auto?.analiseAmbiental?.ucs) ? wiz.auto.analiseAmbiental.ucs : [];
    return {
      emUc: ucs.length > 0,
      ucNomes: ucs.map((u) => u.nome).filter(Boolean)
    };
  }

  function abrirModalLeiVinculada(refIds, tituloExtra = "") {
    const modal = $("#modal-lei-vinculo");
    const body = $("#modal-lei-body");
    const title = $("#modal-lei-title");
    const sub = $("#modal-lei-sub");
    if (!modal || !body || typeof window.getRefLeiById !== "function") return;
    const refs = (Array.isArray(refIds) ? refIds : [refIds])
      .filter(Boolean)
      .map((id) => window.getRefLeiById(id))
      .filter(Boolean);
    if (!refs.length) {
      toast("Nenhum texto legal vinculado encontrado.", true);
      return;
    }
    if (title) title.textContent = tituloExtra || (refs.length === 1 ? `${refs[0].artigo} — ${refs[0].titulo}` : `Leis Vinculadas (${refs.length})`);
    if (sub) sub.textContent = refs.length === 1 ? refs[0].norma : "Fundamento legal completo para consulta em campo";
    body.innerHTML = refs.map((r) => {
      const cls = r.id.startsWith("LCA-") ? `leg-card lca${r.destaque15587 ? " is-15587" : ""}`
        : r.id.startsWith("SNUC-") ? "leg-card snuc"
          : "leg-card cf";
      const tagCls = r.id.startsWith("LCA-") ? "tag lca-tag"
        : r.id.startsWith("SNUC-") ? "tag snuc-tag"
          : "tag cf-tag";
      const tagLbl = r.id.startsWith("LCA-") ? (window.LCA_CAT || "Lei 9.605/98")
        : r.id.startsWith("SNUC-") ? (window.SNUC_CAT || "SNUC")
          : (window.CF_CAT || "Código Florestal");
      return `<article class="${cls}">
        <div><span class="${tagCls}">${esc(tagLbl)}</span>${r.destaque15587 ? `<span class="tag lca-new-tag">Lei 15.587/2026</span>` : ""} <small class="muted">${esc(r.norma)}</small></div>
        <h3>${esc(r.artigo)} — ${esc(r.titulo)}</h3>
        <p>${esc(r.resumo)}</p>
        ${Array.isArray(r.detalhes) && r.detalhes.length ? `<ul class="cf-bullets">${r.detalhes.map((d) => `<li>${esc(d)}</li>`).join("")}</ul>` : ""}
        ${r.nota ? `<p class="nota">${esc(r.nota)}</p>` : ""}
      </article>`;
    }).join("");
    modal.showModal();
  }

  function criarEnquadramentoDeArtigo(art, { quantidade = 1, valorBase, acrescimo } = {}) {
    let q = quantidade === "" || quantidade == null ? 1 : quantidade;
    if (Number(q) === 1 && wiz?.areaParaMulta > 0 && String(art?.calc?.unidade || "").toLowerCase().includes("hectare")) {
      q = wiz.areaParaMulta;
    }
    const vb = valorBase !== undefined ? valorBase : (art.calc.min ?? "");
    const ac = acrescimo !== undefined ? acrescimo : (art.calc.acrescimo ?? "");
    const { total, memoria } = window.calcularMulta(art.calc, { quantidade: q, valorBase: vb, acrescimo: ac });
    const vinc = typeof window.obterVinculoLegal === "function"
      ? window.obterVinculoLegal(art, obterContextoUcAtual())
      : null;
    return {
      uid: uid(),
      modo: art.esfera === "municipal" ? "municipal_ilha" : "federal",
      artigoId: art.id,
      categoria: art.categoria,
      artigo: art.artigo,
      titulo: art.titulo,
      norma: art.norma,
      base: vinc?.leisTexto || art.base,
      vinculoLei: vinc?.leisTexto || art.base || "",
      vinculoCombinado: vinc?.combinado || "",
      alertaPenal: vinc?.alertaPenal || "",
      destaque15587: Boolean(vinc?.destaque15587),
      alertaUc: vinc?.alertaUc || "",
      vinculoRefIds: (vinc?.refs || []).map((r) => r.id),
      resumo: art.resumo,
      quantidade: q,
      valorBase: vb,
      acrescimo: ac,
      total: Math.round(total * 100) / 100,
      memoria
    };
  }

  function adicionarArtigoPorId(artId) {
    if (!wiz.auto) return null;
    if (!Array.isArray(wiz.auto.enquadramentos)) wiz.auto.enquadramentos = [];
    const art = artigoById(artId);
    if (!art) return null;
    const existente = wiz.auto.enquadramentos.find((e) => e.artigoId === art.id);
    if (existente) return existente;
    const item = criarEnquadramentoDeArtigo(art);
    wiz.auto.enquadramentos.push(item);
    return item;
  }

  $("#lista-situacoes")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-sit]");
    if (!btn || !wiz.auto) return;
    const sit = SITUACOES_COMUNS.find((s) => s.id === btn.dataset.sit);
    if (!sit) return;
    if (!Array.isArray(wiz.auto.enquadramentos)) wiz.auto.enquadramentos = [];

    const reg = detectaRegiao(F("municipio").value).codigo;
    let targetIds = sit.ids;
    let usouFallbackInterior = false;
    if (sit.fallbackInteriorId && reg !== "ilha") {
      targetIds = [sit.fallbackInteriorId];
      usouFallbackInterior = true;
    }

    const adicionados = [];
    let primeiro = null;
    for (const artId of targetIds) {
      const jaTinha = wiz.auto.enquadramentos.some((x) => x.artigoId === artId);
      const item = adicionarArtigoPorId(artId);
      if (item) {
        if (!primeiro) primeiro = item;
        if (!jaTinha) adicionados.push(item);
      }
    }

    wiz.situacaoDica = sit.dicaTermo || "";
    wiz.dirty = true;
    limparErrosEtapa();
    renderEnquadramentos();
    if (primeiro) {
      abrirEdicaoEnquadramento(primeiro.uid, { scroll: true });
    }
    recalcular();

    if (adicionados.length > 1) {
      toast(`${adicionados.length} artigos adicionados (${adicionados.map((x) => x.artigo).join(" + ")}). Ajuste quantidades se necessário.`);
    } else if (adicionados.length === 1) {
      toast(usouFallbackInterior
        ? `${adicionados[0].artigo} adicionado (fora da Grande Ilha). Ajuste o valor ou inclua lei municipal manual.`
        : `${adicionados[0].artigo} adicionado! Ajuste quantidade/valor abaixo se precisar.`);
    } else {
      toast("Este(s) artigo(s) já estava(m) na lista — aberto para ajuste.");
    }
  });

  function atualizarBotoesEditor() {
    const editando = Boolean(wiz.editEnqUid);
    const btnAuto = $("#btn-add-enq");
    const btnCancel = $("#btn-cancel-enq");
    const btnMan = $("#btn-add-enq-manual");
    const btnCancelMan = $("#btn-cancel-enq-manual");
    const modeLabel = $("#calc-mode-label");
    if (btnAuto) btnAuto.textContent = editando ? "✓ Salvar alteração" : "+ Adicionar artigo ao Auto";
    if (btnCancel) btnCancel.hidden = !editando;
    if (btnMan) btnMan.textContent = editando ? "✓ Salvar alteração municipal" : "+ Adicionar infração municipal ao Auto";
    if (btnCancelMan) btnCancelMan.hidden = !editando;
    if (modeLabel) modeLabel.textContent = editando ? "Editando artigo incluído no Auto" : "Dispositivo selecionado (clique em Adicionar)";
  }

  function limparEditorEnquadramento() {
    wiz.editEnqUid = null;
    if (wiz.auto) wiz.auto.artigoId = null;
    if (F("valorBase")) { F("valorBase").value = ""; F("valorBase").classList.remove("invalid"); }
    if (F("acrescimo")) F("acrescimo").value = "";
    if (F("quantidade")) F("quantidade").value = 1;
    if (F("leiMunicipal")) { F("leiMunicipal").value = ""; F("leiMunicipal").classList.remove("invalid"); }
    if (F("artigoManual")) { F("artigoManual").value = ""; F("artigoManual").classList.remove("invalid"); }
    if (F("tipoManual")) F("tipoManual").value = "";
    if (F("valorManual")) F("valorManual").value = "";
    atualizarBotoesEditor();
    renderArtigos();
    configurarCalc();
    renderEnquadramentos();
    recalcular();
  }

  function abrirEdicaoEnquadramento(enqUid, { scroll = false } = {}) {
    const list = wiz.auto?.enquadramentos || [];
    const item = list.find((x) => x.uid === enqUid);
    if (!item) return;
    wiz.editEnqUid = item.uid;
    if (item.modo === "municipal_manual") {
      F("modo").value = "municipal_manual";
      F("leiMunicipal").value = item.norma || "";
      F("artigoManual").value = item.artigo || "";
      F("tipoManual").value = item.titulo || item.resumo || "";
      F("valorManual").value = item.total || "";
      atualizarModo(false);
    } else {
      F("modo").value = item.modo === "municipal_ilha" ? "municipal_ilha" : "federal";
      wiz.auto.artigoId = item.artigoId;
      atualizarModo(false);
      F("quantidade").value = item.quantidade ?? 1;
      F("valorBase").value = item.valorBase ?? "";
      F("acrescimo").value = item.acrescimo ?? "";
    }
    atualizarBotoesEditor();
    configurarCalc();
    renderEnquadramentos();
    recalcular();
    if (scroll) {
      const target = item.modo === "municipal_manual" ? $("#painel-manual") : $("#calc-box");
      target?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  function construirEnquadramentoAtual({ silencioso = false } = {}) {
    const modo = F("modo").value;
    if (modo === "municipal_manual") {
      const lei = F("leiMunicipal").value.trim();
      const artMan = F("artigoManual").value.trim();
      const tipo = F("tipoManual").value.trim();
      const val = Number(F("valorManual").value) || 0;
      if (!lei || !artMan) {
        if (!silencioso) {
          if (!lei) F("leiMunicipal").classList.add("invalid");
          if (!artMan) F("artigoManual").classList.add("invalid");
        }
        return { ok: false, erro: "Informe a lei/código municipal e o artigo/parágrafo/inciso." };
      }
      if (F("tipoDocumento").value === "Auto de Infração Ambiental" && !(val > 0)) {
        return { ok: false, erro: "Informe um valor arbitrado maior que zero." };
      }
      return {
        ok: true,
        item: {
          uid: wiz.editEnqUid || uid(),
          modo: "municipal_manual",
          artigoId: null,
          categoria: "Municipal",
          artigo: artMan,
          titulo: tipo || "Infração municipal",
          norma: lei,
          base: lei,
          resumo: tipo || "",
          quantidade: "",
          valorBase: String(val || ""),
          acrescimo: "",
          total: Math.round(val * 100) / 100,
          memoria: val ? `Valor arbitrado pelo agente conforme ${lei}` : ""
        }
      };
    }

    const art = artigoById(wiz.auto?.artigoId);
    if (!art) return { ok: false, erro: "Selecione um artigo na lista ou toque em uma Ocorrência Comum." };
    const vbEl = F("valorBase");
    const vbNum = Number(vbEl.value);
    const faixaInvalida = !$('[data-calc="valorBase"]').hidden && vbEl.value !== "" && art.calc.min != null && (vbNum < art.calc.min || vbNum > art.calc.max);
    if (faixaInvalida) {
      if (!silencioso) vbEl.classList.add("invalid");
      return { ok: false, erro: `Valor base fora da faixa legal (${brl(art.calc.min)} a ${brl(art.calc.max)}).` };
    }
    const item = criarEnquadramentoDeArtigo(art, {
      quantidade: F("quantidade").value,
      valorBase: vbEl.value,
      acrescimo: F("acrescimo").value
    });
    if (wiz.editEnqUid) item.uid = wiz.editEnqUid;
    if (F("tipoDocumento").value === "Auto de Infração Ambiental" && !(item.total > 0)) {
      return { ok: false, erro: "O subtotal da multa deste artigo deve ser maior que zero." };
    }
    return { ok: true, item };
  }

  function adicionarOuSalvarEnquadramento() {
    if (!wiz.auto) return;
    if (!Array.isArray(wiz.auto.enquadramentos)) wiz.auto.enquadramentos = [];
    const res = construirEnquadramentoAtual();
    if (!res.ok) { toast(res.erro, true); return; }
    const item = res.item;
    const editIdx = wiz.editEnqUid ? wiz.auto.enquadramentos.findIndex((x) => x.uid === wiz.editEnqUid) : -1;

    if (editIdx >= 0) {
      if (item.artigoId && wiz.auto.enquadramentos.some((x, i) => i !== editIdx && x.artigoId === item.artigoId)) {
        toast("Este artigo já está na lista deste Auto.", true);
        return;
      }
      wiz.auto.enquadramentos[editIdx] = item;
      toast(`Artigo ${item.artigo} atualizado.`);
    } else {
      if (item.artigoId && wiz.auto.enquadramentos.some((x) => x.artigoId === item.artigoId)) {
        toast("Este artigo já está na lista — clique em ✎ Editar nele para ajustar quantidade ou valor.", true);
        return;
      }
      wiz.auto.enquadramentos.push(item);
      toast(`Artigo adicionado! Você pode incluir outro ou clicar em Próximo.`);
    }
    wiz.dirty = true;
    limparErrosEtapa();
    limparEditorEnquadramento();
  }

  function confirmarEnquadramentoPendenteSeVazio() {
    if (!wiz.auto) return;
    if (!Array.isArray(wiz.auto.enquadramentos)) wiz.auto.enquadramentos = [];
    if (wiz.editEnqUid) {
      const res = construirEnquadramentoAtual({ silencioso: true });
      if (res.ok) {
        const idx = wiz.auto.enquadramentos.findIndex((x) => x.uid === wiz.editEnqUid);
        if (idx >= 0) wiz.auto.enquadramentos[idx] = res.item;
        wiz.editEnqUid = null;
        wiz.auto.artigoId = null;
        atualizarBotoesEditor();
        renderEnquadramentos();
        recalcular();
      }
      return;
    }
    if (wiz.auto.enquadramentos.length === 0) {
      const res = construirEnquadramentoAtual({ silencioso: true });
      if (res.ok) {
        wiz.auto.enquadramentos.push(res.item);
        wiz.auto.artigoId = null;
        atualizarBotoesEditor();
        renderEnquadramentos();
        recalcular();
      }
    }
  }

  function renderEnquadramentos() {
    const list = wiz.auto?.enquadramentos || [];
    const countEl = $("#enq-count");
    if (countEl) countEl.textContent = String(list.length);
    const el = $("#enq-lista");
    if (!el) return;
    if (!list.length) {
      el.innerHTML = `<div class="enq-empty">Nenhum artigo adicionado ainda. Escolha uma <b>Ocorrência Comum</b> acima ou selecione um artigo na lista.</div>`;
    } else {
      el.innerHTML = list.map((it, i) => {
        const vincTxt = it.vinculoLei || it.base || "";
        const refIds = Array.isArray(it.vinculoRefIds) ? it.vinculoRefIds.filter(Boolean) : [];
        return `
        <div class="enq-item ${wiz.editEnqUid === it.uid ? "is-editing" : ""} ${it.modo !== "federal" ? "is-municipal" : ""}">
          <div class="enq-item-top">
            <div class="enq-item-info">
              <div>
                <span class="tag tag-num">#${i + 1}</span>
                <span class="tag ${it.modo !== "federal" ? "tag-mun" : ""}">${esc(it.categoria || (it.modo === "federal" ? "Federal/MA" : "Municipal"))}</span>
              </div>
              <b>${esc(it.artigo)}${it.titulo && norm(it.titulo) !== norm(it.artigo) ? ` — ${esc(it.titulo)}` : ""}</b>
              <span class="enq-item-norma">${esc(it.norma || "")}</span>
              ${vincTxt && vincTxt !== it.norma ? `<span class="enq-vinculo">⚖ Vínculo: ${esc(vincTxt)}</span>` : ""}
              ${it.alertaPenal ? `<span class="enq-penal-tag ${it.destaque15587 ? "is-15587" : ""}">${it.destaque15587 ? "🚨 Lei 15.587/2026: " : "⚖ Crime/Base: "}${esc(it.alertaPenal)}</span>` : ""}
              ${it.alertaUc ? `<span class="enq-penal-tag is-uc">🛡 ${esc(it.alertaUc)}</span>` : ""}
              ${refIds.length ? `<div><button type="button" class="btn btn-ghost btn-xs enq-ver-lei-btn" data-ver-lei-all="${esc(refIds.join(","))}" data-ver-lei-titulo="${esc(it.artigo)}">📖 Ver lei vinculada</button></div>` : ""}
              ${it.memoria ? `<span class="enq-item-mem">${esc(it.memoria)}</span>` : ""}
            </div>
            <div class="enq-item-side">
              <span class="enq-item-val">${brl(it.total)}</span>
              <div class="enq-item-acts">
                <button type="button" class="btn btn-ghost btn-sm" data-enq-edit="${esc(it.uid)}">✎ Editar</button>
                <button type="button" class="btn btn-ghost btn-sm" data-enq-rm="${esc(it.uid)}" aria-label="Remover artigo ${i + 1}">✕</button>
              </div>
            </div>
          </div>
        </div>`;
      }).join("");
    }
    const dicaEl = $("#enq-dica-termo");
    if (dicaEl) {
      if (list.length && wiz.situacaoDica) {
        dicaEl.textContent = wiz.situacaoDica;
        dicaEl.hidden = false;
      } else {
        dicaEl.hidden = true;
      }
    }
  }

  $("#enq-lista")?.addEventListener("click", (e) => {
    const vl = e.target.closest("[data-ver-lei-all]");
    if (vl) {
      const ids = String(vl.dataset.verLeiAll || "").split(",").map((s) => s.trim()).filter(Boolean);
      abrirModalLeiVinculada(ids, vl.dataset.verLeiTitulo ? `Leis vinculadas — ${vl.dataset.verLeiTitulo}` : "");
      return;
    }
    const rm = e.target.closest("[data-enq-rm]");
    if (rm && wiz.auto) {
      const targetUid = rm.dataset.enqRm;
      wiz.auto.enquadramentos = (wiz.auto.enquadramentos || []).filter((x) => x.uid !== targetUid);
      if (wiz.editEnqUid === targetUid) limparEditorEnquadramento();
      else { renderEnquadramentos(); recalcular(); }
      wiz.dirty = true;
      return;
    }
    const ed = e.target.closest("[data-enq-edit]");
    if (ed) abrirEdicaoEnquadramento(ed.dataset.enqEdit, { scroll: true });
  });

  $("#btn-add-enq")?.addEventListener("click", adicionarOuSalvarEnquadramento);
  $("#btn-add-enq-manual")?.addEventListener("click", adicionarOuSalvarEnquadramento);
  $("#btn-cancel-enq")?.addEventListener("click", limparEditorEnquadramento);
  $("#btn-cancel-enq-manual")?.addEventListener("click", limparEditorEnquadramento);

  $("#btn-modelo-desc")?.addEventListener("click", () => {
    confirmarEnquadramentoPendenteSeVazio();
    const f = lerForm();
    const enqs = wiz.auto?.enquadramentos || [];
    const dataTxt = f.dataHora ? fmtDataHora(f.dataHora) : new Date().toLocaleString("pt-BR");
    const mun = f.municipio || "[município]";
    const uf = f.uf || "MA";
    const ref = f.referencia ? ` (${f.referencia})` : "";
    const coords = f.latitude && f.longitude ? `, coordenadas GPS ${f.latitude}, ${f.longitude}` : "";
    const autuado = f.nome ? `${f.nome}${f.documento ? ` (${f.tipoPessoa === "PJ" ? "CNPJ" : "CPF"} ${f.documento})` : ""}` : "[nome do autuado]";

    const linhas = [
      `Em ${dataTxt}, no município de ${mun}/${uf}${ref}${coords}, durante fiscalização ambiental realizada por guarnição do Batalhão de Polícia Ambiental (PMMA), foi constatada infração atribuída a ${autuado}:`
    ];
    const aa = wiz.auto?.analiseAmbiental;
    if (aa) {
      if (Array.isArray(aa.ucs) && aa.ucs.length) {
        linhas.push(`Observação de área protegida: local inserido em Unidade de Conservação — ${aa.ucs.map((u) => `${u.nome} (${u.grupo || u.categoria}${u.esfera ? " · " + u.esfera : ""})`).join("; ")}.`);
      }
      if (Array.isArray(aa.tis) && aa.tis.length) {
        linhas.push(`Observação de área protegida: sobreposição com Terra Indígena — ${aa.tis.map((t) => `${t.nome}${t.fase ? " (" + t.fase + ")" : ""}`).join("; ")}.`);
      }
    }
    if (enqs.length) {
      enqs.forEach((it, idx) => {
        const res = it.resumo || it.titulo || "";
        const vinc = it.vinculoLei || it.base || "";
        const vincTxt = vinc && vinc !== it.norma ? ` c/c ${vinc}` : "";
        const mem = it.memoria ? ` [${it.memoria}]` : "";
        linhas.push(`${idx + 1}) ${it.artigo}${it.norma ? ` — ${it.norma}` : ""}${vincTxt}: ${res}${mem}`);
      });
    } else {
      linhas.push("- [Selecione ou descreva o artigo infringido]");
    }
    linhas.push("Relato complementar do agente: [descreva espécies, medidas, equipamentos utilizados, circunstâncias constatadas e eventuais apreensões/embargos].");

    const draft = linhas.join("\n");
    const el = F("descricao");
    el.value = el.value.trim() ? `${el.value.trim()}\n\n${draft}` : draft;
    el.classList.remove("invalid");
    wiz.dirty = true;
    limparErrosEtapa();
    el.focus();
    toast("Rascunho gerado — revise e complete com os detalhes do local.");
  });

  function atualizarModo(resetArtigo) {
    const modo = F("modo").value;
    const manual = modo === "municipal_manual";
    $("#painel-auto").hidden = manual;
    $("#painel-manual").hidden = !manual;
    if (resetArtigo && wiz.auto) {
      const art = artigoById(wiz.auto.artigoId);
      const esferaOk = art && ((modo === "federal" && art.esfera === "federal") || (modo === "municipal_ilha" && art.esfera === "municipal"));
      if (!esferaOk) {
        wiz.auto.artigoId = null;
        if (wiz.editEnqUid) {
          const item = (wiz.auto.enquadramentos || []).find((x) => x.uid === wiz.editEnqUid);
          if (item && item.modo !== modo) wiz.editEnqUid = null;
        }
      }
    }
    F("valorBase").classList.remove("invalid");
    atualizarBotoesEditor();
    renderArtigos();
    configurarCalc();
    recalcular();
  }

  function renderArtigos() {
    const modo = F("modo").value;
    if (modo === "municipal_manual") return;
    const esfera = modo === "federal" ? "federal" : "municipal";
    const q = norm($("#busca-artigo").value);
    const list = window.LEGISLACAO.filter((a) => a.esfera === esfera &&
      (!q || norm([a.artigo, a.titulo, a.resumo, a.palavras, a.categoria].join(" ")).includes(q)));
    $("#lista-artigos").innerHTML = list.length ? list.map((a) => `
      <label class="artigo">
        <input type="radio" name="artigoSel" value="${a.id}" ${wiz.auto?.artigoId === a.id ? "checked" : ""}>
        <b><span class="tag">${esc(a.categoria)}</span>${esc(a.artigo)} — ${esc(a.titulo)}</b>
        <span>${esc(a.norma)}</span>
        <small>${esc(window.descreverFaixa(a.calc))}</small>
      </label>`).join("") : `<div class="vazio">Nenhum artigo encontrado para “${esc($("#busca-artigo").value)}”.</div>`;
  }
  $("#busca-artigo").addEventListener("input", renderArtigos);
  $("#lista-artigos").addEventListener("change", (e) => {
    if (e.target.name === "artigoSel") { selecionarArtigo(e.target.value); wiz.dirty = true; }
  });

  function selecionarArtigo(id) {
    wiz.editEnqUid = null;
    wiz.auto.artigoId = id;
    const art = artigoById(id);
    F("valorBase").value = art?.calc.min ?? "";
    F("acrescimo").value = art?.calc.acrescimo ?? "";
    if (wiz?.areaParaMulta > 0 && String(art?.calc?.unidade || "").toLowerCase().includes("hectare")) {
      F("quantidade").value = wiz.areaParaMulta;
    } else if (!F("quantidade").value) {
      F("quantidade").value = 1;
    }
    atualizarBotoesEditor();
    renderArtigos();
    configurarCalc();
    recalcular();
    $("#calc-box")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function configurarCalc() {
    const modo = F("modo").value;
    const art = modo !== "municipal_manual" ? artigoById(wiz.auto?.artigoId) : null;
    $("#calc-box").hidden = !art;
    if (!art) return;
    const c = art.calc;
    $("#calc-artigo").textContent = `${art.artigo} — ${art.titulo}`;
    $("#calc-faixa").textContent = `${art.norma} · Multa: ${window.descreverFaixa(c)}`;
    const vincBox = $("#calc-vinculo-box");
    const vinc = typeof window.obterVinculoLegal === "function"
      ? window.obterVinculoLegal(art, obterContextoUcAtual())
      : null;
    if (vincBox && vinc) {
      $("#calc-vinculo-texto").textContent = vinc.combinado || art.base || "";
      const alertaEl = $("#calc-vinculo-alerta");
      if (alertaEl) {
        const msgs = [];
        if (vinc.alertaPenal) msgs.push(vinc.alertaPenal);
        if (vinc.alertaUc) msgs.push(`🛡 ${vinc.alertaUc}`);
        if (msgs.length) {
          alertaEl.textContent = msgs.join(" ");
          alertaEl.classList.toggle("is-15587", Boolean(vinc.destaque15587));
          alertaEl.classList.toggle("is-uc", Boolean(vinc.alertaUc && !vinc.alertaPenal));
          alertaEl.hidden = false;
        } else {
          alertaEl.hidden = true;
          alertaEl.textContent = "";
        }
      }
      const btnsEl = $("#calc-vinculo-btns");
      if (btnsEl) {
        btnsEl.innerHTML = (vinc.refs || []).map((r) =>
          `<button type="button" class="btn btn-ghost btn-xs" data-ver-lei="${esc(r.id)}">📖 Ver ${esc(r.artigo.split(" (")[0])}</button>`
        ).join("");
      }
      vincBox.hidden = false;
    } else if (vincBox) {
      vincBox.hidden = true;
    }
    const show = (k, v) => ($(`[data-calc="${k}"]`).hidden = !v);
    show("quantidade", c.tipo !== "faixa_total");
    show("valorBase", c.tipo === "faixa_unidade" || c.tipo === "faixa_total" || (c.tipo === "base_acrescimo" && c.base == null));
    show("acrescimo", c.tipo === "base_acrescimo");
    $("#calc-q-label").textContent = `Quantidade (${c.unidade || "unidade"})`;
    $("#calc-b-label").textContent = c.tipo === "faixa_unidade"
      ? `Valor por ${c.unidade} (${brl(c.min)} a ${brl(c.max)})`
      : `Valor base arbitrado (${brl(c.min)} a ${brl(c.max)})`;
    if (c.min != null) { F("valorBase").min = c.min; F("valorBase").max = c.max; }
    $("#calc-nota").hidden = !c.nota;
    $("#calc-nota").textContent = c.nota || "";
    const guiaNota = $("#calc-guia-nota");
    if (guiaNota) {
      guiaNota.textContent = c.tipo !== "faixa_total"
        ? `Dica: ajuste a quantidade (${c.unidade || "unidade"}) acima e clique em "${wiz.editEnqUid ? "✓ Salvar alteração" : "+ Adicionar artigo ao Auto"}".`
        : `Dica: confira o valor dentro da faixa legal e clique em "${wiz.editEnqUid ? "✓ Salvar alteração" : "+ Adicionar artigo ao Auto"}".`;
      guiaNota.hidden = false;
    }
  }
  $("#calc-vinculo-btns")?.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ver-lei]");
    if (b) abrirModalLeiVinculada([b.dataset.verLei]);
  });

  function recalcular() {
    if (!wiz.auto) return;
    const modo = F("modo").value;
    let previewTotal = 0, previewMem = "";
    if (modo === "municipal_manual") {
      previewTotal = Number(F("valorManual").value) || 0;
      previewMem = previewTotal ? `Valor arbitrado pelo agente conforme ${F("leiMunicipal").value || "lei municipal"}` : "";
    } else {
      const art = artigoById(wiz.auto.artigoId);
      if (art) {
        const vb = F("valorBase");
        const vbNum = Number(vb.value);
        vb.classList.toggle("invalid", vb.value !== "" && art.calc.min != null && (vbNum < art.calc.min || vbNum > art.calc.max));
        ({ total: previewTotal, memoria: previewMem } = window.calcularMulta(art.calc, {
          quantidade: F("quantidade").value, valorBase: vb.value, acrescimo: F("acrescimo").value
        }));
      }
    }
    if ($("#calc-sub-valor")) $("#calc-sub-valor").textContent = brl(previewTotal);
    if ($("#calc-sub-memoria")) $("#calc-sub-memoria").textContent = previewMem;

    const list = Array.isArray(wiz.auto.enquadramentos) ? wiz.auto.enquadramentos : [];
    let total = 0, memoria = "";
    if (list.length > 0) {
      const mems = [];
      for (const it of list) {
        if (wiz.editEnqUid && it.uid === wiz.editEnqUid) {
          total += previewTotal;
          if (previewMem) mems.push(`${it.artigo}: ${previewMem}`);
        } else {
          total += Number(it.total) || 0;
          if (it.memoria) mems.push(list.length === 1 ? it.memoria : `${it.artigo}: ${it.memoria}`);
        }
      }
      memoria = list.length > 1
        ? `Soma de ${list.length} artigos enquadrados`
        : (mems[0] || "");
    } else {
      total = previewTotal;
      memoria = previewMem;
    }
    wiz.auto.total = Math.round(total * 100) / 100;
    wiz.auto.memoria = memoria;
    $("#calc-total").textContent = brl(wiz.auto.total);
    $("#calc-memoria").textContent = memoria;
  }

  // ---------- Etapa 4: termos ----------
  function toggleTermos() {
    $("#apreensao-box").hidden = !F("apreensaoAtivo").checked;
    $("#embargo-box").hidden = !F("embargoAtivo").checked;
    const recusa = F("recusa").checked;
    $("#testemunhas-box").hidden = !recusa;
    $("#sig-autuado-wrap").classList.toggle("disabled", recusa);
    if (recusa && sigs.autuado?.data) sigs.autuado.clear();
    if (F("apreensaoAtivo").checked && !wiz.auto.itens.length) { wiz.auto.itens.push(itemVazio()); renderItens(); }
  }
  const itemVazio = () => ({ descricao: "", quantidade: 1, unidade: "unidade", valor: "" });

  function renderItens() {
    const itens = wiz.auto?.itens || [];
    $("#itens-apreensao").innerHTML = itens.map((it, i) => `
      <div class="item-row" data-idx="${i}">
        <label class="c5">Descrição do bem/animal/equipamento
          <input data-k="descricao" value="${esc(it.descricao)}" placeholder="Ex.: Motosserra Stihl MS 382, nº série…">
        </label>
        <label class="c2">Quantidade
          <input data-k="quantidade" type="number" min="0" step="any" value="${esc(it.quantidade)}" inputmode="decimal">
        </label>
        <label class="c2">Unidade
          <input data-k="unidade" value="${esc(it.unidade)}" list="dl-unidades">
        </label>
        <label class="c2">Valor estimado (R$)
          <input data-k="valor" type="number" min="0" step="0.01" value="${esc(it.valor)}" inputmode="decimal">
        </label>
        <button type="button" class="btn btn-ghost btn-sm rm c1" data-rm="${i}" aria-label="Remover item ${i + 1}">✕</button>
      </div>`).join("") +
      `<datalist id="dl-unidades"><option value="unidade"><option value="kg"><option value="m³"><option value="st (estéreo)"><option value="mdc"><option value="indivíduo"><option value="litro"><option value="metro"></datalist>`;
  }
  $("#btn-add-item").addEventListener("click", () => { wiz.auto.itens.push(itemVazio()); renderItens(); wiz.dirty = true; });
  $("#itens-apreensao").addEventListener("input", (e) => {
    const row = e.target.closest(".item-row"); const k = e.target.dataset.k;
    if (row && k) { wiz.auto.itens[Number(row.dataset.idx)][k] = e.target.value; wiz.dirty = true; }
  });
  $("#itens-apreensao").addEventListener("click", (e) => {
    const b = e.target.closest("[data-rm]");
    if (b) { wiz.auto.itens.splice(Number(b.dataset.rm), 1); renderItens(); wiz.dirty = true; }
  });

  // Fotos
  async function comprimirImagem(file, max = 960, q = 0.65) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL("image/jpeg", q);
    } finally { URL.revokeObjectURL(url); }
  }
  $("#input-fotos").addEventListener("change", async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    const livres = 4 - wiz.auto.fotos.length;
    if (livres <= 0) { toast("Limite de 4 fotos atingido.", true); return; }
    if (files.length > livres) toast(`Apenas ${livres} foto(s) adicionada(s) — limite de 4.`, true);
    for (const f of files.slice(0, livres)) {
      try { wiz.auto.fotos.push(await comprimirImagem(f)); } catch { toast("Não foi possível ler uma das imagens.", true); }
    }
    wiz.dirty = true;
    renderFotos();
  });
  function renderFotos() {
    $("#fotos-preview").innerHTML = (wiz.auto?.fotos || []).map((src, i) => `
      <figure class="foto"><img src="${esc(src)}" alt="Foto ${i + 1} anexada"><button type="button" data-rmfoto="${i}" aria-label="Remover foto ${i + 1}">✕</button></figure>`).join("");
  }
  $("#fotos-preview").addEventListener("click", (e) => {
    const b = e.target.closest("[data-rmfoto]");
    if (b) { wiz.auto.fotos.splice(Number(b.dataset.rmfoto), 1); renderFotos(); wiz.dirty = true; }
  });

  // Documentos do Autuado (Etapa 2 — exclusivos da Via dos Agentes)
  function renderDocsAutuado() {
    const el = $("#docs-autuado-preview");
    if (!el) return;
    const docs = wiz.auto?.docsAutuado || [];
    el.innerHTML = docs.map((d, i) => `
      <div class="doc-anexo-card" data-doc-idx="${i}">
        <img src="${esc(d.dataUrl)}" alt="${esc(d.tipo || `Documento ${i + 1}`)}">
        <button type="button" class="doc-rm" data-rmdoc="${i}" aria-label="Remover documento ${i + 1}">✕</button>
        <span class="tag">${esc(d.tipo || "Documento")}</span>
        <input type="text" data-doc-desc="${i}" maxlength="120" value="${esc(d.descricao || "")}" placeholder="Observação (opcional, ex.: frente)">
      </div>`).join("");
  }
  async function adicionarDocsAutuado(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length || !wiz.auto) return;
    if (!Array.isArray(wiz.auto.docsAutuado)) wiz.auto.docsAutuado = [];
    const livres = 4 - wiz.auto.docsAutuado.length;
    if (livres <= 0) { toast("Limite de 4 documentos do autuado atingido.", true); return; }
    if (files.length > livres) toast(`Apenas ${livres} documento(s) adicionado(s) — limite de 4.`, true);
    const tipo = $("#doc-autuado-tipo")?.value || "Documento";
    for (const f of files.slice(0, livres)) {
      try {
        const dataUrl = await comprimirImagem(f, 1100, 0.72);
        wiz.auto.docsAutuado.push({ tipo, descricao: "", dataUrl });
      } catch {
        toast("Não foi possível ler uma das imagens do documento.", true);
      }
    }
    wiz.dirty = true;
    renderDocsAutuado();
  }
  $("#input-docs-autuado")?.addEventListener("change", async (e) => {
    const files = e.target.files;
    await adicionarDocsAutuado(files);
    e.target.value = "";
  });
  $("#input-docs-autuado-camera")?.addEventListener("change", async (e) => {
    const files = e.target.files;
    await adicionarDocsAutuado(files);
    e.target.value = "";
  });
  $("#docs-autuado-preview")?.addEventListener("input", (e) => {
    const idx = e.target.dataset?.docDesc;
    if (idx === undefined || !wiz.auto?.docsAutuado?.[Number(idx)]) return;
    wiz.auto.docsAutuado[Number(idx)].descricao = e.target.value;
    wiz.dirty = true;
  });
  $("#docs-autuado-preview")?.addEventListener("click", (e) => {
    const b = e.target.closest("[data-rmdoc]");
    if (b && wiz.auto?.docsAutuado) {
      wiz.auto.docsAutuado.splice(Number(b.dataset.rmdoc), 1);
      renderDocsAutuado();
      wiz.dirty = true;
    }
  });

  // Assinaturas
  class SigPad {
    constructor(canvas) {
      this.c = canvas; this.ctx = canvas.getContext("2d"); this.data = null; this.drawing = false;
      canvas.addEventListener("pointerdown", (e) => {
        e.preventDefault(); canvas.setPointerCapture(e.pointerId); this.drawing = true;
        const p = this.pos(e); this.ctx.beginPath(); this.ctx.moveTo(p.x, p.y); this.ctx.lineTo(p.x + 0.1, p.y + 0.1); this.ctx.stroke();
      });
      canvas.addEventListener("pointermove", (e) => {
        if (!this.drawing) return;
        const p = this.pos(e); this.ctx.lineTo(p.x, p.y); this.ctx.stroke();
      });
      const end = () => {
        if (!this.drawing) return;
        this.drawing = false; this.data = canvas.toDataURL("image/png"); wiz.dirty = true;
      };
      canvas.addEventListener("pointerup", end);
      canvas.addEventListener("pointercancel", end);
    }
    pos(e) { const r = this.c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    setup() {
      Object.assign(this.ctx, { lineWidth: 2.4, lineCap: "round", lineJoin: "round", strokeStyle: "#0b1f3a" });
    }
    resize() {
      const r = this.c.getBoundingClientRect();
      if (!r.width) return;
      const dpr = window.devicePixelRatio || 1;
      this.c.width = Math.round(r.width * dpr); this.c.height = Math.round(r.height * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.setup(); this.redraw();
    }
    redraw() {
      const r = this.c.getBoundingClientRect();
      this.ctx.clearRect(0, 0, r.width, r.height);
      if (this.data) {
        const img = new Image();
        img.onload = () => { this.ctx.drawImage(img, 0, 0, r.width, r.height); };
        img.src = this.data;
      }
    }
    set(data) { this.data = data; this.redraw(); }
    clear() { this.data = null; this.redraw(); wiz.dirty = true; }
  }
  sigs.agente = new SigPad($("#sig-agente"));
  sigs.autuado = new SigPad($("#sig-autuado"));
  $$("[data-clear]").forEach((b) => b.addEventListener("click", () => sigs[b.dataset.clear].clear()));
  window.addEventListener("resize", () => { if (wiz.step === 4 && currentRoute === "novo") { sigs.agente.resize(); sigs.autuado.resize(); } });

  // ---------- Eventos gerais do formulário ----------
  form.addEventListener("input", (e) => {
    const n = e.target.name;
    if (!n || n === "artigoSel") return;
    wiz.dirty = true;
    e.target.classList.remove("invalid");
    limparErrosEtapa();
    if (n === "municipio") atualizarRegiao();
    else if (n === "documento") validarDocumento(true);
    else if (n === "telefone") e.target.value = maskTel(e.target.value);
    else if (n === "cep") e.target.value = maskCEP(e.target.value);
    else if (n === "latitude" || n === "longitude") {
      syncDmsFromDecimal();
      atualizarLinkMapa();
      const lat = parseCoord(F("latitude").value), lng = parseCoord(F("longitude").value);
      if (isValidLatLng(lat, lng)) {
        $("#gps-info").textContent = `${toDMS(lat, true)} · ${toDMS(lng, false)}`;
        biomaManual = false;
        aplicarBiomaAutomatico(lat, lng, F("municipio").value, { force: true, dirty: true });
        agendarAnaliseAmbiental(lat, lng);
      }
    }
    else if (["quantidade", "valorBase", "acrescimo", "valorManual", "leiMunicipal"].includes(n)) recalcular();
  });
  form.addEventListener("change", (e) => {
    const n = e.target.name;
    limparErrosEtapa();
    if (n === "tipoPessoa") { atualizarPessoa(); validarDocumento(true); }
    else if (n === "modo") atualizarModo(true);
    else if (["apreensaoAtivo", "embargoAtivo", "recusa"].includes(n)) toggleTermos();
    else if (n === "bioma") {
      biomaManual = true;
      const biomaInfo = $("#bioma-auto-info");
      if (biomaInfo) {
        biomaInfo.textContent = "Selecionado manualmente pelo agente";
        biomaInfo.classList.add("manual");
        biomaInfo.hidden = false;
      }
    } else if (n === "latitude" || n === "longitude") {
      const c = parseCoord(e.target.value);
      if (isFinite(c)) e.target.value = c.toFixed(6);
      syncDmsFromDecimal();
      atualizarLinkMapa();
      const lat = parseCoord(F("latitude").value), lng = parseCoord(F("longitude").value);
      if (isValidLatLng(lat, lng)) {
        $("#gps-info").textContent = `${toDMS(lat, true)} · ${toDMS(lng, false)}`;
        biomaManual = false;
        aplicarBiomaAutomatico(lat, lng, F("municipio").value, { force: true, dirty: true });
        agendarAnaliseAmbiental(lat, lng);
      }
    } else if (n === "municipio") {
      const r = atualizarRegiao();
      if (r.valido) {
        e.target.value = r.nome; // normaliza grafia
        const lat = parseCoord(F("latitude").value), lng = parseCoord(F("longitude").value);
        if (!biomaManual && !isValidLatLng(lat, lng)) {
          aplicarBiomaAutomatico(NaN, NaN, r.nome, { dirty: true });
        }
      }
    }
  });
  form.addEventListener("submit", (e) => e.preventDefault());

  // ---------- Validação ----------
  function marcar(name, cond, msg, erros) {
    const el = F(name);
    if (cond) { el?.classList?.add("invalid"); erros.push(msg); }
  }
  function validarEtapa(n) {
    const erros = [], f = lerForm();
    if (n === 1) {
      marcar("dataHora", !f.dataHora, "Informe a data/hora da lavratura.", erros);
      marcar("municipio", !detectaRegiao(f.municipio).valido, "Selecione um município válido do Maranhão.", erros);
      const latDms = readDmsAxis("lat"), lngDms = readDmsAxis("lng");
      if (!latDms.empty && !latDms.valid) {
        latDms.badFields.forEach((el) => el?.classList.add("invalid"));
        erros.push("Latitude em GMS inválida (graus 0–90, minutos 0–59, segundos 0–59,99).");
      }
      if (!lngDms.empty && !lngDms.valid) {
        lngDms.badFields.forEach((el) => el?.classList.add("invalid"));
        erros.push("Longitude em GMS inválida (graus 0–180, minutos 0–59, segundos 0–59,99).");
      }
      const lat = parseCoord(f.latitude), lon = parseCoord(f.longitude);
      marcar("latitude", f.latitude && (!isFinite(lat) || lat < -90 || lat > 90), "Latitude inválida.", erros);
      marcar("longitude", f.longitude && (!isFinite(lon) || lon < -180 || lon > 180), "Longitude inválida.", erros);
    } else if (n === 2) {
      marcar("nome", !f.nome.trim(), f.tipoPessoa === "PJ" ? "Informe a razão social." : "Informe o nome completo do autuado.", erros);
      marcar("documento", !validarDocumento(false), f.tipoPessoa === "PJ" ? "Informe um CNPJ válido." : "Informe um CPF válido.", erros);
      marcar("rgIe", !f.rgIe.trim(), f.tipoPessoa === "PJ" ? "Informe a Inscrição Estadual." : "Informe o RG / órgão emissor do autuado.", erros);
      marcar("telefone", digits(f.telefone).length < 10, "Informe um número de telefone válido (com DDD).", erros);
      const emailVal = f.email.trim();
      marcar("email", !emailVal, "Informe o e-mail do autuado.", erros);
      if (emailVal) {
        marcar("email", !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(emailVal), "Informe um e-mail válido.", erros);
      }
    } else if (n === 3) {
      confirmarEnquadramentoPendenteSeVazio();
      const enqs = wiz.auto?.enquadramentos || [];
      if (!enqs.length) {
        if (f.modo === "municipal_manual") {
          marcar("leiMunicipal", !f.leiMunicipal.trim(), "Informe a lei/código municipal.", erros);
          marcar("artigoManual", !f.artigoManual.trim(), "Informe o artigo/parágrafo/inciso.", erros);
          if (f.leiMunicipal.trim() && f.artigoManual.trim()) {
            erros.push("Clique em “+ Adicionar infração municipal ao Auto” (com valor maior que zero).");
          }
        } else {
          erros.push("Selecione e adicione pelo menos um artigo de enquadramento.");
        }
      }
      if (f.tipoDocumento === "Auto de Infração Ambiental" && !(wiz.auto.total > 0)) erros.push("O valor total da multa deve ser maior que zero.");
      if (f.modo !== "municipal_manual" && !$("#calc-box").hidden && !$('[data-calc="valorBase"]').hidden && F("valorBase").classList.contains("invalid")) {
        erros.push("Valor base fora da faixa legal do artigo em edição.");
      }
      marcar("descricao", f.descricao.trim().length < 20, "Descreva a conduta de forma circunstanciada (mín. 20 caracteres) ou use “Gerar rascunho da descrição”.", erros);
    } else if (n === 4) {
      if (f.apreensaoAtivo && !wiz.auto.itens.some((i) => i.descricao.trim())) erros.push("Inclua ao menos um bem no Termo de Apreensão.");
      if (f.embargoAtivo) marcar("embargoDescricao", !f.embargoDescricao.trim(), "Descreva a área/atividade embargada.", erros);
      marcar("agenteNome", !f.agenteNome.trim(), "Informe o nome de guerra do agente.", erros);
      marcar("agenteMatricula", !f.agenteMatricula.trim(), "Informe a matrícula/RE do agente.", erros);
      if (!sigs.agente.data) erros.push("Colete a assinatura do agente autuador.");
      if (f.recusa) {
        marcar("test1Nome", !f.test1Nome.trim(), "Informe a testemunha 1.", erros);
        marcar("test2Nome", !f.test2Nome.trim(), "Informe a testemunha 2.", erros);
      } else if (!sigs.autuado.data) erros.push("Colete a assinatura do autuado ou marque a recusa.");
    }
    return erros;
  }

  // ---------- Salvar / finalizar ----------
  function coletar() {
    confirmarEnquadramentoPendenteSeVazio();
    const a = wiz.auto;
    a.f = { ...a.f, ...lerForm() };
    delete a.f.artigoSel;
    a.sig = { agente: sigs.agente.data, autuado: F("recusa").checked ? null : sigs.autuado.data };
    a.regiao = detectaRegiao(a.f.municipio).codigo;
    a.areaMedida = mapaCtrl ? mapaCtrl.getData() : (a.areaMedida || null);
    const enqs = Array.isArray(a.enquadramentos) ? a.enquadramentos : [];
    a.enquadramentos = enqs;
    a.artigoId = enqs[0]?.artigoId || null;
    if (enqs[0]?.modo) a.f.modo = enqs[0].modo;
    recalcular();
    localStorage.setItem("bpa-agente", JSON.stringify({ agentePosto: a.f.agentePosto, agenteNome: a.f.agenteNome, agenteMatricula: a.f.agenteMatricula }));
    return a;
  }
  async function salvar(status, { silencioso = false } = {}) {
    const a = coletar();
    a.status = status;
    try {
      await DB.put(structuredClone(a));
    } catch (err) {
      toast("Falha ao salvar no dispositivo: " + err.message, true);
      throw err;
    }
    confirmarUsoNumero(a.numero);
    wiz.dirty = false;
    await refreshCache();
    $("#wiz-status-label").textContent = statusLabel[status];
    if (!silencioso) toast(status === "rascunho" ? `Rascunho ${a.numero} salvo no dispositivo.` : `Auto ${a.numero} finalizado.`);
    return a;
  }
  async function finalizar() {
    for (const n of [1, 2, 3, 4]) {
      const erros = validarEtapa(n);
      if (erros.length) {
        irEtapa(n);
        mostrarErrosEtapa(erros);
        toast(`Etapa ${n}: ${erros[0]}`, true);
        return;
      }
    }
    const a = await salvar("pendente", { silencioso: true });
    toast(isOnline() ? `Auto ${a.numero} finalizado — pronto para sincronizar.` : `Auto ${a.numero} salvo offline — aguardando sincronização.`);
    wiz.auto = null;
    navigate("painel");
    abrirVia(a);
  }

  // ======================================================================
  // Legislação embarcada
  // ======================================================================
  let legCat = "";
  function renderCfRefBanner() {
    return `<section class="cf-ref-banner" aria-label="Resumo rápido APP e Reserva Legal">
      <h2>Guia Rápido — APP e Reserva Legal no Maranhão</h2>
      <p>Lei Federal nº 12.651/2012 (Código Florestal), arts. 3º, I, 4º e 12 · LC nº 124/2007</p>
      <div class="cf-ref-grid">
        <div class="cf-table-wrap">
          <h3>Faixas de APP — Art. 4º</h3>
          <table class="cf-table">
            <thead><tr><th>Feição</th><th>Faixa mínima</th></tr></thead>
            <tbody>
              <tr><td>Rio até 10 m</td><td><b>30 m</b></td></tr>
              <tr><td>Rio de 10 m a 50 m</td><td><b>50 m</b></td></tr>
              <tr><td>Rio de 50 m a 200 m</td><td><b>100 m</b></td></tr>
              <tr><td>Rio de 200 m a 600 m</td><td><b>200 m</b></td></tr>
              <tr><td>Rio acima de 600 m</td><td><b>500 m</b></td></tr>
              <tr><td>Nascente / olho d'água perene</td><td><b>Raio 50 m</b></td></tr>
              <tr><td>Manguezal / restinga fixadora</td><td><b>Área protegida</b></td></tr>
              <tr><td>Encosta &gt; 45° / chapada</td><td><b>Integral / ≥ 100 m</b></td></tr>
            </tbody>
          </table>
        </div>
        <div class="cf-table-wrap">
          <h3>Reserva Legal — Meridiano 44° W (MA)</h3>
          <table class="cf-table">
            <thead><tr><th>Recorte Legal</th><th>RL</th></tr></thead>
            <tbody>
              <tr><td>Amazônia Legal (Oeste 44° W) — Floresta</td><td><b>80%</b></td></tr>
              <tr><td>Amazônia Legal (Oeste 44° W) — Cerrado</td><td><b>35%</b></td></tr>
              <tr><td>Amazônia Legal (Oeste 44° W) — Campos</td><td><b>20%</b></td></tr>
              <tr><td>Fora da Amazônia Legal (Leste 44° W)</td><td><b>20%</b></td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>`;
  }
  function renderLcaRefBanner() {
    return `<section class="lca-ref-banner" aria-label="Resumo Lei 15.587/2026">
      <h2>Novidades da Lei nº 15.587/2026 (alterou a Lei nº 9.605/1998)</h2>
      <p>Publicada no DOU em 16/12/2026 · Vigência imediata (irretroativa para fatos anteriores)</p>
      <ul class="cf-bullets">
        <li><b>Novo crime de tráfico (art. 29-A):</b> venda, guarda, cativeiro, depósito ou transporte de fauna silvestre ou exótica — reclusão de <b>2 a 5 anos</b> (<b>3 a 8 anos</b> se qualificada: ameaçada, UC, lucro, maus-tratos ou interestadual).</li>
        <li><b>Aumento de penas:</b> <b>art. 29</b> (caça/captura) e <b>art. 30</b> (peles/couros) sobem para reclusão de <b>2 a 5 anos</b> e multa.</li>
        <li><b>Maus-tratos (art. 32):</b> novos <b>§1º-D</b> (silvestres nativos/migratórios) e <b>§1º-E</b> (equídeos: cavalos, jumentos e mulas) com reclusão de <b>2 a 5 anos</b> e multa.</li>
        <li><b>Revogações e vetos:</b> revogados o perdão judicial na guarda doméstica (art. 29, §2º), o art. 29, §1º, III e o art. 31. Vetados o §4º do art. 29-A e o §4º do art. 32 (Mensagem nº 973/2026).</li>
      </ul>
    </section>`;
  }
  function renderSnucRefBanner() {
    return `<section class="snuc-ref-banner" aria-label="Resumo SNUC Lei 9.985/2000">
      <h2>Guia Rápido — SNUC (Lei Federal nº 9.985/2000)</h2>
      <p>Sistema Nacional de Unidades de Conservação · c/c Decreto nº 6.514/2008, arts. 84 a 93 e Lei nº 9.605/1998, art. 40</p>
      <ul class="cf-bullets">
        <li><b>Proteção Integral (arts. 8º a 13):</b> ESEC, REBIO, Parque, MONA e REVIS — apenas uso indireto (ex.: PE Bacanga, PE Rangedor, PN Lençóis, REBIO Gurupi).</li>
        <li><b>Uso Sustentável (arts. 14 a 21):</b> APA, ARIE, FLONA, RESEX, FAUNA, RDS e RPPN (ex.: APA Itapiracó, APA Maracanã, RESEX Cururupu).</li>
        <li><b>Zona de Amortecimento (art. 25) e agravante (art. 93 Dec. 6.514):</b> infrações em UC ou seu entorno podem ter <b>multa em dobro</b> quando a UC não for elementar do tipo.</li>
      </ul>
    </section>`;
  }
  function renderLegislacao() {
    const lcaCat = window.LCA_CAT || "Lei 9.605/98 + 15.587/26";
    const snucCat = window.SNUC_CAT || "SNUC (Lei 9.985/00)";
    const cfCat = window.CF_CAT || "Código Florestal (APP/RL)";
    $("#leg-chips").innerHTML = ["", ...window.CATEGORIAS, lcaCat, snucCat, cfCat].map((c) =>
      `<button type="button" class="chip" data-cat="${esc(c)}" aria-pressed="${legCat === c}">${c || "Todas"}</button>`).join("");
    const q = norm($("#leg-busca").value);
    const matchRef = (c) => !q || norm([c.artigo, c.titulo, c.resumo, (c.detalhes || []).join(" "), c.palavras, c.norma].join(" ")).includes(q);
    const onlyRef = legCat === lcaCat || legCat === snucCat || legCat === cfCat;

    const listLeg = onlyRef ? [] : window.LEGISLACAO.filter((a) => (!legCat || a.categoria === legCat) &&
      (!q || norm([a.artigo, a.titulo, a.resumo, a.palavras, a.norma].join(" ")).includes(q)));
    const listLca = (!legCat || legCat === lcaCat) && Array.isArray(window.LEI_CRIMES_AMBIENTAIS)
      ? window.LEI_CRIMES_AMBIENTAIS.filter(matchRef)
      : [];
    const listSnuc = (!legCat || legCat === snucCat) && Array.isArray(window.LEI_SNUC)
      ? window.LEI_SNUC.filter(matchRef)
      : [];
    const listCf = (!legCat || legCat === cfCat) && Array.isArray(window.CODIGO_FLORESTAL)
      ? window.CODIGO_FLORESTAL.filter(matchRef)
      : [];

    const bannerHtml = legCat === lcaCat ? renderLcaRefBanner()
      : legCat === snucCat ? renderSnucRefBanner()
        : legCat === cfCat ? renderCfRefBanner()
          : "";
    const renderRefCard = (c, cls, tagCls, tagLbl) => `
      <article class="leg-card ${cls}${c.destaque15587 ? " is-15587" : ""}">
        <div><span class="tag ${tagCls}">${esc(tagLbl)}</span>${c.destaque15587 ? `<span class="tag lca-new-tag">Lei 15.587/2026</span>` : ""} <small class="muted">${esc(c.norma)}</small></div>
        <h3>${esc(c.artigo)} — ${esc(c.titulo)}</h3>
        <p>${esc(c.resumo)}</p>
        ${Array.isArray(c.detalhes) && c.detalhes.length ? `<ul class="cf-bullets">${c.detalhes.map((d) => `<li>${esc(d)}</li>`).join("")}</ul>` : ""}
        ${c.nota ? `<p class="nota">${esc(c.nota)}</p>` : ""}
        ${c.enquadramentoId ? `<div><button type="button" class="btn btn-primary btn-sm" data-aplicar="${esc(c.enquadramentoId)}">${esc(c.enquadramentoLabel || "Aplicar infração relacionada →")}</button></div>` : ""}
      </article>`;

    const cardsLeg = listLeg.map((a) => `
      <article class="leg-card ${a.esfera === "municipal" ? "municipal" : ""}">
        <div><span class="tag">${esc(a.categoria)}</span><small class="muted">${esc(a.norma)}</small></div>
        <h3>${esc(a.artigo)} — ${esc(a.titulo)}</h3>
        <p>${esc(a.resumo)}</p>
        <p class="muted"><small>Fundamento: ${esc(a.base)}</small></p>
        <span class="leg-faixa">Multa: ${esc(window.descreverFaixa(a.calc))}</span>
        ${a.calc.nota ? `<p class="nota">${esc(a.calc.nota)}</p>` : ""}
        <div><button type="button" class="btn btn-primary btn-sm" data-aplicar="${a.id}">Aplicar em Novo Auto →</button></div>
      </article>`).join("");
    const cardsLca = listLca.map((c) => renderRefCard(c, "lca", "lca-tag", lcaCat)).join("");
    const cardsSnuc = listSnuc.map((c) => renderRefCard(c, "snuc", "snuc-tag", snucCat)).join("");
    const cardsCf = listCf.map((c) => renderRefCard(c, "cf", "cf-tag", cfCat)).join("");

    const body = cardsLeg + cardsLca + cardsSnuc + cardsCf;
    $("#leg-lista").innerHTML = body ? (bannerHtml + body) : (bannerHtml + `<div class="vazio">Nenhum dispositivo encontrado.</div>`);
  }
  $("#leg-busca").addEventListener("input", renderLegislacao);
  $("#leg-chips").addEventListener("click", (e) => { const b = e.target.closest("[data-cat]"); if (b) { legCat = b.dataset.cat; renderLegislacao(); } });
  $("#leg-lista").addEventListener("click", (e) => {
    const b = e.target.closest("[data-aplicar]");
    if (!b) return;
    wiz.pendingArtigo = b.dataset.aplicar;
    navigate("novo");
  });

  // ======================================================================
  // Portão de Acesso (Login + Cadastro Obrigatório) e Conta do Agente
  // ======================================================================
  const SESSION_KEY = "bpa-agente-session";
  let appUnlockedOnce = false;

  function readFallbackCachedSession() {
    try {
      const s = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
      if (s && s.registered === true && s.uid && s.email && String(s.nomeGuerra || "").trim() && String(s.matricula || "").trim()) {
        return s;
      }
    } catch { /* ignore */ }
    return null;
  }

  function isAccessUnlocked() {
    if (window.Cloud?.isRegistered) return Boolean(window.Cloud.isRegistered());
    if (!navigator.onLine) return Boolean(readFallbackCachedSession());
    return false;
  }

  function showGateFallback(res) {
    const box = $("#gate-auth-fallback");
    const msg = $("#gate-auth-fallback-msg");
    const link = $("#gate-auth-fallback-link");
    if (!box || !msg || !link) return;
    msg.textContent = res?.message || "Abra o aplicativo diretamente no navegador para entrar com Google.";
    if (res?.fallbackUrl) {
      link.href = res.fallbackUrl;
      link.hidden = false;
    } else {
      link.hidden = true;
    }
    box.hidden = false;
  }

  function updateAccessGate() {
    const gate = $("#auth-gate");
    if (!gate) return;
    const cloud = window.Cloud;
    const ready = cloud ? Boolean(cloud.isReady()) : !navigator.onLine;
    const user = cloud?.getUser?.() || null;
    const unlocked = isAccessUnlocked();
    const admin = Boolean(cloud?.isAdmin?.());

    if (unlocked) {
      document.body.classList.remove("gate-locked");
      gate.hidden = true;
      const mainEl = $("#main");
      if (mainEl) mainEl.inert = false;
      if (!appUnlockedOnce) {
        appUnlockedOnce = true;
        refreshCache().then(route);
      }
      return;
    }

    document.body.classList.add("gate-locked");
    gate.hidden = false;
    const mainEl = $("#main");
    if (mainEl) mainEl.inert = true;
    ["#modal-via", "#modal-confirm", "#modal-conta", "#modal-edit-user", "#modal-guia", "#modal-email"].forEach((sel) => {
      const dlg = $(sel);
      if (dlg?.open) dlg.close();
    });

    const boxLoading = $("#gate-loading");
    const boxLogin = $("#gate-login");
    const boxCad = $("#gate-cadastro");
    const boxBloq = $("#gate-bloqueado");
    const blocked = Boolean(cloud?.isBlocked?.());
    if (boxBloq) boxBloq.hidden = true;

    if (!ready) {
      if (boxLoading) boxLoading.hidden = false;
      if (boxLogin) boxLogin.hidden = true;
      if (boxCad) boxCad.hidden = true;
      return;
    }

    if (!user) {
      if (boxLoading) boxLoading.hidden = true;
      if (boxLogin) boxLogin.hidden = false;
      if (boxCad) boxCad.hidden = true;
      const offline = !navigator.onLine;
      if ($("#gate-offline-msg")) $("#gate-offline-msg").hidden = !offline;
      if ($("#gate-btn-google")) $("#gate-btn-google").disabled = offline;
      return;
    }

    if (blocked) {
      if (boxLoading) boxLoading.hidden = true;
      if (boxLogin) boxLogin.hidden = true;
      if (boxCad) boxCad.hidden = true;
      if (boxBloq) boxBloq.hidden = false;
      const prof = cloud?.getProfile?.();
      if ($("#gate-bloq-nome")) $("#gate-bloq-nome").textContent = prof?.nomeGuerra ? `${prof.posto} ${prof.nomeGuerra}` : (user.displayName || "Agente");
      if ($("#gate-bloq-email")) $("#gate-bloq-email").textContent = user.email || "";
      return;
    }

    // Autenticado, mas cadastro funcional ainda incompleto
    if (boxLoading) boxLoading.hidden = true;
    if (boxLogin) boxLogin.hidden = true;
    if (boxCad) boxCad.hidden = false;
    if ($("#gate-user-nome")) $("#gate-user-nome").textContent = user.displayName || "Conta autenticada";
    if ($("#gate-user-email")) $("#gate-user-email").textContent = user.email || "";
    const badge = $("#gate-role-badge");
    if (badge) {
      const master = Boolean(cloud?.isMasterAdmin?.());
      badge.textContent = master ? "Admin Mestre" : (admin ? "Administrador" : "Agente");
      badge.classList.toggle("admin", master || admin);
    }
    const localAg = JSON.parse(localStorage.getItem("bpa-agente") || "{}");
    if ($("#gatePosto") && !$("#gatePosto").value) $("#gatePosto").value = localAg.agentePosto || "Sd PM";
    if ($("#gateNome") && !$("#gateNome").value) $("#gateNome").value = localAg.agenteNome || "";
    if ($("#gateMatricula") && !$("#gateMatricula").value) $("#gateMatricula").value = localAg.agenteMatricula || "";
    if ($("#gateUnidade") && !$("#gateUnidade").value) $("#gateUnidade").value = localAg.unidade || "Batalhão de Polícia Ambiental";
  }

  function isCurrentUserAdmin() {
    const cloud = window.Cloud;
    const user = cloud?.getUser?.() || null;
    if (user) return Boolean(cloud?.isAdmin?.());
    const cached = cloud?.getCachedSession?.() || readFallbackCachedSession();
    return Boolean(cached?.isAdmin || cached?.isMasterAdmin);
  }

  function isCurrentUserMaster() {
    const cloud = window.Cloud;
    const user = cloud?.getUser?.() || null;
    if (user) return Boolean(cloud?.isMasterAdmin?.());
    const cached = cloud?.getCachedSession?.() || readFallbackCachedSession();
    return Boolean(cached?.isMasterAdmin);
  }

  function renderContaUI() {
    const cloud = window.Cloud;
    const user = cloud?.getUser?.() || null;
    const profile = cloud?.getProfile?.() || null;
    const cached = cloud?.getCachedSession?.() || readFallbackCachedSession();
    const offlineAgente = !user && cached ? cached : null;
    const master = isCurrentUserMaster();
    const admin = isCurrentUserAdmin();
    const btnConta = $("#btn-conta");
    const labelConta = $("#conta-label");

    if ($("#nav-admin-desktop")) $("#nav-admin-desktop").hidden = !admin;
    if ($("#nav-admin-mobile")) $("#nav-admin-mobile").hidden = !admin;
    $("#nav-bottom")?.classList.toggle("has-admin", admin);

    if (btnConta && labelConta) {
      btnConta.classList.toggle("signed-in", Boolean(user || offlineAgente));
      if (user) {
        labelConta.textContent = profile?.nomeGuerra
          ? `${profile.posto || ""} ${profile.nomeGuerra}`.trim()
          : (user.displayName ? user.displayName.split(" ")[0] : "Conta");
      } else if (offlineAgente) {
        labelConta.textContent = `${offlineAgente.posto || ""} ${offlineAgente.nomeGuerra}`.trim();
      } else {
        labelConta.textContent = "Entrar";
      }
    }

    const syncCard = $("#sync-conta-card");
    const syncTit = $("#sync-conta-titulo");
    const syncDesc = $("#sync-conta-desc");
    const btnSyncConta = $("#btn-sync-conta");
    if (syncCard && syncTit && syncDesc && btnSyncConta) {
      syncCard.classList.toggle("online-user", Boolean(user || offlineAgente));
      if (user) {
        const who = profile?.nomeGuerra
          ? `${profile.posto || ""} ${profile.nomeGuerra} (RE ${profile.matricula})`
          : (user.displayName || user.email);
        const roleTxt = master ? "Admin Mestre" : (admin ? "Administrador" : "Agente");
        syncTit.textContent = `Conectado (${roleTxt}): ${who}`;
        syncDesc.textContent = profile?.nomeGuerra
          ? `Conta ${user.email} · Sincronização na nuvem habilitada.`
          : `Conta ${user.email} · Complete seu cadastro funcional para vincular automaticamente seus autos.`;
        btnSyncConta.textContent = profile?.nomeGuerra ? "👤 Meu Cadastro" : "✎ Completar Cadastro";
      } else if (offlineAgente) {
        syncTit.textContent = `Modo campo (offline): ${offlineAgente.posto} ${offlineAgente.nomeGuerra} (RE ${offlineAgente.matricula})`;
        syncDesc.textContent = `Sessão verificada neste aparelho (${offlineAgente.email}). Conecte-se para sincronizar autos pendentes.`;
        btnSyncConta.textContent = "👤 Conta";
      } else {
        syncTit.textContent = "Conta do Agente não conectada";
        syncDesc.textContent = "Entre com sua conta Google para enviar e consultar os autos na nuvem. Sem internet, tudo permanece salvo neste aparelho.";
        btnSyncConta.textContent = "👤 Entrar / Cadastro";
      }
    }

    const boxDeslog = $("#conta-deslogado");
    const boxLog = $("#conta-logado");
    if (boxDeslog && boxLog) {
      boxDeslog.hidden = Boolean(user);
      boxLog.hidden = !user;
    }
    if (user) {
      const localAg = JSON.parse(localStorage.getItem("bpa-agente") || "{}");
      if ($("#conta-user-nome")) $("#conta-user-nome").textContent = profile?.nomeGuerra ? `${profile.posto} ${profile.nomeGuerra}` : (user.displayName || "Agente");
      if ($("#conta-user-email")) $("#conta-user-email").textContent = user.email;
      const badge = $("#conta-role-badge");
      if (badge) {
        badge.textContent = master ? "Admin Mestre" : (admin ? "Administrador" : "Agente");
        badge.classList.toggle("admin", admin);
      }
      if ($("#contaPosto")) $("#contaPosto").value = profile?.posto || localAg.agentePosto || "Sd PM";
      if ($("#contaNome")) $("#contaNome").value = profile?.nomeGuerra || localAg.agenteNome || "";
      if ($("#contaMatricula")) $("#contaMatricula").value = profile?.matricula || localAg.agenteMatricula || "";
      if ($("#contaUnidade")) $("#contaUnidade").value = profile?.unidade || localAg.unidade || "Batalhão de Polícia Ambiental";
      if ($("#admin-agentes-box")) $("#admin-agentes-box").hidden = !admin;
    } else if ($("#admin-agentes-box")) {
      $("#admin-agentes-box").hidden = true;
    }
  }

  function showAuthFallback(res) {
    const box = $("#auth-fallback");
    const msg = $("#auth-fallback-msg");
    const link = $("#auth-fallback-link");
    if (!box || !msg || !link) return;
    msg.textContent = res?.message || "Abra o aplicativo diretamente no navegador para entrar com Google.";
    if (res?.fallbackUrl) {
      link.href = res.fallbackUrl;
      link.hidden = false;
    } else {
      link.hidden = true;
    }
    box.hidden = false;
  }

  function abrirModalConta() {
    renderContaUI();
    if ($("#auth-fallback")) $("#auth-fallback").hidden = true;
    const dlg = $("#modal-conta");
    if (dlg && !dlg.open) dlg.showModal();
  }

  // ======================================================================
  // Painel de Administração (3 níveis: Admin Mestre > Admin > Agente)
  // ======================================================================
  let cacheAdminUsers = [];
  let cacheAdminInvites = [];

  async function renderAdmin() {
    const cloud = window.Cloud;
    const master = isCurrentUserMaster();
    const roleInfo = $("#admin-role-info");
    if (roleInfo) {
      roleInfo.textContent = master
        ? "Admin Mestre — você pode editar, bloquear, excluir usuários e adicionar/remover administradores."
        : "Administrador — você pode editar, bloquear e excluir agentes fiscalizadores.";
    }
    if ($("#admin-master-card")) $("#admin-master-card").hidden = !master;

    const listEl = $("#admin-users-list");
    if (!isOnline() || !cloud?.getUser?.()) {
      cacheAdminUsers = [];
      if (listEl) listEl.innerHTML = `<div class="vazio">Conecte-se à internet com sua conta de administrador para gerenciar os usuários.</div>`;
      return;
    }

    if (listEl) listEl.innerHTML = `<div class="vazio">Carregando usuários…</div>`;
    try {
      const [users, invites] = await Promise.all([
        cloud.listAgentes(),
        master ? cloud.listAdminInvites() : Promise.resolve([])
      ]);
      cacheAdminUsers = users || [];
      cacheAdminInvites = invites || [];

      $("#adm-kpi-total").textContent = cacheAdminUsers.length;
      $("#adm-kpi-ativos").textContent = cacheAdminUsers.filter((u) => u.ativo !== false).length;
      $("#adm-kpi-bloqueados").textContent = cacheAdminUsers.filter((u) => u.ativo === false).length;
      $("#adm-kpi-admins").textContent = cacheAdminUsers.filter((u) => u.perfil === "admin" || u.email === cloud.ADMIN_EMAIL).length;

      renderAdminInvites();
      filtrarUsuariosAdmin();
      await renderAdminTaloes();
    } catch (err) {
      if (listEl) listEl.innerHTML = `<div class="vazio">${esc(err.message || "Falha ao carregar usuários.")}</div>`;
    }
  }

  async function renderAdminTaloes() {
    const cloud = window.Cloud;
    const ano = anoAtualTalao();
    if ($("#adm-talao-ano")) $("#adm-talao-ano").textContent = ano;
    const listEl = $("#admin-taloes-list");
    if (!cloud?.getTaloesAdminOverview || !isOnline() || !cloud.getUser?.()) {
      if (listEl) listEl.innerHTML = `<div class="vazio">Conecte-se à internet com sua conta de administrador para gerenciar os talões.</div>`;
      return;
    }
    try {
      const { config, taloes } = await cloud.getTaloesAdminOverview(ano);
      const ult = Number(config?.ultimoAlocado) || 0;
      const tam = Number(config?.tamanhoPadrao) || TALAO_PADRAO_LOCAL;
      if ($("#adm-talao-ultimo")) $("#adm-talao-ultimo").textContent = ult ? fmtNumAuto(ano, ult) : "Nenhum";
      if ($("#adm-talao-prox")) $("#adm-talao-prox").textContent = fmtNumAuto(ano, ult + 1);
      if ($("#adm-talao-tam")) $("#adm-talao-tam").textContent = String(tam);
      if ($("#adm-talao-qtd")) $("#adm-talao-qtd").textContent = String((taloes || []).length);
      if ($("#adm-cfg-proximo")) {
        $("#adm-cfg-proximo").min = String(ult + 1);
        $("#adm-cfg-proximo").value = String(ult + 1);
      }
      if ($("#adm-cfg-tamanho")) $("#adm-cfg-tamanho").value = String(tam);
      if (listEl) {
        listEl.innerHTML = (taloes || []).length
          ? taloes.map((t) => renderTalaoRowHtml(t, { showAgente: true })).join("")
          : `<div class="vazio">Nenhum talão entregue em ${ano} ainda. O primeiro agente cadastrado receberá automaticamente ${fmtNumAuto(ano, ult + 1)} a ${fmtNumAuto(ano, ult + tam)}.</div>`;
      }
    } catch (err) {
      if (listEl) listEl.innerHTML = `<div class="vazio">${esc(err.message || "Falha ao carregar talões.")}</div>`;
    }
  }

  function renderAdminInvites() {
    const wrap = $("#admin-invites-wrap");
    const list = $("#admin-invites-list");
    if (!wrap || !list) return;
    if (!isCurrentUserMaster() || !cacheAdminInvites.length) {
      wrap.hidden = true;
      list.innerHTML = "";
      return;
    }
    wrap.hidden = false;
    list.innerHTML = cacheAdminInvites.map((inv) => `
      <div class="invite-row">
        <div>
          <strong>${esc(inv.email)}</strong>
          ${inv.nota ? `<br><small class="muted">${esc(inv.nota)}</small>` : ""}
        </div>
        <button type="button" class="btn btn-ghost btn-sm" data-adm-act="rm-invite" data-email="${esc(inv.email)}">Remover convite</button>
      </div>`).join("");
  }

  function filtrarUsuariosAdmin() {
    const listEl = $("#admin-users-list");
    if (!listEl) return;
    const q = norm($("#adm-busca")?.value || "");
    const f = $("#adm-filtro")?.value || "";
    const masterEmail = window.Cloud?.ADMIN_EMAIL || "junior19921020@gmail.com";
    const myUid = window.Cloud?.getUser?.()?.uid || "";
    const iAmMaster = isCurrentUserMaster();

    const filtered = cacheAdminUsers.filter((u) => {
      const isMasterUser = u.email === masterEmail;
      const isAdmUser = isMasterUser || u.perfil === "admin";
      if (f === "ativos" && u.ativo === false) return false;
      if (f === "bloqueados" && u.ativo !== false) return false;
      if (f === "admins" && !isAdmUser) return false;
      if (f === "agentes" && isAdmUser) return false;
      if (!q) return true;
      return norm([u.posto, u.nomeGuerra, u.matricula, u.unidade, u.email].join(" ")).includes(q);
    });

    if (!filtered.length) {
      listEl.innerHTML = `<div class="vazio">${cacheAdminUsers.length ? "Nenhum usuário corresponde ao filtro." : "Nenhum agente cadastrado ainda."}</div>`;
      return;
    }

    listEl.innerHTML = filtered.map((u) => {
      const isMasterUser = u.email === masterEmail;
      const isAdmUser = isMasterUser || u.perfil === "admin";
      const isSelf = u.uid === myUid;
      const ativo = u.ativo !== false;

      const canEdit = iAmMaster || (!isSelf && !isAdmUser && !isMasterUser);
      const canBlock = !isSelf && !isMasterUser && (iAmMaster || !isAdmUser);
      const canDelete = !isSelf && !isMasterUser && (iAmMaster || !isAdmUser);
      const canToggleAdmin = iAmMaster && !isSelf && !isMasterUser;

      const cardCls = ["user-card"];
      if (!ativo) cardCls.push("bloqueado");
      if (isMasterUser) cardCls.push("is-master");
      else if (isAdmUser) cardCls.push("is-admin");

      return `<article class="${cardCls.join(" ")}">
        <div>
          <div class="user-head">
            <span class="user-title">${esc(u.posto)} ${esc(u.nomeGuerra)}</span>
            <div class="user-badges">
              <span class="status ${isMasterUser ? "badge-master" : (isAdmUser ? "badge-admin" : "badge-agente")}">
                ${isMasterUser ? "Admin Mestre" : (isAdmUser ? "Administrador" : "Agente")}
              </span>
              <span class="status ${ativo ? "badge-ativo" : "badge-bloqueado"}">
                ${ativo ? "Ativo" : "Bloqueado"}
              </span>
              ${isSelf ? `<span class="status st-rascunho">Você</span>` : ""}
            </div>
          </div>
          <div class="user-meta" style="margin-top:.25rem;">
            <span>RE: <b>${esc(u.matricula)}</b></span>
            <span>${esc(u.unidade)}</span>
            <span>${esc(u.email)}</span>
          </div>
        </div>
        <div class="user-actions">
          ${ativo ? `<button type="button" class="btn btn-ghost btn-sm" data-adm-act="give-talao" data-uid="${esc(u.uid)}">📘 + Talão</button>` : ""}
          ${canEdit ? `<button type="button" class="btn btn-ghost btn-sm" data-adm-act="edit" data-uid="${esc(u.uid)}">✎ Editar</button>` : ""}
          ${canBlock ? `<button type="button" class="btn ${ativo ? "btn-ghost" : "btn-primary"} btn-sm" data-adm-act="${ativo ? "block" : "unblock"}" data-uid="${esc(u.uid)}">${ativo ? "🚫 Bloquear" : "✔ Desbloquear"}</button>` : ""}
          ${canToggleAdmin ? `<button type="button" class="btn btn-amber btn-sm" data-adm-act="${isAdmUser ? "demote" : "promote"}" data-uid="${esc(u.uid)}">${isAdmUser ? "⬇ Rebaixar" : "⭐ Tornar Admin"}</button>` : ""}
          ${canDelete ? `<button type="button" class="btn btn-ghost btn-sm" data-adm-act="delete" data-uid="${esc(u.uid)}">🗑 Excluir</button>` : ""}
          ${!canBlock && !canDelete && !canToggleAdmin && !iAmMaster && isAdmUser && !isSelf ? `<span class="user-note">Somente Admin Mestre altera admins</span>` : ""}
        </div>
      </article>`;
    }).join("");
  }

  function abrirModalEditarUsuario(u) {
    if (!u) return;
    $("#editUserUid").value = u.uid;
    $("#edit-user-email").textContent = u.email;
    $("#editUserPosto").value = u.posto || "Sd PM";
    $("#editUserNome").value = u.nomeGuerra || "";
    $("#editUserMatricula").value = u.matricula || "";
    $("#editUserUnidade").value = u.unidade || "Batalhão de Polícia Ambiental";
    $("#editUserAtivo").checked = u.ativo !== false;
    const isSelfMaster = u.uid === window.Cloud?.getUser?.()?.uid && isCurrentUserMaster();
    $("#editUserAtivo").disabled = isSelfMaster;
    const dlg = $("#modal-edit-user");
    if (dlg && !dlg.open) dlg.showModal();
  }

  $("#adm-busca")?.addEventListener("input", filtrarUsuariosAdmin);
  $("#adm-filtro")?.addEventListener("change", filtrarUsuariosAdmin);
  $("#btn-admin-refresh")?.addEventListener("click", renderAdmin);
  $("#btn-ir-admin")?.addEventListener("click", () => {
    $("#modal-conta")?.close();
    navigate("admin");
  });
  $("#btn-cancel-edit-user")?.addEventListener("click", () => $("#modal-edit-user")?.close());

  $("#form-edit-user")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const uidTarget = $("#editUserUid").value;
    const btn = $("#btn-save-edit-user");
    btn.disabled = true;
    try {
      await window.Cloud.updateAgenteByAdmin(uidTarget, {
        posto: $("#editUserPosto").value,
        nomeGuerra: $("#editUserNome").value,
        matricula: $("#editUserMatricula").value,
        unidade: $("#editUserUnidade").value,
        ativo: $("#editUserAtivo").checked
      });
      toast("Dados do agente atualizados.");
      $("#modal-edit-user")?.close();
      await renderAdmin();
    } catch (err) {
      toast(err.message || "Falha ao atualizar usuário.", true);
    } finally {
      btn.disabled = false;
    }
  });

  $("#form-add-admin")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!isCurrentUserMaster()) {
      toast("Somente o Admin Mestre pode adicionar administradores.", true);
      return;
    }
    const email = ($("#adm-invite-email").value || "").trim().toLowerCase();
    const nota = ($("#adm-invite-nota").value || "").trim();
    const btn = $("#btn-add-admin");
    btn.disabled = true;
    try {
      const existing = cacheAdminUsers.find((u) => String(u.email || "").toLowerCase() === email);
      if (existing) {
        if (existing.perfil === "admin" || email === window.Cloud.ADMIN_EMAIL) {
          toast("Este usuário já é Administrador.");
        } else {
          await window.Cloud.setAgentePerfil(existing.uid, "admin", existing.email);
          toast(`${existing.posto} ${existing.nomeGuerra} promovido a Administrador!`);
        }
      } else {
        await window.Cloud.addAdminInvite(email, nota);
        toast("Pré-autorização de Administrador registrada.");
      }
      $("#form-add-admin").reset();
      await renderAdmin();
    } catch (err) {
      toast(err.message || "Falha ao adicionar administrador.", true);
    } finally {
      btn.disabled = false;
    }
  });

  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-adm-act]");
    if (!b) return;
    const act = b.dataset.admAct;
    if (act === "rm-invite") {
      try {
        await window.Cloud.removeAdminInvite(b.dataset.email);
        toast("Pré-autorização removida.");
        await renderAdmin();
      } catch (err) {
        toast(err.message || "Falha ao remover convite.", true);
      }
      return;
    }

    const u = cacheAdminUsers.find((x) => x.uid === b.dataset.uid);
    if (!u) return;

    if (act === "edit") {
      abrirModalEditarUsuario(u);
    } else if (act === "give-talao") {
      try {
        b.disabled = true;
        const novo = await window.Cloud.allocateTalaoForAgente(u, anoAtualTalao());
        toast(`📘 Talão entregue para ${u.posto} ${u.nomeGuerra}: ${fmtNumAuto(novo.ano, novo.inicio)} a ${fmtNumAuto(novo.ano, novo.fim)}.`);
        await renderAdminTaloes();
      } catch (err) {
        toast(err.message || "Falha ao entregar talão.", true);
      } finally {
        b.disabled = false;
      }
    } else if (act === "block" || act === "unblock") {
      try {
        await window.Cloud.setAgenteAtivo(u.uid, act === "unblock");
        toast(act === "block" ? `${u.posto} ${u.nomeGuerra} bloqueado.` : `${u.posto} ${u.nomeGuerra} desbloqueado.`);
        await renderAdmin();
      } catch (err) {
        toast(err.message || "Falha ao alterar status.", true);
      }
    } else if (act === "promote" || act === "demote") {
      try {
        await window.Cloud.setAgentePerfil(u.uid, act === "promote" ? "admin" : "agente", u.email);
        toast(act === "promote" ? `${u.posto} ${u.nomeGuerra} agora é Administrador.` : `${u.posto} ${u.nomeGuerra} rebaixado para Agente.`);
        await renderAdmin();
      } catch (err) {
        toast(err.message || "Falha ao alterar perfil.", true);
      }
    } else if (act === "delete") {
      const dlg = $("#modal-confirm");
      const titleEl = $("#confirm-title");
      const prevTitle = titleEl.textContent;
      titleEl.textContent = "Excluir cadastro do usuário?";
      $("#confirm-msg").innerHTML = `O cadastro de <b>${esc(u.posto)} ${esc(u.nomeGuerra)}</b> (${esc(u.email)}) será removido da lista.<br><small class="muted">Dica: para impedir permanentemente que o policial volte a entrar, prefira <b>Bloquear</b>.</small>`;
      dlg.returnValue = "";
      dlg.showModal();
      dlg.addEventListener("close", async function h() {
        dlg.removeEventListener("close", h);
        titleEl.textContent = prevTitle;
        if (dlg.returnValue === "ok") {
          try {
            await window.Cloud.deleteAgente(u.uid, u.email);
            toast("Cadastro excluído.");
            await renderAdmin();
          } catch (err) {
            toast(err.message || "Falha ao excluir usuário.", true);
          }
        }
        dlg.returnValue = "";
      });
    }
  });

  $("#gate-btn-google")?.addEventListener("click", async () => {
    if (!navigator.onLine) {
      toast("Sem conexão com a internet. Conecte-se para entrar.", true);
      return;
    }
    if (!window.Cloud) {
      toast("Serviço de conta indisponível neste momento.", true);
      return;
    }
    const btn = $("#gate-btn-google");
    btn.disabled = true;
    if ($("#gate-auth-fallback")) $("#gate-auth-fallback").hidden = true;
    try {
      const res = await window.Cloud.signIn();
      if (res.ok) {
        updateAccessGate();
        toast(window.Cloud.isBlocked()
          ? "Este cadastro encontra-se bloqueado."
          : (res.registered ? "Acesso liberado!" : "Conta conectada — conclua seu cadastro funcional para acessar."));
      } else {
        showGateFallback(res);
        toast(res.message || "Não foi possível entrar.", true);
      }
    } finally {
      btn.disabled = !navigator.onLine;
    }
  });

  $("#form-gate-agente")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!window.Cloud?.getUser?.()) {
      toast("Entre com sua conta Google primeiro.", true);
      return;
    }
    const btn = $("#gate-btn-salvar");
    btn.disabled = true;
    try {
      const saved = await window.Cloud.saveProfile({
        posto: $("#gatePosto").value,
        nomeGuerra: $("#gateNome").value,
        matricula: $("#gateMatricula").value,
        unidade: $("#gateUnidade").value
      });
      const novoT = saved?._talaoResult?.novoTalao;
      if (novoT) {
        toast(`✔ Cadastro concluído! Talão entregue: ${fmtNumAuto(novoT.ano, novoT.inicio)} a ${fmtNumAuto(novoT.ano, novoT.fim)} (${novoT.tamanho} números).`);
      } else {
        toast("Cadastro concluído! Bem-vindo ao AI-e BPA.");
      }
      renderContaUI();
      updateAccessGate();
      renderTalaoBanner();
    } catch (err) {
      toast(err.message || "Falha ao concluir cadastro.", true);
    } finally {
      btn.disabled = false;
    }
  });

  const handleGateLogout = async () => {
    try {
      await window.Cloud?.signOut?.();
      $("#form-gate-agente")?.reset();
      appUnlockedOnce = false;
      toast("Sessão encerrada.");
      updateAccessGate();
    } catch (err) {
      toast("Erro ao sair: " + (err.message || err), true);
    }
  };
  $("#gate-btn-logout")?.addEventListener("click", handleGateLogout);
  $("#gate-btn-logout-bloq")?.addEventListener("click", handleGateLogout);

  $("#btn-conta")?.addEventListener("click", abrirModalConta);
  $("#btn-sync-conta")?.addEventListener("click", abrirModalConta);

  $("#btn-google-signin")?.addEventListener("click", async () => {
    if (!isOnline()) {
      toast("Sem conexão com a internet. Conecte-se para entrar na conta.", true);
      return;
    }
    if (!window.Cloud) {
      toast("Serviço de conta indisponível neste momento.", true);
      return;
    }
    const btn = $("#btn-google-signin");
    btn.disabled = true;
    if ($("#auth-fallback")) $("#auth-fallback").hidden = true;
    try {
      const res = await window.Cloud.signIn();
      if (res.ok) {
        toast("Sessão iniciada com sucesso.");
      } else {
        showAuthFallback(res);
        toast(res.message || "Não foi possível entrar.", true);
      }
    } finally {
      btn.disabled = false;
    }
  });

  $("#form-agente")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!window.Cloud?.getUser?.()) { toast("Entre com sua conta primeiro.", true); return; }
    const btn = $("#btn-salvar-agente");
    btn.disabled = true;
    try {
      const saved = await window.Cloud.saveProfile({
        posto: $("#contaPosto").value,
        nomeGuerra: $("#contaNome").value,
        matricula: $("#contaMatricula").value,
        unidade: $("#contaUnidade").value
      });
      if (saved && wiz.auto && currentRoute === "novo") {
        if (!F("agenteNome").value) F("agenteNome").value = saved.nomeGuerra;
        if (!F("agenteMatricula").value) F("agenteMatricula").value = saved.matricula;
        if (saved.posto) F("agentePosto").value = saved.posto;
      }
      toast("Cadastro funcional salvo na nuvem.");
      renderContaUI();
    } catch (err) {
      toast(err.message || "Falha ao salvar cadastro.", true);
    } finally {
      btn.disabled = false;
    }
  });

  $("#btn-logout")?.addEventListener("click", async () => {
    try {
      await window.Cloud?.signOut?.();
      toast("Você saiu da sua conta.");
      $("#modal-conta")?.close();
      appUnlockedOnce = false;
      updateAccessGate();
    } catch (err) {
      toast("Erro ao sair: " + (err.message || err), true);
    }
  });

  window.addEventListener("bpa:auth-changed", () => {
    renderContaUI();
    updateAccessGate();
    reconciliarTaloesComAutos();
    renderTalaoBanner();
    if (isAccessUnlocked() && currentRoute === "sync") renderSync();
    if (isAccessUnlocked() && currentRoute === "admin" && isCurrentUserAdmin()) renderAdmin();
  });

  window.addEventListener("bpa:taloes-changed", () => {
    reconciliarTaloesComAutos();
    renderTalaoBanner();
    if (currentRoute === "sync") renderSyncTalao();
    if (currentRoute === "novo" && wiz.auto) atualizarHintNumeroAuto(wiz.auto.numero);
  });

  $("#btn-talao-renovar")?.addEventListener("click", async () => {
    const btn = $("#btn-talao-renovar");
    if (btn) btn.disabled = true;
    try { await ensureTalaoIfNeeded(true, { feedback: true }); }
    finally { if (btn) btn.disabled = false; }
  });
  $("#btn-sync-talao-renovar")?.addEventListener("click", async () => {
    const btn = $("#btn-sync-talao-renovar");
    if (btn) btn.disabled = true;
    try { await ensureTalaoIfNeeded(true, { feedback: true }); }
    finally { if (btn) btn.disabled = false; }
  });
  $("#form-admin-talao-cfg")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("#btn-save-talao-cfg");
    if (btn) btn.disabled = true;
    try {
      const ano = anoAtualTalao();
      const prox = Number($("#adm-cfg-proximo")?.value);
      const tam = Number($("#adm-cfg-tamanho")?.value);
      const cfg = await window.Cloud.updateTaloesConfig(ano, { proximoNumero: prox, tamanhoPadrao: tam });
      toast(`Configuração de ${ano} salva! Próximo: ${fmtNumAuto(ano, cfg.ultimoAlocado + 1)} (${cfg.tamanhoPadrao} por talão).`);
      await renderAdminTaloes();
    } catch (err) {
      toast(err.message || "Falha ao salvar configuração de talões.", true);
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  // ======================================================================
  // Sincronização e exportação
  // ======================================================================
  async function renderSync() {
    renderContaUI();
    const autos = await refreshCache();
    reconciliarTaloesComAutos();
    renderTalaoBanner();
    renderSyncTalao();
    const pend = autos.filter((a) => a.status === "pendente");
    const ras = autos.filter((a) => a.status === "rascunho").length;
    const sinc = autos.filter((a) => a.status === "sincronizado").length;
    $("#sync-resumo").textContent = `${pend.length} pendente(s) · ${ras} rascunho(s) · ${sinc} sincronizado(s) · ${isOnline() ? "Conectado" : "Sem conexão (modo campo)"}`;
    $("#btn-sync-all").disabled = !pend.length;
    $("#sync-lista").innerHTML = pend.length ? pend.map((a) => cardAuto(a, { sync: true })).join("")
      : `<div class="vazio">Nenhum auto aguardando envio. ${ras ? `Há ${ras} rascunho(s) — finalize-os para enfileirar.` : ""}</div>`;
  }
  $("#btn-sync-all").addEventListener("click", async () => {
    await sincronizar(cacheAutos.filter((a) => a.status === "pendente").map((a) => a.id));
  });
  $("#btn-cloud-pull")?.addEventListener("click", () => baixarDaNuvem({ silencioso: false }));

  async function garantirLoginParaNuvem() {
    if (!window.Cloud) {
      toast("Serviço de nuvem indisponível offline.", true);
      return false;
    }
    if (window.Cloud.getUser()) return true;
    const res = await window.Cloud.signIn();
    if (res.ok) return true;
    abrirModalConta();
    showAuthFallback(res);
    toast(res.message || "Faça login com Google para continuar.", true);
    return false;
  }

  let sincronizando = false;
  async function sincronizar(ids) {
    if (!ids.length) return;
    if (!isOnline()) { toast("Sem conexão. Desative o modo campo ou aguarde sinal para sincronizar.", true); return; }
    if (sincronizando) return;
    const autenticado = await garantirLoginParaNuvem();
    if (!autenticado) return;

    sincronizando = true;
    let ok = 0;
    try {
      for (const id of ids) {
        const a = await DB.get(id);
        if (!a || a.status !== "pendente") continue;
        if (!isOnline()) { toast("Conexão perdida durante o envio.", true); break; }
        toast(`Enviando ${a.numero} para a nuvem…`);
        const res = await window.Cloud.uploadAuto(a);
        a.status = "sincronizado";
        a.sincronizadoEm = res.sincronizadoEm;
        a.protocolo = res.protocolo;
        a.ownerId = res.ownerId;
        a.fotosCount = res.fotosCount;
        a.cloudSynced = true;
        await DB.put(a);

        // Se o agente ainda não tem perfil na nuvem, cria automaticamente a partir do auto.
        if (!window.Cloud.getProfile() && a.f?.agenteNome && a.f?.agenteMatricula) {
          window.Cloud.saveProfile({
            posto: a.f.agentePosto || "Sd PM",
            nomeGuerra: a.f.agenteNome,
            matricula: a.f.agenteMatricula,
            unidade: a.f.unidade || "Batalhão de Polícia Ambiental"
          }).catch(() => {});
        }
        ok++;
      }
      if (ok) toast(`${ok} auto(s) sincronizado(s) na nuvem com sucesso.`);
    } catch (err) {
      toast("Erro na sincronização: " + (err.message || err), true);
    } finally {
      sincronizando = false;
      currentRoute === "sync" ? renderSync() : renderPainel();
    }
  }

  async function baixarDaNuvem({ silencioso = false } = {}) {
    if (!isOnline()) {
      if (!silencioso) toast("Sem conexão. Não é possível baixar autos da nuvem agora.", true);
      return;
    }
    const autenticado = await garantirLoginParaNuvem();
    if (!autenticado) return;
    const btn = $("#btn-cloud-pull");
    if (btn) btn.disabled = true;
    try {
      if (!silencioso) toast("Consultando autos na nuvem…");
      const remotos = await window.Cloud.pullAutos();
      let novos = 0;
      for (const r of remotos) {
        const local = await DB.get(r.id);
        if (local && (local.status === "rascunho" || local.status === "pendente")) continue;
        if (local?.fotos?.length && (!r.fotos || !r.fotos.length)) {
          r.fotos = local.fotos;
        }
        if (local?.docsAutuado?.length && (!r.docsAutuado || !r.docsAutuado.length)) {
          r.docsAutuado = local.docsAutuado;
        }
        await DB.put(r);
        if (!local) novos++;
      }
      await refreshCache();
      if (!silencioso) {
        toast(remotos.length ? `Nuvem atualizada: ${remotos.length} auto(s) (${novos} novo(s) neste aparelho).` : "Nenhum auto encontrado na nuvem para esta conta.");
      }
      currentRoute === "sync" ? renderSync() : renderPainel();
    } catch (err) {
      if (!silencioso) toast("Falha ao consultar nuvem: " + (err.message || err), true);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function baixar(nome, conteudo, tipo) {
    const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
    const a = Object.assign(document.createElement("a"), { href: url, download: nome });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");

  $("#btn-json").addEventListener("click", async () => {
    const autos = await DB.list();
    baixar(`bpa-autos-${stamp()}.json`, JSON.stringify({
      origem: "Batalhão de Polícia Ambiental — PMMA (AI-e)", exportadoEm: new Date().toISOString(), total: autos.length, autos
    }, null, 2), "application/json");
    toast(`${autos.length} auto(s) exportado(s) em JSON.`);
  });
  $("#btn-csv").addEventListener("click", async () => {
    const autos = await DB.list();
    const cols = [
      ["Número", (a) => a.numero], ["Status", (a) => a.status], ["Tipo", (a) => a.f.tipoDocumento],
      ["Data/Hora", (a) => a.f.dataHora], ["Município", (a) => a.f.municipio],
      ["Região", (a) => ({ ilha: "Grande Ilha", interior: "Interior" }[a.regiao] || "")],
      ["Bioma", (a) => a.f.bioma],
      ["Amazônia Legal", (a) => {
        const bm = a.biomaMeta;
        if (typeof bm?.amazoniaLegal === "boolean") return bm.amazoniaLegal ? "Sim (Oeste de 44° W)" : "Não (Leste de 44° W)";
        const lng = parseCoord(a.f.longitude);
        if (Number.isFinite(lng) && lng >= -180 && lng <= 180) return lng < -44.0 ? "Sim (Oeste de 44° W)" : "Não (Leste de 44° W)";
        return "";
      }],
      ["Latitude", (a) => a.f.latitude], ["Longitude", (a) => a.f.longitude],
      ["Referência", (a) => a.f.referencia], ["CAR", (a) => a.f.car],
      ["Área medida (m²)", (a) => a.areaMedida?.areaM2 ? Number(a.areaMedida.areaM2).toFixed(2).replace(".", ",") : ""],
      ["Área medida (ha)", (a) => a.areaMedida?.areaHa ? Number(a.areaMedida.areaHa).toFixed(4).replace(".", ",") : ""],
      ["Unidade de Conservação", (a) => (a.analiseAmbiental?.ucs || []).map((u) => `${u.nome} (${u.grupo || u.categoria})`).join(" | ")],
      ["Terra Indígena", (a) => (a.analiseAmbiental?.tis || []).map((t) => t.nome).join(" | ")],
      ["Tipo Pessoa", (a) => a.f.tipoPessoa], ["Autuado", (a) => a.f.nome], ["CPF/CNPJ", (a) => a.f.documento],
      ["Telefone", (a) => a.f.telefone], ["E-mail", (a) => a.f.email],
      ["Modo", (a) => a.f.modo], ["Enquadramento", (a) => artigoTexto(a)],
      ["Norma", (a) => normalizarEnquadramentos(a).map((e) => e.norma).filter(Boolean).join(" | ")],
      ["Lei vinculada (Fundamento)", (a) => normalizarEnquadramentos(a).map((e) => e.vinculoLei || e.base).filter(Boolean).join(" | ")],
      ["Valor (R$)", (a) => Number(a.total || 0).toFixed(2).replace(".", ",")],
      ["Memória de cálculo", (a) => {
        const enqs = normalizarEnquadramentos(a);
        return enqs.length > 1 ? enqs.map((e) => `${e.artigo}: ${e.memoria}`).join(" | ") : (a.memoria || enqs[0]?.memoria || "");
      }],
      ["Descrição", (a) => a.f.descricao],
      ["Apreensão", (a) => a.f.apreensaoAtivo ? "Sim" : "Não"],
      ["Bens apreendidos", (a) => a.f.apreensaoAtivo ? a.itens.map((i) => `${i.quantidade} ${i.unidade} ${i.descricao}`).join(" | ") : ""],
      ["Embargo", (a) => a.f.embargoAtivo ? "Sim" : "Não"], ["Área embargada (ha)", (a) => a.f.embargoAtivo ? a.f.embargoArea : ""],
      ["Fotos", (a) => a.fotos?.length || 0],
      ["Agente", (a) => `${a.f.agentePosto} ${a.f.agenteNome}`], ["Matrícula", (a) => a.f.agenteMatricula],
      ["Recusa assinatura", (a) => a.f.recusa ? "Sim" : "Não"],
      ["Sincronizado em", (a) => a.sincronizadoEm || ""], ["Protocolo", (a) => a.protocolo || ""]
    ];
    const cell = (v) => `"${String(v ?? "").replace(/"/g, '""').replace(/\r?\n/g, " ")}"`;
    const csv = [cols.map((c) => cell(c[0])).join(";"), ...autos.map((a) => cols.map((c) => cell(c[1](a))).join(";"))].join("\r\n");
    baixar(`bpa-autos-${stamp()}.csv`, "\uFEFF" + csv, "text/csv;charset=utf-8");
    toast(`${autos.length} auto(s) exportado(s) em CSV.`);
  });

  // ======================================================================
  // Via Oficial
  // ======================================================================
  function gerarVia(a, { modoVia = "autuado" } = {}) {
    const isAgentes = modoVia === "agentes";
    const f = a.f || {};
    const enqs = normalizarEnquadramentos(a);
    const prim = enqs[0] || null;
    const art = prim?.artigoId ? artigoById(prim.artigoId) : artigoById(a.artigoId);
    const manual = (prim?.modo || f.modo) === "municipal_manual";
    const pj = f.tipoPessoa === "PJ";
    const regiao = { ilha: "Grande Ilha de São Luís", interior: "Interior do Maranhão (Fora da Grande Ilha)" }[a.regiao] || "—";
    const ender = [f.logradouro, f.numeroEnd, f.bairro, f.cidadeEnd && `${f.cidadeEnd}/${f.ufEnd || ""}`, f.cep && `CEP ${f.cep}`].filter(Boolean).join(", ");
    const isAI = f.tipoDocumento === "Auto de Infração Ambiental";
    const prazo = addDiasUteis(f.dataHora || Date.now(), 10);
    const modoLabel = { federal: "Automático — Federal / Estadual (MA)", municipal_ilha: "Automático — Municipal (Grande Ilha)", municipal_manual: "Manual — Infração Municipal (Fora da Grande Ilha)" }[prim?.modo || f.modo];
    const D = (label, val, cls = "") => `<div class="${cls}"><small>${label}</small><span>${esc(val || "—")}</span></div>`;
    const totalItens = (a.itens || []).reduce((s, i) => s + (Number(i.valor) || 0), 0);

    const sec3Html = enqs.length > 1
      ? `<section class="doc-sec"><h3>3. Dispositivos Legais Infringidos (${enqs.length} artigos)</h3>
        <table class="doc-enq-table">
          <thead><tr><th>#</th><th>Artigo / Norma / Fundamento</th><th>Conduta / Memória de cálculo</th><th class="r">Subtotal</th></tr></thead>
          <tbody>
            ${enqs.map((e, idx) => {
              const vinc = e.vinculoLei || e.base || "";
              return `<tr>
              <td>${idx + 1}</td>
              <td><b>${esc(e.artigo)}</b><span class="doc-enq-sub">${esc(e.norma || "")}</span>${vinc && vinc !== e.norma ? `<span class="doc-enq-sub">Vínculo: ${esc(vinc)}</span>` : ""}</td>
              <td>${esc(e.resumo || e.titulo || "—")}${e.memoria ? `<span class="doc-enq-sub">Cálculo: ${esc(e.memoria)}</span>` : ""}</td>
              <td class="r"><b>${brl(e.total)}</b></td>
            </tr>`;
            }).join("")}
          </tbody>
        </table>
        <div class="doc-text"><b>Descrição circunstanciada:</b> ${esc(f.descricao || "—")}</div>
        <div class="doc-valor"><span>${isAI ? `VALOR TOTAL DA MULTA (${enqs.length} artigos)` : "VALOR DE REFERÊNCIA"}</span><b>${brl(a.total)}</b></div>
      </section>`
      : `<section class="doc-sec"><h3>3. Dispositivo Legal Infringido</h3>
        <div class="doc-grid">
          ${D("Modo de enquadramento", modoLabel, "s2")}
          ${manual ? D("Lei / Código municipal", prim?.norma || f.leiMunicipal, "s2") : D("Norma", prim?.norma || art?.norma, "s2")}
          ${manual ? D("Artigo / § / inciso", prim?.artigo || f.artigoManual, "s2") : D("Artigo", prim?.artigo || art?.artigo, "s2")}
          ${manual ? D("Tipo infracional", prim?.titulo || f.tipoManual, "s2") : D("Lei vinculada / Fundamento", prim?.vinculoLei || prim?.base || art?.base, "s2")}
          ${!manual && (prim?.resumo || art?.resumo) ? D("Conduta tipificada", prim?.resumo || art.resumo, "s4") : ""}
          ${!manual && art ? D("Faixa legal da multa", window.descreverFaixa(art.calc), "s4") : ""}
        </div>
        <div class="doc-text"><b>Descrição circunstanciada:</b> ${esc(f.descricao || "—")}</div>
        <div class="doc-text"><small>Memória de cálculo: ${esc(prim?.memoria || a.memoria || "—")}</small></div>
        <div class="doc-valor"><span>${isAI ? "VALOR TOTAL DA MULTA" : "VALOR DE REFERÊNCIA"}</span><b>${brl(a.total)}</b></div>
      </section>`;

    return `<article class="doc">
      ${a.status === "rascunho" ? `<div class="doc-watermark">RASCUNHO — DOCUMENTO SEM VALIDADE OFICIAL</div>` : ""}
      <header class="doc-head">
        <img class="doc-brasao" src="${BRASAO}" alt="Brasão do Batalhão de Polícia Ambiental" width="82" height="80">
        <div class="inst">
          <div>Estado do Maranhão · Secretaria de Estado da Segurança Pública</div>
          <div>Polícia Militar do Maranhão — PMMA</div>
          <strong>Batalhão de Polícia Ambiental</strong>
          <div>${isAgentes ? "Via dos Agentes / Processo (BPA) · Autuação Eletrônica em Campo (AI-e)" : "Via do Autuado · Autuação Eletrônica em Campo (AI-e)"}</div>
        </div>
        <div class="doc-head-spacer"></div>
      </header>

      <div class="doc-title"><h2>${esc(f.tipoDocumento)}</h2><span class="n">Nº ${esc(a.numero)}</span></div>

      <section class="doc-sec"><h3>1. Documento e Local da Ocorrência</h3>
        <div class="doc-grid">
          ${D("Data/hora da lavratura", fmtDataHora(f.dataHora))}${D("Unidade", f.unidade)}${D("UF", f.uf)}${D("Bioma", formatarBiomaDoc(f, a.biomaMeta))}
          ${D("Município", f.municipio, "s2")}${D("Região", regiao, "s2")}
          ${D("Latitude", f.latitude ? `${f.latitude} (${toDMS(f.latitude, true)})` : "")}${D("Longitude", f.longitude ? `${f.longitude} (${toDMS(f.longitude, false)})` : "")}
          ${D("Precisão GPS", f.gpsPrecisao ? `±${f.gpsPrecisao} m` : "Manual")}${D("CAR", f.car)}
          ${D("Endereço / referência", f.referencia, "s4")}
          ${a.areaMedida?.areaM2 > 0 ? (() => {
            const am = a.areaMedida;
            const verts = Array.isArray(am.vertices) ? am.vertices : [];
            const vTxt = verts.slice(0, 20).map((pt, i) => `V${i + 1}: ${toDMS(pt[0], true)} ${toDMS(pt[1], false)}`).join(" | ")
              + (verts.length > 20 ? ` (+${verts.length - 20} vértices)` : "");
            return `${D("Área medida no mapa", `${fmtM2(am.areaM2)} (${fmtHa(am.areaHa)})`, "s2")}`
              + `${D("Perímetro / vértices", `${fmtPerim(am.perimetroM)} · ${verts.length} vértice(s)`, "s2")}`
              + (verts.length >= 3 ? D("Vértices do polígono (GMS)", vTxt, "s4") : "");
          })() : ""}
          ${a.analiseAmbiental ? (() => {
            const aa = a.analiseAmbiental;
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
            return partes.length ? D("Sobreposição / Análise Ambiental", partes.join(" | "), "s4") : "";
          })() : ""}
        </div>
      </section>

      <section class="doc-sec"><h3>2. Identificação do Autuado</h3>
        <div class="doc-grid">
          ${D(pj ? "Razão social" : "Nome", f.nome, "s3")}${D(pj ? "CNPJ" : "CPF", f.documento)}
          ${D(pj ? "Inscrição estadual" : "RG", f.rgIe)}${D("Telefone", f.telefone)}${D("E-mail", f.email, "s2")}
          ${D("Endereço para notificação", ender, "s4")}
        </div>
      </section>

      ${sec3Html}

      ${isAI ? `<div class="doc-aviso"><b>PRAZO DE DEFESA — RITO ESTADUAL DO MARANHÃO:</b> o autuado poderá, no prazo de
        <b>10 (dez) dias úteis</b> contados da ciência desta autuação, apresentar defesa ou impugnação dirigida à autoridade
        ambiental competente, conforme a <b>IN SEMA nº 01/2024</b> e a <b>Lei Estadual nº 5.405/1992</b>. O não oferecimento
        de defesa no prazo implicará o prosseguimento do processo administrativo. <i>Data limite estimada: ${prazo.toLocaleDateString("pt-BR")}
        (desconsiderados feriados).</i></div>`
        : `<div class="doc-aviso"><b>${esc(f.tipoDocumento).toUpperCase()}:</b> o autuado fica ${f.tipoDocumento === "Termo de Notificação" ? "NOTIFICADO a apresentar documentação/regularizar a situação" : "ADVERTIDO quanto à irregularidade constatada"}
        no prazo de <b>10 (dez) dias úteis</b>, conforme a IN SEMA nº 01/2024 e a Lei Estadual nº 5.405/1992, sob pena de lavratura de auto de infração.</div>`}

      ${f.apreensaoAtivo ? `<section class="doc-sec"><h3>4. Termo de Apreensão / Depósito</h3>
        <table><thead><tr><th>#</th><th>Descrição</th><th class="r">Qtd.</th><th>Unid.</th><th class="r">Valor estimado</th></tr></thead>
        <tbody>${(a.itens || []).map((i, n) => `<tr><td>${n + 1}</td><td>${esc(i.descricao)}</td><td class="r">${esc(i.quantidade)}</td><td>${esc(i.unidade)}</td><td class="r">${i.valor !== "" ? brl(i.valor) : "—"}</td></tr>`).join("")}
        <tr><td colspan="4"><b>Total estimado</b></td><td class="r"><b>${brl(totalItens)}</b></td></tr></tbody></table>
        <div class="doc-text"><b>Fiel depositário / local:</b> ${esc(f.depositario || "—")}</div>
      </section>` : ""}

      ${f.embargoAtivo ? `<section class="doc-sec"><h3>${f.apreensaoAtivo ? "5" : "4"}. Termo de Embargo / Interdição</h3>
        <div class="doc-grid">${D("Área embargada", f.embargoArea ? `${Number(f.embargoArea).toLocaleString("pt-BR")} ha` : "")}${D("Área / atividade interditada", f.embargoDescricao, "s3")}</div>
        <div class="doc-text"><small>O descumprimento do embargo constitui infração prevista no art. 79 do Decreto nº 6.514/2008.</small></div>
      </section>` : ""}

      ${a.fotos?.length ? `<section class="doc-sec"><h3>Registro Fotográfico</h3>
        <div class="doc-fotos">${a.fotos.map((s, i) => `<img src="${esc(s)}" alt="Foto ${i + 1}">`).join("")}</div></section>` : ""}

      <section class="doc-sec"><h3>Assinaturas</h3>
        <div class="doc-sigs">
          <div class="doc-sig">${a.sig?.agente ? `<img src="${esc(a.sig.agente)}" alt="Assinatura do agente">` : `<div style="height:70px"></div>`}
            <div class="linha"><b>${esc(f.agentePosto)} ${esc(f.agenteNome)}</b><br>Matrícula/RE ${esc(f.agenteMatricula)} — Agente Autuador</div></div>
          <div class="doc-sig">${f.recusa ? `<div class="recusa">AUTUADO RECUSOU-SE A ASSINAR</div>`
            : a.sig?.autuado ? `<img src="${esc(a.sig.autuado)}" alt="Assinatura do autuado">` : `<div style="height:70px"></div>`}
            <div class="linha"><b>${esc(f.nome)}</b><br>Autuado — ${pj ? "CNPJ" : "CPF"} ${esc(f.documento)}</div></div>
          ${f.recusa ? `
          <div class="doc-sig"><div style="height:40px"></div><div class="linha"><b>${esc(f.test1Nome)}</b><br>Testemunha 1 — ${esc(f.test1Doc)}</div></div>
          <div class="doc-sig"><div style="height:40px"></div><div class="linha"><b>${esc(f.test2Nome)}</b><br>Testemunha 2 — ${esc(f.test2Doc)}</div></div>` : ""}
        </div>
      </section>

      <footer class="doc-foot">
        <span>Status: ${esc(statusLabel[a.status])}${a.protocolo ? ` · Protocolo ${esc(a.protocolo)} em ${esc(fmtDataHora(a.sincronizadoEm))}` : ""}</span>
        <span>Emitido em ${new Date().toLocaleString("pt-BR")} · AI-e BPA/PMMA</span>
      </footer>
      ${isAgentes ? ((a.docsAutuado || []).length ? `
      <section class="doc-sec doc-anexo-page">
        <h3>Anexo — Documentos do Autuado (Uso Interno / Processo BPA)</h3>
        <div class="doc-text"><small>Auto Nº ${esc(a.numero)} · Autuado: ${esc(f.nome || "—")} (${pj ? "CNPJ" : "CPF"} ${esc(f.documento || "—")})</small></div>
        <div class="doc-docs-grid">
          ${a.docsAutuado.map((d, i) => `
            <figure class="doc-doc-item">
              <img src="${esc(d.dataUrl)}" alt="${esc(d.tipo || `Documento ${i + 1}`)}">
              <figcaption><b>${i + 1}. ${esc(d.tipo || "Documento")}</b>${d.descricao ? ` — ${esc(d.descricao)}` : ""}</figcaption>
            </figure>`).join("")}
        </div>
      </section>` : `
      <section class="doc-sec doc-anexo-page">
        <h3>Anexo — Documentos do Autuado (Uso Interno / Processo BPA)</h3>
        <div class="doc-text"><small>Nenhum documento pessoal do autuado foi anexado na Etapa 2.</small></div>
      </section>`) : ""}
    </article>`;
  }

  let viaAtual = null;
  let viaModoAtual = "autuado";

  function renderViaAtual() {
    if (!viaAtual) return;
    const isAgentes = viaModoAtual === "agentes";
    $("#via-title").textContent = `${isAgentes ? "Via dos Agentes" : "Via do Autuado"} — ${viaAtual.numero}`;
    $$("#via-tabs [data-via-mode]").forEach((btn) => {
      btn.setAttribute("aria-selected", String(btn.dataset.viaMode === viaModoAtual));
    });
    const docsCount = (viaAtual.docsAutuado?.length || viaAtual.docsAutuadoCount || 0);
    const badge = $("#via-docs-badge");
    if (badge) {
      badge.textContent = `${docsCount} ${docsCount === 1 ? "anexo" : "anexos"}`;
      badge.hidden = docsCount === 0;
    }
    $("#via-conteudo").innerHTML = gerarVia(viaAtual, { modoVia: viaModoAtual });
  }

  function abrirVia(a) {
    if (!a) return;
    viaAtual = a;
    viaModoAtual = "autuado";
    renderViaAtual();
    const dlg = $("#modal-via");
    if (!dlg.open) dlg.showModal();

    if (a.cloudSynced && isOnline() && window.Cloud?.getUser?.()) {
      if (a.fotosCount > 0 && (!a.fotos || !a.fotos.length)) {
        window.Cloud.loadAutoFotos(a.id, a.ownerId).then(async (fotos) => {
          if (!fotos.length) return;
          a.fotos = fotos;
          await DB.put(a);
          if (viaAtual?.id === a.id && dlg.open) renderViaAtual();
        }).catch(() => {});
      }
      if (a.docsAutuadoCount > 0 && (!a.docsAutuado || !a.docsAutuado.length) && window.Cloud.loadAutoDocsAutuado) {
        window.Cloud.loadAutoDocsAutuado(a.id).then(async (docs) => {
          if (!docs.length) return;
          a.docsAutuado = docs;
          await DB.put(a);
          if (viaAtual?.id === a.id && dlg.open) renderViaAtual();
        }).catch(() => {});
      }
    }
  }

  $("#via-tabs")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-via-mode]");
    if (!btn || !viaAtual) return;
    viaModoAtual = btn.dataset.viaMode === "agentes" ? "agentes" : "autuado";
    renderViaAtual();
  });

  function gerarHtmlImprimivel(markup, numero) {
    const corpo = brasaoDataUrl ? markup.replaceAll(BRASAO, brasaoDataUrl) : markup;
    return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Via Oficial — ${esc(numero || "BPA")}</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    body { margin: 0; font-family: Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; background: #e5e7eb; color: #000; }
    .print-bar { position: sticky; top: 0; display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 10px 16px; background: #0f291e; color: #fff; border-bottom: 3px solid #d97706; }
    .print-bar button { background: #d97706; color: #fff; border: 0; border-radius: 8px; padding: 8px 14px; font-weight: 700; cursor: pointer; font-size: 14px; }
    .wrap { padding: 16px; }
    .doc { background: #fff; color: #000; max-width: 210mm; margin: 0 auto; padding: 14mm 12mm; font-size: 10.5pt; line-height: 1.35; box-shadow: 0 2px 12px rgba(0,0,0,.15); }
    .doc-head { display: grid; grid-template-columns: 86px 1fr 86px; align-items: center; gap: 12px; border-bottom: 3px double #0f291e; padding-bottom: 8px; }
    .doc-head img { width: 82px; height: 80px; object-fit: contain; display: block; }
    .doc-head .inst { text-align: center; }
    .doc-head .inst div { font-size: 8.5pt; text-transform: uppercase; letter-spacing: .04em; }
    .doc-head .inst strong { display: block; font-size: 12pt; color: #0f291e; text-transform: uppercase; }
    .doc-title { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin: 10px 0; padding: 6px 10px; background: #0f291e; color: #fff; }
    .doc-title h2 { margin: 0; font-size: 12pt; text-transform: uppercase; letter-spacing: .03em; }
    .doc-title .n { font-family: ui-monospace, Menlo, monospace; font-weight: 800; color: #fbbf24; font-size: 11pt; }
    .doc-sec { border: 1px solid #94a3a0; margin-bottom: 8px; break-inside: avoid; }
    .doc-sec h3 { margin: 0; padding: 3px 8px; background: #e6f2ec; border-bottom: 1px solid #94a3a0; font-size: 9pt; text-transform: uppercase; color: #0f291e; letter-spacing: .04em; }
    .doc-grid { display: grid; grid-template-columns: repeat(4, 1fr); }
    .doc-grid > div { padding: 4px 8px; border-right: 1px solid #d1d9d6; border-bottom: 1px solid #d1d9d6; min-width: 0; }
    .doc-grid .s2 { grid-column: span 2; } .doc-grid .s3 { grid-column: span 3; } .doc-grid .s4 { grid-column: span 4; }
    .doc-grid small { display: block; font-size: 7pt; color: #4b5563; text-transform: uppercase; letter-spacing: .03em; }
    .doc-grid span { font-weight: 600; word-break: break-word; }
    .doc-text { padding: 6px 8px; white-space: pre-wrap; }
    .doc-valor { display: flex; justify-content: space-between; align-items: center; padding: 6px 8px; background: #fef3c7; font-weight: 800; }
    .doc-valor b { font-size: 13pt; }
    .doc-aviso { border: 2px solid #d97706; background: #fffbeb; padding: 6px 8px; font-size: 9pt; margin-bottom: 8px; break-inside: avoid; }
    .doc table { width: 100%; border-collapse: collapse; font-size: 9pt; }
    .doc th, .doc td { border: 1px solid #d1d9d6; padding: 3px 6px; text-align: left; }
    .doc th { background: #f3f4f6; font-size: 7.5pt; text-transform: uppercase; }
    .doc td.r, .doc th.r { text-align: right; }
    .doc-enq-table { width: 100%; border-collapse: collapse; font-size: 8.5pt; }
    .doc-enq-table th, .doc-enq-table td { border: 1px solid #d1d9d6; padding: 4px 6px; text-align: left; vertical-align: top; }
    .doc-enq-table th { background: #f3f4f6; font-size: 7.2pt; text-transform: uppercase; color: #0f291e; }
    .doc-enq-table td.r, .doc-enq-table th.r { text-align: right; white-space: nowrap; }
    .doc-enq-sub { display: block; font-size: 7.5pt; color: #4b5563; margin-top: 2px; }
    .doc-fotos { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; padding: 6px 8px; }
    .doc-fotos img { width: 100%; aspect-ratio: 4/3; object-fit: cover; border: 1px solid #94a3a0; }
    .doc-anexo-page { margin-top: 12px; }
    .doc-docs-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; padding: 8px; }
    .doc-doc-item { margin: 0; padding: 6px; border: 1px solid #cbd5d1; border-radius: 4px; background: #fff; text-align: center; break-inside: avoid; }
    .doc-doc-item img { width: 100%; max-height: 240px; object-fit: contain; background: #f9fafb; display: block; }
    .doc-doc-item figcaption { margin-top: 5px; font-size: 8pt; color: #1f2937; line-height: 1.25; }
    .doc-sigs { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; padding: 8px; }
    .doc-sig { text-align: center; font-size: 8.5pt; }
    .doc-sig img { height: 70px; max-width: 100%; object-fit: contain; display: block; margin: 0 auto; }
    .doc-sig .linha { border-top: 1px solid #000; padding-top: 3px; margin-top: 2px; }
    .doc-sig .recusa { height: 70px; display: grid; place-items: center; font-weight: 800; color: #b91c1c; border: 1px dashed #b91c1c; }
    .doc-foot { margin-top: 8px; font-size: 7.5pt; color: #4b5563; display: flex; justify-content: space-between; gap: 8px; border-top: 1px solid #94a3a0; padding-top: 4px; }
    .doc-watermark { color: #b91c1c; font-weight: 800; text-align: center; border: 2px dashed #b91c1c; padding: 4px; margin-bottom: 8px; }
    @media print {
      @page { size: A4; margin: 8mm; }
      body { background: #fff; }
      .print-bar { display: none !important; }
      .wrap { padding: 0; }
      .doc { padding: 0; max-width: none; box-shadow: none; font-size: 9.5pt; }
      .doc-anexo-page { break-before: page; page-break-before: always; margin-top: 0; }
      .doc-docs-grid { grid-template-columns: repeat(2, 1fr) !important; }
      .doc-head img, .doc-title, .doc-sec h3, .doc-valor, .doc-aviso { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>
  <div class="print-bar">
    <strong>Via Oficial — ${esc(numero || "BPA")}</strong>
    <button type="button" onclick="window.print()">🖨 Imprimir / Salvar PDF</button>
  </div>
  <div class="wrap">${corpo}</div>
</body>
</html>`;
  }

  $("#btn-print").addEventListener("click", () => {
    const markup = $("#via-conteudo").innerHTML;
    $("#print-root").innerHTML = markup;
    let printStarted = false;
    const onBeforePrint = () => { printStarted = true; };
    window.addEventListener("beforeprint", onBeforePrint, { once: true });
    try {
      window.print();
    } catch {
      printStarted = false;
    }
    setTimeout(() => {
      window.removeEventListener("beforeprint", onBeforePrint);
      if (!printStarted) {
        const num = viaAtual?.numero || "bpa";
        baixar(`via-${viaModoAtual}-${num}.html`, gerarHtmlImprimivel(markup, num), "text/html;charset=utf-8");
        toast("Impressão bloqueada neste visualizador — Via salva em HTML pronta para imprimir/PDF.");
      }
    }, 300);
  });
  window.addEventListener("afterprint", () => { $("#print-root").innerHTML = ""; });

  // ======================================================================
  // Envio da Via Oficial por E-mail ao Autuado
  // ======================================================================
  function montarAssuntoEmail(a) {
    const tipo = a?.f?.tipoDocumento || "Auto de Infração Ambiental";
    return `Via Oficial — ${tipo} Nº ${a?.numero || ""} (BPA/PMMA)`;
  }

  function montarCorpoEmail(a) {
    const f = a?.f || {};
    const enqs = normalizarEnquadramentos(a);
    const isAI = (f.tipoDocumento || "Auto de Infração Ambiental") === "Auto de Infração Ambiental";
    const prazo = addDiasUteis(f.dataHora || Date.now(), 10).toLocaleDateString("pt-BR");
    const linhas = [
      "BATALHÃO DE POLÍCIA AMBIENTAL — PMMA (MARANHÃO)",
      `Documento: ${f.tipoDocumento || "Auto de Infração Ambiental"} Nº ${a?.numero || ""}`,
      `Data/Hora: ${fmtDataHora(f.dataHora)}`,
      `Local: ${f.municipio || "—"}/${f.uf || "MA"}${f.referencia ? ` — ${f.referencia}` : ""}`
    ];
    if (f.latitude && f.longitude) {
      linhas.push(`GPS: ${f.latitude}, ${f.longitude}`);
    }
    linhas.push(`Autuado: ${f.nome || "—"}${f.documento ? ` (${f.tipoPessoa === "PJ" ? "CNPJ" : "CPF"} ${f.documento})` : ""}`);
    linhas.push("");
    if (enqs.length > 1) {
      linhas.push(`Enquadramentos (${enqs.length} artigos):`);
      enqs.forEach((e, idx) => {
        linhas.push(`${idx + 1}. ${e.artigo}${e.norma ? ` (${e.norma})` : ""} — ${brl(e.total)}`);
      });
    } else if (enqs.length === 1) {
      const e = enqs[0];
      linhas.push(`Enquadramento: ${e.artigo}${e.norma ? ` — ${e.norma}` : ""}`);
    }
    linhas.push(`${isAI ? "Valor total da multa" : "Valor de referência"}: ${brl(a?.total || 0)}`);

    const termos = [];
    if (f.apreensaoAtivo) termos.push(`Apreensão (${(a?.itens || []).length} item(ns))`);
    if (f.embargoAtivo) termos.push(`Embargo${f.embargoArea ? ` (${Number(f.embargoArea).toLocaleString("pt-BR")} ha)` : ""}`);
    if (termos.length) linhas.push(`Termos vinculados: ${termos.join(" · ")}`);

    linhas.push("");
    linhas.push(`Prazo de defesa: 10 (dez) dias úteis a partir da ciência, conforme IN SEMA nº 01/2024 e Lei Estadual nº 5.405/1992 (estimativa: ${prazo}).`);
    linhas.push(`Agente autuador: ${f.agentePosto || ""} ${f.agenteNome || ""} (RE ${f.agenteMatricula || "—"})`.trim());
    if (a?.protocolo) linhas.push(`Protocolo: ${a.protocolo}`);
    linhas.push("");
    linhas.push("Obs.: A Via Oficial completa (com brasão, fotos e assinaturas) pode ser consultada no arquivo HTML/PDF em anexo.");

    const txt = linhas.join("\n");
    return txt.length > 1450 ? txt.slice(0, 1447) + "…" : txt;
  }

  function prepararAutoParaPdf(a, { incluirDocs = false } = {}) {
    const clone = structuredClone(a);
    clone.enquadramentos = structuredClone(normalizarEnquadramentos(a));
    if (!incluirDocs) clone.docsAutuado = [];
    return clone;
  }

  function mostrarStatusEmail(msg, isErr = false) {
    const box = $("#email-status");
    if (!box) return;
    if (!msg) {
      box.hidden = true;
      box.textContent = "";
      box.classList.remove("err");
      return;
    }
    box.textContent = msg;
    box.classList.toggle("err", isErr);
    box.hidden = false;
  }

  function abrirModalEmail(a) {
    if (!a) return;
    const destEl = $("#email-dest");
    const assuntoEl = $("#email-assunto");
    const corpoEl = $("#email-corpo");
    const avisoEl = $("#email-aviso");
    const pdfNameEl = $("#email-pdf-name");
    const sendBtn = $("#btn-email-send");
    const safeNum = String(a.numero || "bpa").replace(/[^A-Za-z0-9_-]/g, "") || "bpa";

    destEl.value = a.f?.email || "";
    destEl.classList.remove("invalid");
    assuntoEl.value = montarAssuntoEmail(a);
    corpoEl.value = montarCorpoEmail(a);
    if (pdfNameEl) pdfNameEl.textContent = `via-autuado-${safeNum}.pdf`;
    if (sendBtn) {
      sendBtn.disabled = false;
      sendBtn.textContent = "✉️ Enviar PDF agora";
    }

    if (!isOnline()) {
      avisoEl.textContent = "Você está offline. Conecte-se à internet para enviar o PDF por e-mail.";
      avisoEl.hidden = false;
    } else if (!a.f?.email) {
      avisoEl.textContent = "O e-mail do autuado não foi preenchido na Etapa 2. Digite o endereço abaixo para enviar.";
      avisoEl.hidden = false;
    } else {
      avisoEl.hidden = true;
    }

    if (a.ultimoEmailEnviado?.to && a.ultimoEmailEnviado?.sentAt) {
      mostrarStatusEmail(`Último envio: ${a.ultimoEmailEnviado.to} em ${fmtDataHora(a.ultimoEmailEnviado.sentAt)}.`);
    } else {
      mostrarStatusEmail("");
    }

    const dlg = $("#modal-email");
    if (dlg && !dlg.open) dlg.showModal();
    if (!destEl.value) destEl.focus();
  }

  async function validarESalvarEmailDest(a) {
    const destEl = $("#email-dest");
    const dest = destEl.value.trim();
    if (!dest || !destEl.checkValidity()) {
      destEl.classList.add("invalid");
      destEl.focus();
      mostrarStatusEmail("Informe um endereço de e-mail válido para o destinatário.", true);
      toast("Informe um endereço de e-mail válido para o autuado.", true);
      return null;
    }
    destEl.classList.remove("invalid");
    if (a && a.status !== "sincronizado") {
      if (!a.f) a.f = {};
      if (a.f.email !== dest) {
        a.f.email = dest;
        await DB.put(structuredClone(a));
        renderViaAtual();
        await refreshCache();
      }
    }
    return {
      dest,
      assunto: $("#email-assunto").value.trim() || montarAssuntoEmail(a),
      corpo: $("#email-corpo").value
    };
  }

  $("#email-dest")?.addEventListener("input", (e) => {
    e.target.classList.remove("invalid");
    mostrarStatusEmail("");
  });
  $("#btn-email-via")?.addEventListener("click", () => { if (viaAtual) abrirModalEmail(viaAtual); });

  $("#form-email-via")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!viaAtual) return;
    if (!isOnline()) {
      mostrarStatusEmail("Você está offline. Conecte-se à internet para enviar o PDF por e-mail.", true);
      toast("Sem internet para enviar o e-mail.", true);
      return;
    }
    const dados = await validarESalvarEmailDest(viaAtual);
    if (!dados) return;

    const sendBtn = $("#btn-email-send");
    mostrarStatusEmail("");
    if (sendBtn) { sendBtn.disabled = true; sendBtn.textContent = "⏳ Gerando e enviando PDF…"; }

    try {
      const token = await window.Cloud?.getIdToken?.();
      if (!token) {
        throw new Error("Entre com sua conta Google conectado à internet para enviar o PDF por e-mail.");
      }
      const resp = await fetch("/api/send-auto-email", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          to: dados.dest,
          subject: dados.assunto,
          message: dados.corpo,
          auto: prepararAutoParaPdf(viaAtual, { incluirDocs: false })
        })
      });
      const resJson = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(resJson?.error || "Falha ao enviar o PDF por e-mail.");
      }
      viaAtual.ultimoEmailEnviado = { to: resJson.to || dados.dest, sentAt: resJson.sentAt || new Date().toISOString() };
      try {
        const existe = await DB.get(viaAtual.id);
        if (existe) {
          existe.ultimoEmailEnviado = viaAtual.ultimoEmailEnviado;
          await DB.put(existe);
        }
      } catch { /* ignore */ }
      mostrarStatusEmail(`✔ PDF ${resJson.filename || "via-autuado.pdf"} enviado para ${resJson.to || dados.dest} em ${fmtDataHora(viaAtual.ultimoEmailEnviado.sentAt)}.`);
      toast(`PDF enviado com sucesso para ${resJson.to || dados.dest}!`);
    } catch (err) {
      const msg = err?.message || "Erro ao enviar o PDF por e-mail.";
      mostrarStatusEmail(msg, true);
      toast(msg, true);
    } finally {
      if (sendBtn) { sendBtn.disabled = false; sendBtn.textContent = "✉️ Enviar PDF agora"; }
    }
  });

  // Fallback de light-dismiss para navegadores sem suporte a closedby
  if (!("closedBy" in HTMLDialogElement.prototype)) {
    $$('dialog[closedby="any"]').forEach((dialog) => {
      dialog.addEventListener("click", (e) => {
        if (e.target !== dialog) return;
        const r = dialog.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
      });
    });
  }

  // ======================================================================
  // Exemplo demonstrativo
  // ======================================================================
  function assinaturaDemo(seed) {
    const c = document.createElement("canvas"); c.width = 600; c.height = 160;
    const x = c.getContext("2d");
    Object.assign(x, { lineWidth: 3, lineCap: "round", lineJoin: "round", strokeStyle: "#0b1f3a" });
    x.beginPath(); x.moveTo(60, 100);
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      x.lineTo(60 + t * 460, 95 + Math.sin(t * (10 + seed) + seed) * 28 * (1 - t * 0.5) - t * 12);
    }
    x.stroke();
    x.beginPath(); x.moveTo(80, 120); x.quadraticCurveTo(300, 135, 540, 110); x.stroke();
    return c.toDataURL("image/png");
  }
  function fotoDemo(titulo, cor) {
    const c = document.createElement("canvas"); c.width = 640; c.height = 480;
    const x = c.getContext("2d");
    const g = x.createLinearGradient(0, 0, 0, 480); g.addColorStop(0, cor); g.addColorStop(1, "#0f291e");
    x.fillStyle = g; x.fillRect(0, 0, 640, 480);
    x.fillStyle = "rgba(255,255,255,.9)"; x.font = "bold 34px Inter, Arial"; x.textAlign = "center";
    x.fillText(titulo, 320, 230);
    x.font = "20px Inter, Arial"; x.fillText("Foto demonstrativa — BPA/PMMA", 320, 270);
    return c.toDataURL("image/jpeg", 0.7);
  }

  $("#btn-demo").addEventListener("click", async () => {
    await refreshCache();
    const a = novoAuto({ demo: true });
    Object.assign(a.f, {
      tipoDocumento: "Auto de Infração Ambiental", bioma: "Amazônia", municipio: "Açailândia",
      latitude: "-4.947500", longitude: "-47.500400", gpsPrecisao: 6,
      referencia: "BR-010, km 1.380, pátio de serraria às margens da rodovia", car: "MA-2100055-0A1B2C3D4E5F",
      tipoPessoa: "PJ", nome: "Madeireira Exemplo Demonstrativo Ltda.", documento: "11.222.333/0001-81",
      rgIe: "12.345.678-9", telefone: "(99) 9 8123-4567", email: "contato@exemplo.com.br",
      cep: "65930-000", logradouro: "Rodovia BR-010", numeroEnd: "S/N", bairro: "Distrito Industrial", cidadeEnd: "Açailândia", ufEnd: "MA",
      modo: "federal", quantidade: "18.5", valorBase: "", acrescimo: "",
      descricao: "Durante fiscalização de rotina, a guarnição constatou que a empresa autuada mantinha em depósito, para fins comerciais, 18,5 m³ de madeira serrada da espécie Ipê (Handroanthus sp.) desacompanhada do Documento de Origem Florestal (DOF), contrariando o art. 47, §1º, do Decreto nº 6.514/2008, bem como utilizava 01 motosserra Stihl MS 382 sem licença/registro junto ao órgão ambiental competente (art. 57 do Decreto nº 6.514/2008).",
      apreensaoAtivo: true, depositario: "Pátio do Batalhão de Polícia Ambiental — Imperatriz/MA",
      embargoAtivo: true, embargoArea: "0.35", embargoDescricao: "Atividade de beneficiamento de madeira no pátio da serraria até regularização junto à SEMA",
      agentePosto: "2º Sgt PM", agenteNome: "SILVA", agenteMatricula: "123456", recusa: false
    });
    const enq1 = criarEnquadramentoDeArtigo(artigoById("D6514-A47"), { quantidade: 18.5 });
    const enq2 = criarEnquadramentoDeArtigo(artigoById("D6514-A57"), { quantidade: 1 });
    a.enquadramentos = [enq1, enq2];
    a.artigoId = enq1.artigoId;
    a.regiao = "interior";
    a.total = Math.round((enq1.total + enq2.total) * 100) / 100;
    a.memoria = "Soma de 2 artigos enquadrados";
    a.itens = [
      { descricao: "Madeira serrada — Ipê (Handroanthus sp.)", quantidade: "18.5", unidade: "m³", valor: "37000" },
      { descricao: "Motosserra Stihl MS 382 sem registro", quantidade: "1", unidade: "unidade", valor: "4500" }
    ];
    a.fotos = [fotoDemo("Madeira sem DOF", "#5b3a1a"), fotoDemo("Pátio da serraria", "#1d6b48")];
    a.docsAutuado = [
      { tipo: "CNH", descricao: "Responsável legal (frente)", dataUrl: fotoDemo("CNH — Demo", "#1e3a5f") },
      { tipo: "Cartão CNPJ", descricao: "Comprovante de inscrição PJ", dataUrl: fotoDemo("Cartão CNPJ — Demo", "#374151") }
    ];
    a.sig = { agente: assinaturaDemo(1), autuado: assinaturaDemo(3) };
    a.status = "pendente";
    await DB.put(a);
    toast(`Exemplo ${a.numero} carregado.`);
    renderPainel();
  });

  // ======================================================================
  // Inicialização
  // ======================================================================
  window.addEventListener("beforeunload", (e) => {
    if (currentRoute === "novo" && wiz.dirty) { e.preventDefault(); }
  });

  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloading = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (hadController && !reloading) {
        reloading = true;
        try { sessionStorage.setItem("bpa-skip-splash-once", "1"); } catch {}
        location.reload();
      }
    });
    navigator.serviceWorker.register("sw.js").then((reg) => {
      reg.update().catch(() => {});
    }).catch(() => {});
  }

  let deferredInstallPrompt = null;
  const btnInstallApp = $("#btn-install-app");
  if (btnInstallApp) {
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      btnInstallApp.hidden = false;
    });
    window.addEventListener("appinstalled", () => {
      deferredInstallPrompt = null;
      btnInstallApp.hidden = true;
      toast("Aplicativo AI-e BPA instalado!");
    });
    btnInstallApp.addEventListener("click", async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice.catch(() => null);
      deferredInstallPrompt = null;
      btnInstallApp.hidden = true;
    });
  }

  // Probe real discrete display transition support (Firefox parses allow-discrete without transitioning display)
  let supportsDisplayTransition;
  function canTransitionDisplay() {
    if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
    if (!window.CSS?.supports?.("transition-behavior", "allow-discrete") || !document.body) {
      return false;
    }
    const probe = document.createElement("div");
    probe.style.cssText = "transition: display 1s allow-discrete !important; display: block;";
    document.body.appendChild(probe);
    getComputedStyle(probe).display;
    probe.style.display = "none";
    supportsDisplayTransition = getComputedStyle(probe).display === "block";
    probe.remove();
    return supportsDisplayTransition;
  }

  function initSplash() {
    const splash = $("#app-splash");
    if (!splash) return;
    const statusEl = $("#splash-status");

    try {
      if (sessionStorage.getItem("bpa-skip-splash-once") === "1") {
        sessionStorage.removeItem("bpa-skip-splash-once");
        splash.hidden = true;
        splash.setAttribute("aria-hidden", "true");
        return;
      }
    } catch {}

    const prefersReducedMotion = Boolean(
      window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
    const timers = [];
    let dismissed = false;

    const onKeyDown = (e) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        dismissSplash();
      }
    };

    const cleanup = () => {
      while (timers.length) clearTimeout(timers.pop());
      document.removeEventListener("keydown", onKeyDown);
      splash.removeEventListener("click", dismissSplash);
    };

    async function dismissSplash() {
      if (dismissed) return;
      dismissed = true;
      cleanup();
      splash.setAttribute("aria-hidden", "true");

      if (canTransitionDisplay() && !prefersReducedMotion) {
        splash.hidden = true;
      } else {
        splash.setAttribute("data-closing", "");
      }

      const animations = typeof splash.getAnimations === "function" ? splash.getAnimations() : [];
      if (animations.length > 0 && !prefersReducedMotion) {
        await Promise.race([
          Promise.allSettled(animations.map((a) => a.finished)),
          new Promise((r) => setTimeout(r, 500))
        ]);
      } else if (prefersReducedMotion && animations.length > 0) {
        await Promise.race([
          Promise.allSettled(animations.map((a) => a.finished)),
          new Promise((r) => setTimeout(r, 150))
        ]);
      }

      splash.removeAttribute("data-closing");
      splash.hidden = true;
    }

    if (statusEl) {
      statusEl.textContent = "Inicializando sistema AI-e BPA…";
      if (!prefersReducedMotion) {
        timers.push(setTimeout(() => {
          if (!dismissed) statusEl.textContent = "Carregando base legal (82 artigos) e 217 municípios…";
        }, 1200));
        timers.push(setTimeout(() => {
          if (!dismissed) statusEl.textContent = "Verificando ambiente operacional offline…";
        }, 2500));
        timers.push(setTimeout(() => {
          if (!dismissed) statusEl.textContent = "Sistema pronto para operação em campo";
        }, 3450));
      }
    }

    splash.addEventListener("click", dismissSplash);
    document.addEventListener("keydown", onKeyDown);

    const autoDelay = prefersReducedMotion ? 900 : 4000;
    timers.push(setTimeout(dismissSplash, autoDelay));
    timers.push(setTimeout(() => {
      if (!splash.hidden) {
        cleanup();
        splash.setAttribute("aria-hidden", "true");
        splash.removeAttribute("data-closing");
        splash.hidden = true;
      }
    }, 5400));
  }

  initSplash();
  aplicarModoGuiado(localStorage.getItem(GUIA_KEY) !== "0");
  renderSituacoes();
  renderNet();
  renderContaUI();
  updateAccessGate();
  window.BiomasMA?.load?.().then((ds) => {
    if (!ds || !wiz.auto || biomaManual) return;
    const lat = parseCoord(F("latitude")?.value);
    const lng = parseCoord(F("longitude")?.value);
    if (isValidLatLng(lat, lng)) {
      aplicarBiomaAutomatico(lat, lng, F("municipio")?.value || "", { force: false, dirty: false });
    }
  });
  setTimeout(() => {
    if (!window.Cloud) {
      renderContaUI();
      updateAccessGate();
    }
  }, 5000);
})();
