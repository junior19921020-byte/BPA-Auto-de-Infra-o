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
    const n = Number(dec);
    if (!isFinite(n) || dec === "" || dec == null) return "";
    const hemi = isLat ? (n < 0 ? "S" : "N") : (n < 0 ? "W" : "E");
    const a = Math.abs(n), g = Math.floor(a), mf = (a - g) * 60, m = Math.floor(mf), s = ((mf - m) * 60).toFixed(1);
    return `${g}°${String(m).padStart(2, "0")}'${String(s).padStart(4, "0")}" ${hemi}`;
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
  window.addEventListener("online", () => { renderNet(); updateAccessGate(); });
  window.addEventListener("offline", () => { renderNet(); updateAccessGate(); });

  // ======================================================================
  // Numeração automática PMA-AAAA-XXXXXX
  // ======================================================================
  let cacheAutos = [];
  function proximoNumero() {
    const ano = new Date().getFullYear();
    const key = `bpa-seq-${ano}`;
    const prefix = `PMA-${ano}-`;
    const maxExist = cacheAutos.filter((a) => a.numero?.startsWith(prefix))
      .reduce((m, a) => Math.max(m, parseInt(a.numero.slice(prefix.length), 10) || 0), 0);
    const n = Math.max(parseInt(localStorage.getItem(key) || "0", 10), maxExist) + 1;
    localStorage.setItem(key, String(n));
    return prefix + String(n).padStart(6, "0");
  }

  // ======================================================================
  // Modelo
  // ======================================================================
  function novoAuto() {
    const agente = JSON.parse(localStorage.getItem("bpa-agente") || "{}");
    const numero = proximoNumero();
    return {
      id: uid(), numero, status: "rascunho", criadoEm: new Date().toISOString(),
      f: {
        tipoDocumento: "Auto de Infração Ambiental", numero, dataHora: nowLocalInput(),
        unidade: "Batalhão de Polícia Ambiental", uf: "MA", bioma: "Amazônia",
        tipoPessoa: "PF", ufEnd: "MA", modo: "federal", quantidade: 1,
        agentePosto: agente.agentePosto || "Sd PM", agenteNome: agente.agenteNome || "", agenteMatricula: agente.agenteMatricula || ""
      },
      artigoId: null, itens: [], fotos: [], sig: { agente: null, autuado: null },
      total: 0, memoria: "", regiao: ""
    };
  }
  const artigoById = (id) => window.LEGISLACAO.find((a) => a.id === id);

  // ======================================================================
  // Roteamento
  // ======================================================================
  let currentRoute = "painel";
  const wiz = { auto: null, step: 1, dirty: false, pendingArtigo: null };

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
        if (reaproveitar) { wiz.auto.f.dataHora = nowLocalInput(); wiz.auto.artigoId = null; abrirAssistente(wiz.auto); }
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
    if (a.f?.modo === "municipal_manual") return `${a.f.artigoManual || ""} — ${a.f.leiMunicipal || ""}`;
    const art = artigoById(a.artigoId);
    if (!art) return "";
    return norm(art.artigo) === norm(art.titulo) ? art.artigo : `${art.artigo} — ${art.titulo}`;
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
    $("#kpi-total").textContent = autos.length;
    $("#kpi-pend").textContent = autos.filter((a) => a.status === "pendente").length;
    $("#kpi-termos").textContent = autos.reduce((n, a) => n + (a.f?.apreensaoAtivo ? 1 : 0) + (a.f?.embargoAtivo ? 1 : 0), 0);
    $("#kpi-valor").textContent = brl(autos.filter((a) => a.status !== "rascunho").reduce((s, a) => s + (Number(a.total) || 0), 0));
    filtrarLista();
  }

  function filtrarLista() {
    const q = norm($("#f-busca").value), st = $("#f-status").value;
    const list = cacheAutos.filter((a) => (!st || a.status === st) &&
      (!q || norm([a.numero, a.f?.nome, a.f?.municipio, artigoTexto(a), a.f?.documento].join(" ")).includes(q)));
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

  function abrirAssistente(auto) {
    wiz.auto = auto;
    wiz.dirty = false;
    escreverForm(auto.f);
    $("#wiz-title").textContent = auto.criadoEm && cacheAutos.some((a) => a.id === auto.id) ? "Editar Auto" : "Lavrar Novo Auto";
    $("#wiz-numero").textContent = auto.numero;
    $("#wiz-status-label").textContent = statusLabel[auto.status] || "Novo";
    $$(".invalid", form).forEach((el) => el.classList.remove("invalid"));
    atualizarRegiao(); atualizarPessoa(); validarDocumento(false);
    atualizarModo(false);
    renderItens(); renderFotos();
    toggleTermos();
    sigs.agente.set(auto.sig?.agente || null);
    sigs.autuado.set(auto.sig?.autuado || null);
    $("#gps-info").textContent = auto.f.gpsPrecisao ? `Precisão ±${auto.f.gpsPrecisao} m` : "";
    mostrarAlertaGps("");
    atualizarLinkMapa();

    if (wiz.pendingArtigo) {
      const art = artigoById(wiz.pendingArtigo);
      wiz.pendingArtigo = null;
      if (art) {
        if (art.esfera === "municipal" && !F("municipio").value) { F("municipio").value = "São Luís"; atualizarRegiao(); }
        F("modo").value = art.esfera === "municipal" ? "municipal_ilha" : "federal";
        atualizarModo(false);
        selecionarArtigo(art.id);
        wiz.dirty = true;
        irEtapa(3);
        toast(`${art.artigo} pré-selecionado.`);
        return;
      }
    }
    irEtapa(1);
  }

  function irEtapa(n) {
    wiz.step = n;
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
    if (erros.length) { toast(erros[0], true); return; }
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

  function parseCoord(v) {
    const s = String(v ?? "").trim().replace(",", ".");
    if (!s) return NaN;
    return Number(s);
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
    if (!link) return;
    const lat = parseCoord(F("latitude").value);
    const lng = parseCoord(F("longitude").value);
    if (isFinite(lat) && isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      link.href = `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
      link.hidden = false;
    } else {
      link.hidden = true;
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
      mostrarAlertaGps("Coordenadas capturadas em modo offline. Selecione o município manualmente (a identificação automática de endereço requer internet).");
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
      mostrarAlertaGps("Sem resposta do serviço de endereço. As coordenadas foram mantidas — selecione o município manualmente.", true);
    }
  }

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
      wiz.auto.f.gpsPrecisao = Math.round(accuracy);
      info.textContent = `Precisão ±${Math.round(accuracy)} m · ${toDMS(latitude, true)} ${toDMS(longitude, false)}`;
      atualizarLinkMapa();
      wiz.dirty = true;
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
    const lat = parseCoord(F("latitude").value);
    const lng = parseCoord(F("longitude").value);
    if (!isFinite(lat) || !isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      mostrarAlertaGps("Informe latitude (-90 a 90) e longitude (-180 a 180) válidas antes de identificar o local.", true);
      return;
    }
    F("latitude").value = lat.toFixed(6);
    F("longitude").value = lng.toFixed(6);
    F("latitude").classList.remove("invalid");
    F("longitude").classList.remove("invalid");
    $("#gps-info").textContent = `${toDMS(lat, true)} ${toDMS(lng, false)}`;
    atualizarLinkMapa();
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

  // ---------- Etapa 3: enquadramento ----------
  function atualizarModo(resetArtigo) {
    const modo = F("modo").value;
    const manual = modo === "municipal_manual";
    $("#painel-auto").hidden = manual;
    $("#painel-manual").hidden = !manual;
    if (resetArtigo && wiz.auto) {
      const art = artigoById(wiz.auto.artigoId);
      const esferaOk = art && ((modo === "federal" && art.esfera === "federal") || (modo === "municipal_ilha" && art.esfera === "municipal"));
      if (!esferaOk) wiz.auto.artigoId = null;
    }
    F("valorBase").classList.remove("invalid");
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
    wiz.auto.artigoId = id;
    const art = artigoById(id);
    F("valorBase").value = art?.calc.min ?? "";
    F("acrescimo").value = art?.calc.acrescimo ?? "";
    if (!F("quantidade").value) F("quantidade").value = 1;
    renderArtigos();
    configurarCalc();
    recalcular();
  }

  function configurarCalc() {
    const modo = F("modo").value;
    const art = modo !== "municipal_manual" ? artigoById(wiz.auto?.artigoId) : null;
    $("#calc-box").hidden = !art;
    if (!art) return;
    const c = art.calc;
    $("#calc-artigo").textContent = `${art.artigo} — ${art.titulo}`;
    $("#calc-faixa").textContent = `${art.norma} · Multa: ${window.descreverFaixa(c)}`;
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
  }

  function recalcular() {
    if (!wiz.auto) return;
    const modo = F("modo").value;
    let total = 0, memoria = "";
    if (modo === "municipal_manual") {
      total = Number(F("valorManual").value) || 0;
      memoria = total ? `Valor arbitrado pelo agente conforme ${F("leiMunicipal").value || "lei municipal"}` : "";
    } else {
      const art = artigoById(wiz.auto.artigoId);
      if (art) {
        const vb = F("valorBase");
        const vbNum = Number(vb.value);
        vb.classList.toggle("invalid", vb.value !== "" && art.calc.min != null && (vbNum < art.calc.min || vbNum > art.calc.max));
        ({ total, memoria } = window.calcularMulta(art.calc, {
          quantidade: F("quantidade").value, valorBase: vb.value, acrescimo: F("acrescimo").value
        }));
      }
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
    if (n === "municipio") atualizarRegiao();
    else if (n === "documento") validarDocumento(true);
    else if (n === "telefone") e.target.value = maskTel(e.target.value);
    else if (n === "cep") e.target.value = maskCEP(e.target.value);
    else if (n === "latitude" || n === "longitude") atualizarLinkMapa();
    else if (["quantidade", "valorBase", "acrescimo", "valorManual", "leiMunicipal"].includes(n)) recalcular();
  });
  form.addEventListener("change", (e) => {
    const n = e.target.name;
    if (n === "tipoPessoa") { atualizarPessoa(); validarDocumento(true); }
    else if (n === "modo") atualizarModo(true);
    else if (["apreensaoAtivo", "embargoAtivo", "recusa"].includes(n)) toggleTermos();
    else if (n === "latitude" || n === "longitude") {
      const c = parseCoord(e.target.value);
      if (isFinite(c)) e.target.value = c.toFixed(6);
      atualizarLinkMapa();
    } else if (n === "municipio") {
      const r = atualizarRegiao();
      if (r.valido) e.target.value = r.nome; // normaliza grafia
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
      const lat = parseCoord(f.latitude), lon = parseCoord(f.longitude);
      marcar("latitude", f.latitude && (!isFinite(lat) || lat < -90 || lat > 90), "Latitude inválida.", erros);
      marcar("longitude", f.longitude && (!isFinite(lon) || lon < -180 || lon > 180), "Longitude inválida.", erros);
    } else if (n === 2) {
      marcar("nome", !f.nome.trim(), f.tipoPessoa === "PJ" ? "Informe a razão social." : "Informe o nome do autuado.", erros);
      marcar("documento", !validarDocumento(false), f.tipoPessoa === "PJ" ? "Informe um CNPJ válido." : "Informe um CPF válido.", erros);
      marcar("email", f.email && !F("email").checkValidity(), "E-mail inválido.", erros);
    } else if (n === 3) {
      if (f.modo === "municipal_manual") {
        marcar("leiMunicipal", !f.leiMunicipal.trim(), "Informe a lei/código municipal.", erros);
        marcar("artigoManual", !f.artigoManual.trim(), "Informe o artigo/parágrafo/inciso.", erros);
      } else if (!wiz.auto.artigoId) erros.push("Selecione o artigo de enquadramento.");
      if (f.tipoDocumento === "Auto de Infração Ambiental" && !(wiz.auto.total > 0)) erros.push("O valor da multa deve ser maior que zero.");
      if (f.modo !== "municipal_manual" && !$('[data-calc="valorBase"]').hidden && F("valorBase").classList.contains("invalid")) erros.push("Valor base fora da faixa legal do artigo.");
      marcar("descricao", f.descricao.trim().length < 20, "Descreva a conduta de forma circunstanciada (mín. 20 caracteres).", erros);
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
    const a = wiz.auto;
    a.f = { ...a.f, ...lerForm() };
    delete a.f.artigoSel;
    a.sig = { agente: sigs.agente.data, autuado: F("recusa").checked ? null : sigs.autuado.data };
    a.regiao = detectaRegiao(a.f.municipio).codigo;
    if (a.f.modo === "municipal_manual") a.artigoId = null;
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
    wiz.dirty = false;
    await refreshCache();
    $("#wiz-status-label").textContent = statusLabel[status];
    if (!silencioso) toast(status === "rascunho" ? `Rascunho ${a.numero} salvo no dispositivo.` : `Auto ${a.numero} finalizado.`);
    return a;
  }
  async function finalizar() {
    for (const n of [1, 2, 3, 4]) {
      const erros = validarEtapa(n);
      if (erros.length) { irEtapa(n); toast(`Etapa ${n}: ${erros[0]}`, true); return; }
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
  function renderLegislacao() {
    $("#leg-chips").innerHTML = ["", ...window.CATEGORIAS].map((c) =>
      `<button type="button" class="chip" data-cat="${esc(c)}" aria-pressed="${legCat === c}">${c || "Todas"}</button>`).join("");
    const q = norm($("#leg-busca").value);
    const list = window.LEGISLACAO.filter((a) => (!legCat || a.categoria === legCat) &&
      (!q || norm([a.artigo, a.titulo, a.resumo, a.palavras, a.norma].join(" ")).includes(q)));
    $("#leg-lista").innerHTML = list.length ? list.map((a) => `
      <article class="leg-card ${a.esfera === "municipal" ? "municipal" : ""}">
        <div><span class="tag">${esc(a.categoria)}</span><small class="muted">${esc(a.norma)}</small></div>
        <h3>${esc(a.artigo)} — ${esc(a.titulo)}</h3>
        <p>${esc(a.resumo)}</p>
        <p class="muted"><small>Fundamento: ${esc(a.base)}</small></p>
        <span class="leg-faixa">Multa: ${esc(window.descreverFaixa(a.calc))}</span>
        ${a.calc.nota ? `<p class="nota">${esc(a.calc.nota)}</p>` : ""}
        <div><button type="button" class="btn btn-primary btn-sm" data-aplicar="${a.id}">Aplicar em Novo Auto →</button></div>
      </article>`).join("") : `<div class="vazio">Nenhum dispositivo encontrado.</div>`;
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
    ["#modal-via", "#modal-confirm", "#modal-conta", "#modal-edit-user"].forEach((sel) => {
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
    } catch (err) {
      if (listEl) listEl.innerHTML = `<div class="vazio">${esc(err.message || "Falha ao carregar usuários.")}</div>`;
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
      await window.Cloud.saveProfile({
        posto: $("#gatePosto").value,
        nomeGuerra: $("#gateNome").value,
        matricula: $("#gateMatricula").value,
        unidade: $("#gateUnidade").value
      });
      toast("Cadastro concluído! Bem-vindo ao AI-e BPA.");
      renderContaUI();
      updateAccessGate();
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
    if (isAccessUnlocked() && currentRoute === "sync") renderSync();
    if (isAccessUnlocked() && currentRoute === "admin" && isCurrentUserAdmin()) renderAdmin();
  });

  // ======================================================================
  // Sincronização e exportação
  // ======================================================================
  async function renderSync() {
    renderContaUI();
    const autos = await refreshCache();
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
      ["Bioma", (a) => a.f.bioma], ["Latitude", (a) => a.f.latitude], ["Longitude", (a) => a.f.longitude],
      ["Referência", (a) => a.f.referencia], ["CAR", (a) => a.f.car],
      ["Tipo Pessoa", (a) => a.f.tipoPessoa], ["Autuado", (a) => a.f.nome], ["CPF/CNPJ", (a) => a.f.documento],
      ["Telefone", (a) => a.f.telefone], ["E-mail", (a) => a.f.email],
      ["Modo", (a) => a.f.modo], ["Enquadramento", (a) => artigoTexto(a)],
      ["Norma", (a) => a.f.modo === "municipal_manual" ? a.f.leiMunicipal : artigoById(a.artigoId)?.norma],
      ["Valor (R$)", (a) => Number(a.total || 0).toFixed(2).replace(".", ",")], ["Memória de cálculo", (a) => a.memoria],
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
  function gerarVia(a) {
    const f = a.f || {};
    const art = artigoById(a.artigoId);
    const manual = f.modo === "municipal_manual";
    const pj = f.tipoPessoa === "PJ";
    const regiao = { ilha: "Grande Ilha de São Luís", interior: "Interior do Maranhão (Fora da Grande Ilha)" }[a.regiao] || "—";
    const ender = [f.logradouro, f.numeroEnd, f.bairro, f.cidadeEnd && `${f.cidadeEnd}/${f.ufEnd || ""}`, f.cep && `CEP ${f.cep}`].filter(Boolean).join(", ");
    const isAI = f.tipoDocumento === "Auto de Infração Ambiental";
    const prazo = addDiasUteis(f.dataHora || Date.now(), 10);
    const modoLabel = { federal: "Automático — Federal / Estadual (MA)", municipal_ilha: "Automático — Municipal (Grande Ilha)", municipal_manual: "Manual — Infração Municipal (Fora da Grande Ilha)" }[f.modo];
    const D = (label, val, cls = "") => `<div class="${cls}"><small>${label}</small><span>${esc(val || "—")}</span></div>`;
    const totalItens = (a.itens || []).reduce((s, i) => s + (Number(i.valor) || 0), 0);

    return `<article class="doc">
      ${a.status === "rascunho" ? `<div class="doc-watermark">RASCUNHO — DOCUMENTO SEM VALIDADE OFICIAL</div>` : ""}
      <header class="doc-head">
        <img class="doc-brasao" src="${BRASAO}" alt="Brasão do Batalhão de Polícia Ambiental" width="82" height="80">
        <div class="inst">
          <div>Estado do Maranhão · Secretaria de Estado da Segurança Pública</div>
          <div>Polícia Militar do Maranhão — PMMA</div>
          <strong>Batalhão de Polícia Ambiental</strong>
          <div>Via Oficial · Autuação Eletrônica em Campo (AI-e)</div>
        </div>
        <div class="doc-head-spacer"></div>
      </header>

      <div class="doc-title"><h2>${esc(f.tipoDocumento)}</h2><span class="n">Nº ${esc(a.numero)}</span></div>

      <section class="doc-sec"><h3>1. Documento e Local da Ocorrência</h3>
        <div class="doc-grid">
          ${D("Data/hora da lavratura", fmtDataHora(f.dataHora))}${D("Unidade", f.unidade)}${D("UF", f.uf)}${D("Bioma", f.bioma)}
          ${D("Município", f.municipio, "s2")}${D("Região", regiao, "s2")}
          ${D("Latitude", f.latitude ? `${f.latitude} (${toDMS(f.latitude, true)})` : "")}${D("Longitude", f.longitude ? `${f.longitude} (${toDMS(f.longitude, false)})` : "")}
          ${D("Precisão GPS", f.gpsPrecisao ? `±${f.gpsPrecisao} m` : "Manual")}${D("CAR", f.car)}
          ${D("Endereço / referência", f.referencia, "s4")}
        </div>
      </section>

      <section class="doc-sec"><h3>2. Identificação do Autuado</h3>
        <div class="doc-grid">
          ${D(pj ? "Razão social" : "Nome", f.nome, "s3")}${D(pj ? "CNPJ" : "CPF", f.documento)}
          ${D(pj ? "Inscrição estadual" : "RG", f.rgIe)}${D("Telefone", f.telefone)}${D("E-mail", f.email, "s2")}
          ${D("Endereço para notificação", ender, "s4")}
        </div>
      </section>

      <section class="doc-sec"><h3>3. Dispositivo Legal Infringido</h3>
        <div class="doc-grid">
          ${D("Modo de enquadramento", modoLabel, "s2")}
          ${manual ? D("Lei / Código municipal", f.leiMunicipal, "s2") : D("Norma", art?.norma, "s2")}
          ${manual ? D("Artigo / § / inciso", f.artigoManual, "s2") : D("Artigo", art?.artigo, "s2")}
          ${manual ? D("Tipo infracional", f.tipoManual, "s2") : D("Fundamento", art?.base, "s2")}
          ${!manual && art ? D("Conduta tipificada", art.resumo, "s4") : ""}
          ${!manual && art ? D("Faixa legal da multa", window.descreverFaixa(art.calc), "s4") : ""}
        </div>
        <div class="doc-text"><b>Descrição circunstanciada:</b> ${esc(f.descricao || "—")}</div>
        <div class="doc-text"><small>Memória de cálculo: ${esc(a.memoria || "—")}</small></div>
        <div class="doc-valor"><span>${isAI ? "VALOR TOTAL DA MULTA" : "VALOR DE REFERÊNCIA"}</span><b>${brl(a.total)}</b></div>
      </section>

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
    </article>`;
  }

  let viaAtual = null;
  function abrirVia(a) {
    if (!a) return;
    viaAtual = a;
    $("#via-title").textContent = `Via Oficial — ${a.numero}`;
    $("#via-conteudo").innerHTML = gerarVia(a);
    const dlg = $("#modal-via");
    if (!dlg.open) dlg.showModal();

    if (a.cloudSynced && a.fotosCount > 0 && (!a.fotos || !a.fotos.length) && isOnline() && window.Cloud?.getUser?.()) {
      window.Cloud.loadAutoFotos(a.id, a.ownerId).then(async (fotos) => {
        if (!fotos.length) return;
        a.fotos = fotos;
        await DB.put(a);
        if (viaAtual?.id === a.id && dlg.open) {
          $("#via-conteudo").innerHTML = gerarVia(a);
        }
      }).catch(() => {});
    }
  }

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
    .doc-fotos { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; padding: 6px 8px; }
    .doc-fotos img { width: 100%; aspect-ratio: 4/3; object-fit: cover; border: 1px solid #94a3a0; }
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
        baixar(`via-oficial-${num}.html`, gerarHtmlImprimivel(markup, num), "text/html;charset=utf-8");
        toast("Impressão bloqueada neste visualizador — Via Oficial salva em HTML pronta para imprimir/PDF.");
      }
    }, 300);
  });
  window.addEventListener("afterprint", () => { $("#print-root").innerHTML = ""; });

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
    const a = novoAuto();
    Object.assign(a.f, {
      tipoDocumento: "Auto de Infração Ambiental", bioma: "Amazônia", municipio: "Açailândia",
      latitude: "-4.947500", longitude: "-47.500400", gpsPrecisao: 6,
      referencia: "BR-010, km 1.380, pátio de serraria às margens da rodovia", car: "MA-2100055-0A1B2C3D4E5F",
      tipoPessoa: "PJ", nome: "Madeireira Exemplo Demonstrativo Ltda.", documento: "11.222.333/0001-81",
      rgIe: "12.345.678-9", telefone: "(99) 9 8123-4567", email: "contato@exemplo.com.br",
      cep: "65930-000", logradouro: "Rodovia BR-010", numeroEnd: "S/N", bairro: "Distrito Industrial", cidadeEnd: "Açailândia", ufEnd: "MA",
      modo: "federal", quantidade: "18.5", valorBase: "", acrescimo: "",
      descricao: "Durante fiscalização de rotina, a guarnição constatou que a empresa autuada mantinha em depósito, para fins comerciais, 18,5 m³ de madeira serrada da espécie Ipê (Handroanthus sp.) desacompanhada do Documento de Origem Florestal (DOF), contrariando o art. 47, §1º, do Decreto nº 6.514/2008.",
      apreensaoAtivo: true, depositario: "Pátio do Batalhão de Polícia Ambiental — Imperatriz/MA",
      embargoAtivo: true, embargoArea: "0.35", embargoDescricao: "Atividade de beneficiamento de madeira no pátio da serraria até regularização junto à SEMA",
      agentePosto: "2º Sgt PM", agenteNome: "SILVA", agenteMatricula: "123456", recusa: false
    });
    a.artigoId = "D6514-A47";
    a.regiao = "interior";
    const r = window.calcularMulta(artigoById("D6514-A47").calc, { quantidade: 18.5 });
    a.total = r.total; a.memoria = r.memoria;
    a.itens = [
      { descricao: "Madeira serrada — Ipê (Handroanthus sp.)", quantidade: "18.5", unidade: "m³", valor: "37000" },
      { descricao: "Motosserra Stihl MS 382 sem registro", quantidade: "1", unidade: "unidade", valor: "4500" }
    ];
    a.fotos = [fotoDemo("Madeira sem DOF", "#5b3a1a"), fotoDemo("Pátio da serraria", "#1d6b48")];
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

  renderNet();
  renderContaUI();
  updateAccessGate();
  setTimeout(() => {
    if (!window.Cloud) {
      renderContaUI();
      updateAccessGate();
    }
  }, 5000);
})();
