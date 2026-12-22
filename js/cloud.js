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
    notifyAuth();
    return currentProfile;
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

window.Cloud = {
  ADMIN_EMAIL,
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
  loadAutoDocsAutuado
};

// Inicialização não-bloqueante (preserva operação offline instantânea).
if (navigator.onLine) {
  ensureInit();
} else {
  authReady = true;
  notifyAuth();
}
