/*
 * AI-e BPA — Camada de nuvem (autenticação de agentes e sincronização).
 * Carrega o SDK web de forma assíncrona e tolerante a falhas para preservar
 * integralmente o modo offline em campo.
 */
import firebaseConfig from "./firebase-config.js";

const ADMIN_EMAIL = "junior19921020@gmail.com";
const SDK_BASE = "https://www.gstatic.com/firebasejs/11.6.1";
const SESSION_KEY = "bpa-agente-session";

const OperationType = {
  CREATE: "create",
  UPDATE: "update",
  DELETE: "delete",
  LIST: "list",
  GET: "get",
  WRITE: "write"
};

let initPromise = null;
let sdk = null; // { app, auth, db, fbAuth, fbStore }
let currentUser = null;
let currentProfile = null;
let authReady = false;
let initError = null;

function notifyAuth() {
  window.dispatchEvent(new CustomEvent("bpa:auth-changed", {
    detail: {
      ready: authReady,
      user: getPublicUser(),
      profile: currentProfile,
      isMasterAdmin: isMasterAdmin(),
      isAdmin: isAdmin(),
      isBlocked: isBlocked(),
      registered: isRegistered(),
      cachedSession: getCachedSession(),
      error: initError
    }
  }));
}

function getPublicUser() {
  if (!currentUser) return null;
  return {
    uid: currentUser.uid,
    email: currentUser.email || "",
    emailVerified: Boolean(currentUser.emailVerified),
    displayName: currentUser.displayName || "",
    photoURL: currentUser.photoURL || ""
  };
}

function isMasterAdmin() {
  return Boolean(
    currentUser &&
    currentUser.email === ADMIN_EMAIL &&
    currentUser.emailVerified === true
  );
}

function isAdmin() {
  return isMasterAdmin() || Boolean(
    currentUser &&
    currentUser.emailVerified === true &&
    currentProfile?.perfil === "admin" &&
    currentProfile?.ativo === true
  );
}

function isBlocked() {
  return Boolean(currentUser && currentProfile && currentProfile.ativo === false);
}

function handleFirestoreError(error, operationType, path) {
  const u = sdk?.auth?.currentUser || currentUser;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid || null,
      email: u?.email || null,
      emailVerified: u?.emailVerified ?? null,
      isAnonymous: u?.isAnonymous ?? null,
      tenantId: u?.tenantId || null,
      providerInfo: (u?.providerData || []).map((p) => ({
        providerId: p.providerId,
        email: p.email
      }))
    }
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  const err = new Error(
    error?.code === "permission-denied"
      ? "Permissão insuficiente para esta operação na nuvem."
      : (error instanceof Error ? error.message : String(error))
  );
  err.code = error?.code || "";
  err.details = errInfo;
  throw err;
}

function hasCompleteProfile(profile) {
  return Boolean(profile && String(profile.nomeGuerra || "").trim() && String(profile.matricula || "").trim());
}

function saveCachedSession(user, profile) {
  if (!user || !hasCompleteProfile(profile) || profile.ativo === false) return;
  try {
    const master = Boolean(user.email === ADMIN_EMAIL && user.emailVerified === true);
    const admin = master || Boolean(user.emailVerified === true && profile.perfil === "admin" && profile.ativo === true);
    localStorage.setItem(SESSION_KEY, JSON.stringify({
      uid: user.uid,
      email: user.email || profile.email || "",
      posto: profile.posto || "Sd PM",
      nomeGuerra: String(profile.nomeGuerra).trim(),
      matricula: String(profile.matricula).trim(),
      unidade: profile.unidade || "Batalhão de Polícia Ambiental",
      perfil: master ? "admin" : (profile.perfil || "agente"),
      isMasterAdmin: master,
      isAdmin: admin,
      registered: true
    }));
  } catch { /* ignore storage quota errors */ }
}

function getCachedSession() {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
    if (s && s.registered === true && s.uid && s.email && String(s.nomeGuerra || "").trim() && String(s.matricula || "").trim()) {
      return s;
    }
  } catch { /* ignore parse errors */ }
  return null;
}

function clearCachedSession() {
  try { localStorage.removeItem(SESSION_KEY); } catch { /* ignore */ }
}

function isRegistered() {
  if (currentUser) return Boolean(hasCompleteProfile(currentProfile) && currentProfile.ativo === true);
  if (!navigator.onLine || initError) return Boolean(getCachedSession()?.registered);
  return false;
}

async function loadUserProfile(s, user) {
  if (!user) {
    currentProfile = null;
    if (navigator.onLine) clearCachedSession();
    return null;
  }
  try {
    const ref = s.fbStore.doc(s.db, "agentes", user.uid);
    const snap = await s.fbStore.getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      if (data.ativo === false) {
        currentProfile = data;
        clearCachedSession();
      } else if (hasCompleteProfile(data)) {
        currentProfile = data;
        cacheLocalAgente(currentProfile);
        saveCachedSession(user, currentProfile);
      } else {
        currentProfile = null;
        clearCachedSession();
      }
    } else {
      currentProfile = null;
      clearCachedSession();
    }
  } catch (err) {
    const cached = getCachedSession();
    const isOfflineErr = !navigator.onLine || ["unavailable", "failed-precondition"].includes(err?.code) || String(err?.message || "").toLowerCase().includes("offline");
    if (isOfflineErr && cached && cached.uid === user.uid) {
      currentProfile = {
        uid: cached.uid,
        email: cached.email,
        posto: cached.posto,
        nomeGuerra: cached.nomeGuerra,
        matricula: cached.matricula,
        unidade: cached.unidade,
        perfil: cached.perfil,
        ativo: true
      };
      cacheLocalAgente(currentProfile);
    } else {
      currentProfile = null;
      if (String(err?.message || "").toLowerCase().includes("missing or insufficient permissions")) {
        try { handleFirestoreError(err, OperationType.GET, `agentes/${user.uid}`); } catch { /* logged */ }
      }
    }
  }
  return currentProfile;
}

function cacheLocalAgente(profile) {
  if (!profile) return;
  try {
    const prev = JSON.parse(localStorage.getItem("bpa-agente") || "{}");
    localStorage.setItem("bpa-agente", JSON.stringify({
      ...prev,
      agentePosto: profile.posto || prev.agentePosto || "Sd PM",
      agenteNome: profile.nomeGuerra || prev.agenteNome || "",
      agenteMatricula: profile.matricula || prev.agenteMatricula || "",
      unidade: profile.unidade || prev.unidade || "Batalhão de Polícia Ambiental",
      perfil: profile.perfil || prev.perfil || "agente",
      email: profile.email || prev.email || ""
    }));
  } catch { /* ignore storage quota errors */ }
}

function normalizeHostIfLoopback() {
  const standaloneUrl = new URL(window.location.href);
  if (standaloneUrl.hostname === "127.0.0.1") {
    standaloneUrl.hostname = "localhost";
    window.location.replace(standaloneUrl.toString());
    return standaloneUrl.toString();
  }
  return standaloneUrl.toString();
}

function inEmbeddedPreview() {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

async function ensureInit() {
  if (sdk) return sdk;
  if (!firebaseConfig || !firebaseConfig.apiKey || !firebaseConfig.projectId || !firebaseConfig.firestoreDatabaseId) {
    initError = "Configuração de nuvem ausente.";
    authReady = true;
    notifyAuth();
    return null;
  }
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const [fbApp, fbAuth, fbStore] = await Promise.all([
        import(`${SDK_BASE}/firebase-app.js`),
        import(`${SDK_BASE}/firebase-auth.js`),
        import(`${SDK_BASE}/firebase-firestore.js`)
      ]);

      const app = fbApp.getApps().length
        ? fbApp.getApp()
        : fbApp.initializeApp(firebaseConfig);
      const auth = fbAuth.getAuth(app);
      const db = fbStore.getFirestore(app, firebaseConfig.firestoreDatabaseId);

      sdk = { app, auth, db, fbAuth, fbStore };
      initError = null;

      fbAuth.onAuthStateChanged(auth, async (user) => {
        currentUser = user || null;
        currentProfile = null;
        authReady = false;
        await loadUserProfile(sdk, currentUser);
        authReady = true;
        notifyAuth();
        if (currentUser && isRegistered() && navigator.onLine) {
          ensureTalao({ minRemaining: 5 }).catch(() => {});
        }
      });

      return sdk;
    } catch (err) {
      initError = "Sem acesso ao serviço de nuvem neste momento (modo offline disponível).";
      initPromise = null;
      authReady = true;
      notifyAuth();
      return null;
    }
  })();

  return initPromise;
}

async function signIn() {
  const standaloneUrl = normalizeHostIfLoopback();
  const s = await ensureInit();
  if (!s) {
    return { ok: false, offline: true, message: initError || "Serviço de nuvem indisponível offline." };
  }
  if (inEmbeddedPreview()) {
    return {
      ok: false,
      fallbackUrl: standaloneUrl,
      message: "O login Google precisa ser aberto diretamente no navegador."
    };
  }
  try {
    const provider = new s.fbAuth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    const cred = await s.fbAuth.signInWithPopup(s.auth, provider);
    currentUser = cred.user;
    authReady = false;
    await loadUserProfile(s, currentUser);
    authReady = true;
    notifyAuth();
    return { ok: true, user: getPublicUser(), registered: isRegistered() };
  } catch (err) {
    const code = err?.code || "";
    const needsFallback = [
      "auth/popup-blocked",
      "auth/popup-closed-by-user",
      "auth/cancelled-popup-request",
      "auth/unauthorized-domain"
    ].includes(code);
    if (needsFallback) {
      return {
        ok: false,
        code,
        fallbackUrl: standaloneUrl,
        message: code === "auth/unauthorized-domain"
          ? "Este endereço ainda não está autorizado para login Google. Aguarde cerca de 1 minuto ou abra pelo link oficial."
          : "Janela de login bloqueada ou fechada. Tente novamente ou abra no navegador."
      };
    }
    return { ok: false, code, message: "Não foi possível entrar agora: " + (err?.message || code) };
  }
}

async function signOut() {
  clearCachedSession();
  const s = await ensureInit();
  if (s) {
    await s.fbAuth.signOut(s.auth);
  }
  currentUser = null;
  currentProfile = null;
  authReady = true;
  notifyAuth();
}

async function saveProfile({ posto, nomeGuerra, matricula, unidade }) {
  const s = await ensureInit();
  if (!s || !s.auth.currentUser) throw new Error("Faça login para salvar seu cadastro de agente.");
  const u = s.auth.currentUser;
  const path = `agentes/${u.uid}`;
  const ref = s.fbStore.doc(s.db, "agentes", u.uid);

  const clean = {
    posto: (String(posto || "").trim() || "Sd PM").slice(0, 40),
    nomeGuerra: String(nomeGuerra || "").trim().slice(0, 80),
    matricula: String(matricula || "").trim().slice(0, 40),
    unidade: (String(unidade || "").trim() || "Batalhão de Polícia Ambiental").slice(0, 120)
  };
  if (!clean.nomeGuerra || !clean.matricula) {
    throw new Error("Informe o nome de guerra e a matrícula/RE.");
  }

  try {
    const snap = await s.fbStore.getDoc(ref);
    if (snap.exists()) {
      await s.fbStore.updateDoc(ref, {
        ...clean,
        atualizadoEm: s.fbStore.serverTimestamp()
      });
      currentProfile = { ...snap.data(), ...clean };
    } else {
      let perfilInicial = "agente";
      let inviteRefToConsume = null;
      if (isMasterAdmin()) {
        perfilInicial = "admin";
      } else {
        try {
          const inviteKey = String(u.email || "").trim().toLowerCase();
          if (inviteKey) {
            const candidateRef = s.fbStore.doc(s.db, "admin_invites", inviteKey);
            const invSnap = await s.fbStore.getDoc(candidateRef);
            if (invSnap.exists()) {
              perfilInicial = "admin";
              inviteRefToConsume = candidateRef;
            }
          }
        } catch { /* fallback to agente */ }
      }
      const payload = {
        uid: u.uid,
        email: u.email,
        ...clean,
        perfil: perfilInicial,
        ativo: true,
        criadoEm: s.fbStore.serverTimestamp(),
        atualizadoEm: s.fbStore.serverTimestamp()
      };
      if (inviteRefToConsume) {
        const batch = s.fbStore.writeBatch(s.db);
        batch.set(ref, payload);
        batch.delete(inviteRefToConsume);
        await batch.commit();
      } else {
        await s.fbStore.setDoc(ref, payload);
      }
      currentProfile = { ...payload };
    }
    cacheLocalAgente(currentProfile);
    saveCachedSession(u, currentProfile);
    let talaoResult = null;
    try {
      talaoResult = await ensureTalao({ minRemaining: 5 });
    } catch (talaoErr) {
      console.warn("Auto talão allocation skipped:", talaoErr?.message || talaoErr);
    }
    notifyAuth();
    return { ...currentProfile, _talaoResult: talaoResult };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

async function listAgentes() {
  const s = await ensureInit();
  if (!s || !s.auth.currentUser || !isAdmin()) return [];
  try {
    const snap = await s.fbStore.getDocs(
      s.fbStore.query(s.fbStore.collection(s.db, "agentes"), s.fbStore.limit(200))
    );
    return snap.docs
      .map((d) => d.data())
      .sort((a, b) => String(a.nomeGuerra || "").localeCompare(String(b.nomeGuerra || ""), "pt-BR"));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, "agentes");
  }
}

async function updateAgenteByAdmin(targetUid, { posto, nomeGuerra, matricula, unidade, ativo }) {
  const s = await ensureInit();
  if (!s || !s.auth.currentUser || !isAdmin()) {
    throw new Error("Acesso restrito a administradores.");
  }
  const clean = {
    posto: (String(posto || "").trim() || "Sd PM").slice(0, 40),
    nomeGuerra: String(nomeGuerra || "").trim().slice(0, 80),
    matricula: String(matricula || "").trim().slice(0, 40),
    unidade: (String(unidade || "").trim() || "Batalhão de Polícia Ambiental").slice(0, 120),
    ativo: Boolean(ativo),
    atualizadoEm: s.fbStore.serverTimestamp()
  };
  if (!clean.nomeGuerra || !clean.matricula) {
    throw new Error("Informe o nome de guerra e a matrícula/RE.");
  }
  const path = `agentes/${targetUid}`;
  try {
    await s.fbStore.updateDoc(s.fbStore.doc(s.db, "agentes", targetUid), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

async function setAgenteAtivo(targetUid, ativo) {
  const s = await ensureInit();
  if (!s || !s.auth.currentUser || !isAdmin()) {
    throw new Error("Acesso restrito a administradores.");
  }
  const path = `agentes/${targetUid}`;
  try {
    await s.fbStore.updateDoc(s.fbStore.doc(s.db, "agentes", targetUid), {
      ativo: Boolean(ativo),
      atualizadoEm: s.fbStore.serverTimestamp()
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

async function setAgentePerfil(targetUid, perfil, targetEmail = "") {
  const s = await ensureInit();
  if (!s || !s.auth.currentUser || !isMasterAdmin()) {
    throw new Error("Somente o Admin Mestre pode adicionar ou remover administradores.");
  }
  if (!["agente", "admin"].includes(perfil)) throw new Error("Perfil inválido.");
  const path = `agentes/${targetUid}`;
  try {
    await s.fbStore.updateDoc(s.fbStore.doc(s.db, "agentes", targetUid), {
      perfil,
      atualizadoEm: s.fbStore.serverTimestamp()
    });
    if (perfil === "agente" && targetEmail) {
      const key = String(targetEmail).trim().toLowerCase();
      if (key) {
        await s.fbStore.deleteDoc(s.fbStore.doc(s.db, "admin_invites", key)).catch(() => {});
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

async function deleteAgente(targetUid, targetEmail = "") {
  const s = await ensureInit();
  if (!s || !s.auth.currentUser || !isAdmin()) {
    throw new Error("Acesso restrito a administradores.");
  }
  const path = `agentes/${targetUid}`;
  try {
    await s.fbStore.deleteDoc(s.fbStore.doc(s.db, "agentes", targetUid));
    if (isMasterAdmin() && targetEmail) {
      const key = String(targetEmail).trim().toLowerCase();
      if (key) {
        await s.fbStore.deleteDoc(s.fbStore.doc(s.db, "admin_invites", key)).catch(() => {});
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

async function listAdminInvites() {
  const s = await ensureInit();
  if (!s || !s.auth.currentUser || !isMasterAdmin()) return [];
  try {
    const snap = await s.fbStore.getDocs(
      s.fbStore.query(s.fbStore.collection(s.db, "admin_invites"), s.fbStore.limit(100))
    );
    return snap.docs
      .map((d) => d.data())
      .sort((a, b) => String(a.email || "").localeCompare(String(b.email || ""), "pt-BR"));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, "admin_invites");
  }
}

async function addAdminInvite(email, nota = "") {
  const s = await ensureInit();
  if (!s || !s.auth.currentUser || !isMasterAdmin()) {
    throw new Error("Somente o Admin Mestre pode adicionar administradores.");
  }
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(cleanEmail) || cleanEmail.length > 320) {
    throw new Error("Informe um e-mail Google válido.");
  }
  const cleanNota = String(nota || "").trim().slice(0, 120);
  const path = `admin_invites/${cleanEmail}`;
  const ref = s.fbStore.doc(s.db, "admin_invites", cleanEmail);
  try {
    const existing = await s.fbStore.getDoc(ref);
    if (existing.exists()) {
      await s.fbStore.updateDoc(ref, { nota: cleanNota });
    } else {
      await s.fbStore.setDoc(ref, {
        email: cleanEmail,
        nota: cleanNota,
        criadoPor: s.auth.currentUser.uid,
        criadoPorEmail: s.auth.currentUser.email,
        criadoEm: s.fbStore.serverTimestamp()
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

async function removeAdminInvite(email) {
  const s = await ensureInit();
  if (!s || !s.auth.currentUser || !isMasterAdmin()) {
    throw new Error("Somente o Admin Mestre pode remover convites de administrador.");
  }
  const cleanEmail = String(email || "").trim().toLowerCase();
  const path = `admin_invites/${cleanEmail}`;
  try {
    await s.fbStore.deleteDoc(s.fbStore.doc(s.db, "admin_invites", cleanEmail));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

function summarizeArtigo(auto) {
  const f = auto.f || {};
  const enqs = Array.isArray(auto.enquadramentos) ? auto.enquadramentos : [];
  if (enqs.length > 1) {
    return `${enqs.map((e) => e.artigo || e.titulo).join(" + ")} (${enqs.length} artigos)`.slice(0, 300);
  }
  if (enqs.length === 1) {
    const e = enqs[0];
    return `${e.artigo || ""} — ${e.titulo || e.norma || ""}`.trim().slice(0, 300);
  }
  if (f.modo === "municipal_manual") {
    return `${f.artigoManual || ""} — ${f.leiMunicipal || ""}`.trim().slice(0, 300);
  }
  const art = (window.LEGISLACAO || []).find((x) => x.id === auto.artigoId);
  if (!art) return "";
  return `${art.artigo} — ${art.titulo}`.slice(0, 300);
}

async function uploadAuto(auto) {
  const s = await ensureInit();
  if (!s || !s.auth.currentUser) throw new Error("É necessário entrar com sua conta antes de sincronizar.");
  const u = s.auth.currentUser;
  const f = auto.f || {};
  const primary = Array.isArray(auto.enquadramentos) && auto.enquadramentos.length ? auto.enquadramentos[0] : null;
  const modoRaw = primary?.modo || f.modo;
  const fotos = Array.isArray(auto.fotos) ? auto.fotos.slice(0, 4) : [];
  const docsAutuado = Array.isArray(auto.docsAutuado) ? auto.docsAutuado.slice(0, 4) : [];
  const protocolo = auto.protocolo || `BPA-${new Date().getFullYear()}${String(Date.now()).slice(-8)}`;
  const syncIso = new Date().toISOString();

  const clone = structuredClone(auto);
  clone.fotos = [];
  clone.docsAutuado = [];
  clone.status = "sincronizado";
  clone.protocolo = protocolo;
  clone.sincronizadoEm = syncIso;
  clone.ownerId = u.uid;
  clone.fotosCount = fotos.length;
  clone.docsAutuadoCount = docsAutuado.length;

  const payloadJson = JSON.stringify(clone);
  if (payloadJson.length > 295000) {
    throw new Error("Os dados deste auto excedem o limite máximo de envio (300 KB sem fotos).");
  }
  const safeNumero = String(auto.numero || "AUTO").trim().slice(0, 40) || "AUTO";
  const safeTotal = Math.min(1000000000, Math.max(0, Number(auto.total) || 0));

  const autoDoc = {
    ownerId: u.uid,
    id: String(auto.id).slice(0, 128),
    numero: safeNumero,
    protocolo: String(protocolo).slice(0, 60),
    status: "sincronizado",
    tipoDocumento: String(f.tipoDocumento || "Auto de Infração Ambiental").slice(0, 60),
    dataHora: String(f.dataHora || "").slice(0, 40),
    municipio: String(f.municipio || "").slice(0, 100),
    regiao: String(auto.regiao || "").slice(0, 20),
    uf: String(f.uf || "MA").slice(0, 5),
    bioma: String(f.bioma || "").slice(0, 80),
    autuadoNome: String(f.nome || "").slice(0, 200),
    autuadoDocumento: String(f.documento || "").slice(0, 30),
    modo: ["federal", "municipal_ilha", "municipal_manual"].includes(modoRaw) ? modoRaw : "federal",
    artigoId: String(primary?.artigoId || auto.artigoId || "").slice(0, 40),
    enquadramentoResumo: summarizeArtigo(auto),
    total: safeTotal,
    apreensaoAtivo: Boolean(f.apreensaoAtivo),
    embargoAtivo: Boolean(f.embargoAtivo),
    fotosCount: fotos.length,
    agentePosto: String(f.agentePosto || "").slice(0, 40),
    agenteNome: String(f.agenteNome || "").slice(0, 80),
    agenteMatricula: String(f.agenteMatricula || "").slice(0, 40),
    agenteEmail: String(u.email || "").slice(0, 320),
    payloadJson,
    criadoEm: s.fbStore.serverTimestamp(),
    sincronizadoEm: s.fbStore.serverTimestamp()
  };

  const autoPath = `autos/${autoDoc.id}`;
  try {
    const autoRef = s.fbStore.doc(s.db, "autos", autoDoc.id);
    try {
      await s.fbStore.setDoc(autoRef, autoDoc);
    } catch (createErr) {
      if (createErr?.code === "permission-denied") {
        const existing = await s.fbStore.getDoc(autoRef);
        if (!existing.exists() || existing.data().ownerId !== u.uid) throw createErr;
      } else {
        throw createErr;
      }
    }

    for (let i = 0; i < fotos.length; i++) {
      const dataUrl = fotos[i];
      if (typeof dataUrl !== "string" || !/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl)) continue;
      if (dataUrl.length > 445000) continue;
      const fotoId = `foto-${i}`;
      const fotoRef = s.fbStore.doc(s.db, "autos", autoDoc.id, "fotos", fotoId);
      try {
        await s.fbStore.setDoc(fotoRef, {
          ownerId: u.uid,
          autoId: autoDoc.id,
          ordem: i,
          dataUrl,
          criadoEm: s.fbStore.serverTimestamp()
        });
      } catch (fotoErr) {
        if (fotoErr?.code !== "permission-denied") throw fotoErr;
      }
    }

    for (let i = 0; i < docsAutuado.length; i++) {
      const docItem = docsAutuado[i];
      const dataUrl = docItem?.dataUrl;
      if (typeof dataUrl !== "string" || !/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl)) continue;
      if (dataUrl.length > 445000) continue;
      const docId = `doc-${i}`;
      const docRef = s.fbStore.doc(s.db, "autos", autoDoc.id, "docs_autuado", docId);
      try {
        await s.fbStore.setDoc(docRef, {
          ownerId: u.uid,
          autoId: autoDoc.id,
          ordem: i,
          tipo: String(docItem?.tipo || "Documento").trim().slice(0, 60) || "Documento",
          descricao: String(docItem?.descricao || "").trim().slice(0, 120),
          dataUrl,
          criadoEm: s.fbStore.serverTimestamp()
        });
      } catch (docErr) {
        if (docErr?.code !== "permission-denied") throw docErr;
      }
    }

    return { protocolo, sincronizadoEm: syncIso, ownerId: u.uid, fotosCount: fotos.length, docsAutuadoCount: docsAutuado.length };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, autoPath);
  }
}

async function pullAutos() {
  const s = await ensureInit();
  if (!s || !s.auth.currentUser) throw new Error("Faça login para baixar os autos da nuvem.");
  const u = s.auth.currentUser;
  try {
    const col = s.fbStore.collection(s.db, "autos");
    const q = isAdmin()
      ? s.fbStore.query(col, s.fbStore.orderBy("sincronizadoEm", "desc"), s.fbStore.limit(200))
      : s.fbStore.query(col, s.fbStore.where("ownerId", "==", u.uid), s.fbStore.limit(200));

    const snap = await s.fbStore.getDocs(q);
    const list = [];
    for (const d of snap.docs) {
      const data = d.data();
      let parsed = null;
      try {
        parsed = JSON.parse(data.payloadJson);
      } catch {
        continue;
      }
      if (!parsed || !parsed.id) continue;
      const syncDate = data.sincronizadoEm?.toDate ? data.sincronizadoEm.toDate().toISOString() : (parsed.sincronizadoEm || new Date().toISOString());
      parsed.status = "sincronizado";
      parsed.protocolo = data.protocolo || parsed.protocolo;
      parsed.sincronizadoEm = syncDate;
      parsed.ownerId = data.ownerId;
      parsed.fotosCount = Number(data.fotosCount) || 0;
      parsed.docsAutuadoCount = Number(parsed.docsAutuadoCount) || 0;
      parsed.cloudSynced = true;
      if (!Array.isArray(parsed.fotos)) parsed.fotos = [];
      if (!Array.isArray(parsed.docsAutuado)) parsed.docsAutuado = [];
      list.push(parsed);
    }
    return list.sort((a, b) => String(b.sincronizadoEm || "").localeCompare(String(a.sincronizadoEm || "")));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, "autos");
  }
}

async function loadAutoFotos(autoId, ownerId) {
  const s = await ensureInit();
  if (!s || !s.auth.currentUser) return [];
  const u = s.auth.currentUser;
  const path = `autos/${autoId}/fotos`;
  try {
    const col = s.fbStore.collection(s.db, "autos", autoId, "fotos");
    const q = isAdmin()
      ? s.fbStore.query(col, s.fbStore.limit(4))
      : s.fbStore.query(col, s.fbStore.where("ownerId", "==", u.uid), s.fbStore.limit(4));
    const snap = await s.fbStore.getDocs(q);
    return snap.docs
      .map((d) => d.data())
      .sort((a, b) => (a.ordem || 0) - (b.ordem || 0))
      .map((f) => f.dataUrl)
      .filter(Boolean);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

async function loadAutoDocsAutuado(autoId) {
  const s = await ensureInit();
  if (!s || !s.auth.currentUser) return [];
  const u = s.auth.currentUser;
  const path = `autos/${autoId}/docs_autuado`;
  try {
    const col = s.fbStore.collection(s.db, "autos", autoId, "docs_autuado");
    const q = isAdmin()
      ? s.fbStore.query(col, s.fbStore.limit(4))
      : s.fbStore.query(col, s.fbStore.where("ownerId", "==", u.uid), s.fbStore.limit(4));
    const snap = await s.fbStore.getDocs(q);
    return snap.docs
      .map((d) => d.data())
      .sort((a, b) => (a.ordem || 0) - (b.ordem || 0))
      .map((d) => ({ tipo: d.tipo || "Documento", descricao: d.descricao || "", dataUrl: d.dataUrl }))
      .filter((d) => Boolean(d.dataUrl));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

async function getIdToken() {
  const s = await ensureInit();
  if (!s || !s.auth?.currentUser) return "";
  try {
    return await s.auth.currentUser.getIdToken();
  } catch {
    return "";
  }
}

// ======================================================================
// Talão Eletrônico por Faixas (numeração exclusiva offline-first)
// ======================================================================
const TALAO_PADRAO = 30;
const TALAO_RENOVACAO_MIN = 5;

function talaoCacheKey(uid, ano) {
  return `bpa-taloes-${uid}-${ano}`;
}

function readCachedTaloes(uid, ano) {
  if (!uid) return [];
  try {
    const raw = JSON.parse(localStorage.getItem(talaoCacheKey(uid, ano)) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function writeCachedTaloes(uid, ano, list) {
  if (!uid) return;
  try {
    localStorage.setItem(talaoCacheKey(uid, ano), JSON.stringify(list));
  } catch { /* ignore quota */ }
}

function normalizeTalao(d) {
  if (!d) return null;
  const ano = Number(d.ano) || new Date().getFullYear();
  const inicio = Number(d.inicio) || 0;
  const fim = Number(d.fim) || 0;
  if (inicio <= 0 || fim < inicio) return null;
  const tamanho = Number(d.tamanho) || (fim - inicio + 1);
  const usadoAte = Math.min(fim, Math.max(inicio - 1, Number(d.usadoAte ?? (inicio - 1))));
  const status = usadoAte >= fim ? "esgotado" : "ativo";
  return {
    id: d.id || `${ano}-${inicio}-${fim}`,
    ano,
    inicio,
    fim,
    tamanho,
    ownerId: String(d.ownerId || ""),
    agentePosto: String(d.agentePosto || "Sd PM"),
    agenteNome: String(d.agenteNome || ""),
    agenteMatricula: String(d.agenteMatricula || ""),
    agenteEmail: String(d.agenteEmail || ""),
    usadoAte,
    status
  };
}

function mergeTaloesLists(remoteList, localList) {
  const byId = new Map();
  for (const raw of [...(localList || []), ...(remoteList || [])]) {
    const t = normalizeTalao(raw);
    if (!t) continue;
    const prev = byId.get(t.id);
    if (!prev) {
      byId.set(t.id, t);
    } else {
      const usadoAte = Math.min(t.fim, Math.max(prev.usadoAte, t.usadoAte));
      byId.set(t.id, { ...prev, ...t, usadoAte, status: usadoAte >= t.fim ? "esgotado" : "ativo" });
    }
  }
  return Array.from(byId.values()).sort((a, b) => a.inicio - b.inicio);
}

function calcTaloesRemaining(list) {
  return (list || []).reduce((sum, t) => sum + Math.max(0, t.fim - t.usadoAte), 0);
}

function notifyTaloes(detail) {
  window.dispatchEvent(new CustomEvent("bpa:taloes-changed", { detail }));
}

async function listMyTaloes(ano = new Date().getFullYear()) {
  const s = await ensureInit();
  if (!s || !s.auth.currentUser) return [];
  const u = s.auth.currentUser;
  const col = s.fbStore.collection(s.db, "taloes");
  const q = s.fbStore.query(col, s.fbStore.where("ownerId", "==", u.uid), s.fbStore.limit(50));
  const snap = await s.fbStore.getDocs(q);
  return snap.docs
    .map((d) => normalizeTalao(d.data()))
    .filter((t) => t && t.ano === Number(ano))
    .sort((a, b) => a.inicio - b.inicio);
}

async function allocateTalaoTx({ targetAgente, ano = new Date().getFullYear() }) {
  const s = await ensureInit();
  if (!s || !s.auth.currentUser) throw new Error("Conecte-se à internet para receber seu talão.");
  const u = s.auth.currentUser;
  const anoNum = Number(ano);
  if (!Number.isInteger(anoNum) || anoNum < 2024 || anoNum > 2100) {
    throw new Error("Ano inválido para talão.");
  }
  const ownerId = String(targetAgente?.uid || u.uid);
  const agenteEmail = String(targetAgente?.email || u.email || "").trim().toLowerCase();
  const agentePosto = (String(targetAgente?.posto || currentProfile?.posto || "Sd PM").trim() || "Sd PM").slice(0, 40);
  const agenteNome = (String(targetAgente?.nomeGuerra || currentProfile?.nomeGuerra || "AGENTE").trim() || "AGENTE").slice(0, 80);
  const agenteMatricula = (String(targetAgente?.matricula || currentProfile?.matricula || "0").trim() || "0").slice(0, 40);

  const cfgRef = s.fbStore.doc(s.db, "taloes_config", String(anoNum));
  return s.fbStore.runTransaction(s.db, async (tx) => {
    const cfgSnap = await tx.get(cfgRef);
    const hasCfg = cfgSnap.exists();
    const prevUltimo = hasCfg ? (Number(cfgSnap.data().ultimoAlocado) || 0) : 0;
    const tamanhoPadrao = hasCfg
      ? Math.min(200, Math.max(10, Number(cfgSnap.data().tamanhoPadrao) || TALAO_PADRAO))
      : TALAO_PADRAO;
    const inicio = prevUltimo + 1;
    const fim = prevUltimo + tamanhoPadrao;
    if (fim > 999999) {
      throw new Error("Limite máximo de numeração do ano atingido (999999).");
    }
    const talaoId = `${anoNum}-${inicio}-${fim}`;
    const talaoRef = s.fbStore.doc(s.db, "taloes", talaoId);
    const cfgPayload = {
      ano: anoNum,
      ultimoAlocado: fim,
      tamanhoPadrao,
      atualizadoEm: s.fbStore.serverTimestamp(),
      atualizadoPor: u.uid
    };
    const talaoPayload = {
      id: talaoId,
      ano: anoNum,
      inicio,
      fim,
      tamanho: tamanhoPadrao,
      ownerId,
      agentePosto,
      agenteNome,
      agenteMatricula,
      agenteEmail,
      usadoAte: inicio - 1,
      status: "ativo",
      criadoEm: s.fbStore.serverTimestamp(),
      atualizadoEm: s.fbStore.serverTimestamp()
    };
    if (hasCfg) {
      tx.update(cfgRef, cfgPayload);
    } else {
      tx.set(cfgRef, cfgPayload);
    }
    tx.set(talaoRef, talaoPayload);
    return normalizeTalao(talaoPayload);
  });
}

let ensureTalaoInflight = null;
async function ensureTalao({ ano = new Date().getFullYear(), forceNew = false, minRemaining = TALAO_RENOVACAO_MIN } = {}) {
  if (!forceNew && (!sdk || !currentUser || !navigator.onLine)) {
    const uidCached = currentUser?.uid || getCachedSession()?.uid || "";
    const cached = readCachedTaloes(uidCached, Number(ano));
    return { allocated: false, novoTalao: null, taloes: cached, remaining: calcTaloesRemaining(cached), ano: Number(ano) };
  }
  const s = await ensureInit();
  if (!s || !s.auth.currentUser || !isRegistered() || isBlocked()) {
    return { allocated: false, novoTalao: null, taloes: [], remaining: 0, ano: Number(ano) };
  }
  if (!navigator.onLine) {
    const cached = readCachedTaloes(s.auth.currentUser.uid, Number(ano));
    return { allocated: false, novoTalao: null, taloes: cached, remaining: calcTaloesRemaining(cached), ano: Number(ano) };
  }
  if (ensureTalaoInflight && !forceNew) return ensureTalaoInflight;

  const job = (async () => {
    const u = s.auth.currentUser;
    const anoNum = Number(ano);
    const localBefore = readCachedTaloes(u.uid, anoNum);
    let remote = [];
    try {
      remote = await listMyTaloes(anoNum);
    } catch (err) {
      if (String(err?.message || "").toLowerCase().includes("missing or insufficient permissions")) {
        handleFirestoreError(err, OperationType.LIST, "taloes");
      }
      throw err;
    }

    let merged = mergeTaloesLists(remote, localBefore);
    writeCachedTaloes(u.uid, anoNum, merged);

    // Sincroniza avanço local pendente nos talões remotos (se o celular usou números offline)
    for (const loc of merged) {
      const rem = remote.find((r) => r.id === loc.id);
      if (rem && loc.usadoAte > rem.usadoAte) {
        syncTalaoUsage(loc.id, loc.usadoAte, loc.fim).catch(() => {});
      }
    }

    const remainingBefore = calcTaloesRemaining(merged);
    const needsFirst = merged.length === 0;
    const needsRefill = remainingBefore <= minRemaining;
    const allowsForce = forceNew && remainingBefore <= 10;

    let novoTalao = null;
    if (needsFirst || needsRefill || allowsForce) {
      try {
        novoTalao = await allocateTalaoTx({
          targetAgente: {
            uid: u.uid,
            email: u.email,
            posto: currentProfile?.posto,
            nomeGuerra: currentProfile?.nomeGuerra,
            matricula: currentProfile?.matricula
          },
          ano: anoNum
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, "taloes");
      }
      if (novoTalao) {
        merged = mergeTaloesLists([...merged, novoTalao], readCachedTaloes(u.uid, anoNum));
        writeCachedTaloes(u.uid, anoNum, merged);
      }
    }

    const result = {
      allocated: Boolean(novoTalao),
      novoTalao,
      taloes: merged,
      remaining: calcTaloesRemaining(merged),
      ano: anoNum
    };
    notifyTaloes(result);
    return result;
  })();

  if (!forceNew) {
    ensureTalaoInflight = job;
    try { return await job; } finally { ensureTalaoInflight = null; }
  }
  return job;
}

async function syncTalaoUsage(talaoId, usadoAte, fim) {
  if (!talaoId || !navigator.onLine || !sdk || !currentUser || !isRegistered() || isBlocked()) return false;
  const s = sdk;
  const safeUsado = Math.min(Number(fim), Number(usadoAte));
  const status = safeUsado >= Number(fim) ? "esgotado" : "ativo";
  try {
    await s.fbStore.updateDoc(s.fbStore.doc(s.db, "taloes", String(talaoId)), {
      usadoAte: safeUsado,
      status,
      atualizadoEm: s.fbStore.serverTimestamp()
    });
    return true;
  } catch {
    return false;
  }
}

async function getTaloesAdminOverview(ano = new Date().getFullYear()) {
  const s = await ensureInit();
  if (!s || !s.auth.currentUser || !isAdmin()) {
    throw new Error("Acesso restrito a administradores.");
  }
  const anoNum = Number(ano);
  try {
    const [cfgSnap, taloesSnap] = await Promise.all([
      s.fbStore.getDoc(s.fbStore.doc(s.db, "taloes_config", String(anoNum))),
      s.fbStore.getDocs(s.fbStore.query(s.fbStore.collection(s.db, "taloes"), s.fbStore.limit(200)))
    ]);
    const cfg = cfgSnap.exists()
      ? {
          ano: anoNum,
          ultimoAlocado: Number(cfgSnap.data().ultimoAlocado) || 0,
          tamanhoPadrao: Number(cfgSnap.data().tamanhoPadrao) || TALAO_PADRAO
        }
      : { ano: anoNum, ultimoAlocado: 0, tamanhoPadrao: TALAO_PADRAO };
    const taloes = taloesSnap.docs
      .map((d) => normalizeTalao(d.data()))
      .filter((t) => t && t.ano === anoNum)
      .sort((a, b) => b.inicio - a.inicio);
    return { config: cfg, taloes };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, "taloes");
  }
}

async function updateTaloesConfig(ano, { proximoNumero, tamanhoPadrao }) {
  const s = await ensureInit();
  if (!s || !s.auth.currentUser || !isAdmin()) {
    throw new Error("Acesso restrito a administradores.");
  }
  const anoNum = Number(ano) || new Date().getFullYear();
  const prox = Math.floor(Number(proximoNumero));
  const tam = Math.floor(Number(tamanhoPadrao));
  if (!Number.isInteger(prox) || prox < 1 || prox > 999999) {
    throw new Error("Informe um próximo número válido (entre 1 e 999999).");
  }
  if (!Number.isInteger(tam) || tam < 10 || tam > 200) {
    throw new Error("O tamanho do talão deve ficar entre 10 e 200 números.");
  }
  const cfgRef = s.fbStore.doc(s.db, "taloes_config", String(anoNum));
  try {
    const snap = await s.fbStore.getDoc(cfgRef);
    const prevUltimo = snap.exists() ? (Number(snap.data().ultimoAlocado) || 0) : 0;
    const novoUltimo = prox - 1;
    if (novoUltimo < prevUltimo) {
      throw new Error(`Não é permitido retroceder a numeração. O último número já alocado em ${anoNum} é ${String(prevUltimo).padStart(6, "0")} (próximo mínimo: ${String(prevUltimo + 1).padStart(6, "0")}).`);
    }
    const payload = {
      ano: anoNum,
      ultimoAlocado: novoUltimo,
      tamanhoPadrao: tam,
      atualizadoEm: s.fbStore.serverTimestamp(),
      atualizadoPor: s.auth.currentUser.uid
    };
    if (snap.exists()) {
      await s.fbStore.updateDoc(cfgRef, payload);
    } else {
      await s.fbStore.setDoc(cfgRef, payload);
    }
    return { ano: anoNum, ultimoAlocado: novoUltimo, tamanhoPadrao: tam };
  } catch (err) {
    if (String(err?.message || "").includes("Não é permitido retroceder")) throw err;
    handleFirestoreError(err, OperationType.WRITE, `taloes_config/${anoNum}`);
  }
}

async function allocateTalaoForAgente(agente, ano = new Date().getFullYear()) {
  const s = await ensureInit();
  if (!s || !s.auth.currentUser || !isAdmin()) {
    throw new Error("Acesso restrito a administradores.");
  }
  if (!agente || !agente.uid || !agente.email) {
    throw new Error("Dados do agente inválidos.");
  }
  if (agente.ativo === false) {
    throw new Error("Não é possível entregar talão para agente bloqueado.");
  }
  try {
    const novoTalao = await allocateTalaoTx({ targetAgente: agente, ano: Number(ano) });
    if (s.auth.currentUser.uid === agente.uid && novoTalao) {
      const merged = mergeTaloesLists([...readCachedTaloes(agente.uid, Number(ano)), novoTalao], []);
      writeCachedTaloes(agente.uid, Number(ano), merged);
      notifyTaloes({ allocated: true, novoTalao, taloes: merged, remaining: calcTaloesRemaining(merged), ano: Number(ano) });
    }
    return novoTalao;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, "taloes");
  }
}

window.Cloud = {
  ADMIN_EMAIL,
  TALAO_PADRAO,
  isReady: () => authReady,
  getError: () => initError,
  getUser: getPublicUser,
  getProfile: () => currentProfile,
  getIdToken,
  isMasterAdmin,
  isAdmin,
  isBlocked,
  isRegistered,
  getCachedSession,
  ensureInit,
  signIn,
  signOut,
  saveProfile,
  listAgentes,
  updateAgenteByAdmin,
  setAgenteAtivo,
  setAgentePerfil,
  deleteAgente,
  listAdminInvites,
  addAdminInvite,
  removeAdminInvite,
  uploadAuto,
  pullAutos,
  loadAutoFotos,
  loadAutoDocsAutuado,
  ensureTalao,
  syncTalaoUsage,
  getTaloesAdminOverview,
  updateTaloesConfig,
  allocateTalaoForAgente
};

// Inicialização não-bloqueante (preserva operação offline instantânea).
if (navigator.onLine) {
  ensureInit();
} else {
  authReady = true;
  notifyAuth();
}
