const STORAGE_KEY = "l2b-client-real-sheet-v2";
const THEME_KEY = "l2b-client-theme";
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const VENDOR_WHATSAPP_NUMBER = "917052757465";
const CLIENT_SEED = window.L2B_CLIENT_SEED || {};
const MAX_TABLE_ROWS = 120;
const API_BASE = "/api";

// ── Auth State ──────────────────────────────────────────────
let accessToken = null;
let currentUser = null;

async function api(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const headers = { "Content-Type": "application/json", ...options.headers };
  if (accessToken) headers["Authorization"] = `Bearer ${accessToken}`;

  let res = await fetch(url, { ...options, headers, credentials: "include" });

  // Auto-refresh on 401
  if (res.status === 401 && accessToken) {
    const refreshed = await refreshToken();
    if (refreshed) {
      headers["Authorization"] = `Bearer ${accessToken}`;
      res = await fetch(url, { ...options, headers, credentials: "include" });
    } else {
      logout();
      return null;
    }
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || "Request failed");
  }
  return res.json();
}

async function refreshToken() {
  try {
    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: "POST",
      credentials: "include",
    });
    if (!res.ok) return false;
    const data = await res.json();
    accessToken = data.accessToken;
    return true;
  } catch {
    return false;
  }
}

async function handleLogin(event) {
  event.preventDefault();
  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginPassword").value;
  const errorEl = document.getElementById("loginError");
  const button = document.getElementById("loginButton");

  errorEl.hidden = true;
  button.disabled = true;
  button.innerHTML = '<i data-lucide="loader-2"></i><span>Signing in...</span>';
  window.lucide?.createIcons();

  try {
    const data = await api("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    if (!data) throw new Error("Login failed");
    accessToken = data.accessToken;
    currentUser = data.user;
    showApp();
  } catch (err) {
    errorEl.textContent = err.message || "Invalid email or password.";
    errorEl.hidden = false;
  } finally {
    button.disabled = false;
    button.innerHTML = '<i data-lucide="log-in"></i><span>Sign In</span>';
    window.lucide?.createIcons();
  }
}

async function logout() {
  try {
    await fetch(`${API_BASE}/auth/logout`, { method: "POST", credentials: "include" });
  } catch { /* ignore */ }
  accessToken = null;
  currentUser = null;
  document.getElementById("loginScreen").hidden = false;
  document.getElementById("appShell").hidden = true;
  document.getElementById("loginEmail").value = "";
  document.getElementById("loginPassword").value = "";
  document.getElementById("loginError").hidden = true;
}

async function showApp() {
  document.getElementById("loginScreen").hidden = true;
  document.getElementById("appShell").hidden = false;

  // Show user info in sidebar
  const userInfoEl = document.getElementById("userInfo");
  if (userInfoEl && currentUser) {
    userInfoEl.innerHTML = `
      <div class="user-info-name">${escapeHtml(currentUser.name)}</div>
      <div class="user-info-role">${escapeHtml(currentUser.role)}</div>
    `;
  }

  // Load state from API
  try {
    const data = await api("/dashboard");
    if (data) {
      state = normalizeStateData({
        runDate: new Date().toISOString().split("T")[0],
        clientImport: CLIENT_SEED.metadata || null,
        ...data,
      });
      saveState(); // Cache locally for offline fallback
    }
  } catch {
    // API unavailable — state stays as empty default
  }

  render();
}

const COMPANY = {
  name: "LoveToBag",
  legalName: "LOVETOBAG ACCESSORIES PRIVATE LIMITED",
  gst: "CIN: U74900DL2014PTC407344",
  address: "113-A-1 Ground and First Floor, Shahpur Jat, South Delhi",
  phone: "+91-9810073830",
  email: "ayushi@lovetobag.com"
};

const MODULES = [
  { id: "dashboard", label: "Dashboard", icon: "layout-dashboard", kicker: "Dashboard", title: "Today's operating queue", group: "Primary" },
  { id: "sales", label: "Sales Orders", icon: "sheet", kicker: "Sales Orders", title: "SO entry and order sheet", group: "Primary" },
  { id: "wipPo", label: "WIP PO", icon: "clipboard-list", kicker: "WIP PO", title: "WIP vendor orders and confirmations", group: "Primary" },
  { id: "jwPo", label: "JW PO", icon: "file-stack", kicker: "JW PO", title: "Job work orders and confirmations", group: "Primary" },
  { id: "wipInward", label: "WIP Inward", icon: "package-check", kicker: "WIP Inward", title: "Receive WIP goods and create JW work", group: "Primary" },
  { id: "jwInward", label: "JW Inward", icon: "package-open", kicker: "JW Inward", title: "Receive JW goods and update stock", group: "Primary" },
  { id: "barcodes", label: "Barcode Batches", icon: "barcode", kicker: "Barcode Batches", title: "Generated barcode batches by inward record", group: "Primary" },
  { id: "inventory", label: "Inventory", icon: "boxes", kicker: "Inventory", title: "SKU setup and stock view", group: "Primary" },
  { id: "invoice", label: "Dispatch & Invoice", icon: "receipt-text", kicker: "Dispatch & Invoice", title: "Approve dispatch and generate customer invoice", group: "Primary" },
  { id: "billing", label: "POS Billing", icon: "scan-barcode", kicker: "POS Billing", title: "Scan barcode and create simple counter invoice", group: "Secondary" },
  { id: "payments", label: "Finance", icon: "indian-rupee", kicker: "Finance", title: "Vendor payouts and ledger", group: "Secondary" },
  { id: "returns", label: "Returns", icon: "undo-2", kicker: "Returns", title: "Cancellation and return approvals", group: "Secondary" },
  { id: "whatsapp", label: "Vendor Messages", icon: "message-circle", kicker: "Vendor Messages", title: "Vendor production batches", group: "Admin" },
  { id: "masters", label: "Masters", icon: "database", kicker: "Masters", title: "Vendor setup", group: "Admin" },
  { id: "settings", label: "Settings", icon: "settings", kicker: "Settings", title: "User management and system settings", group: "Admin", adminOnly: true }
];

const CANCELLATION_REASONS = [
  "Customer changed mind",
  "Delay in Dispatch",
  "Product not available. Initiate refund",
  "Customer did not answer the confirmation call",
  "Payment pending / failed",
  "Duplicate order placed / Order placed by mistake",
  "Pincode not serviceable",
  "Delivery Refused by Customer",
  "Wrong Name / address given by LTB",
  "Wrong Name / address given by customer",
  "Customer did not like the product",
  "Damaged product sent to customer",
  "Difference in the image and product",
  "Premises closed",
  "Exchange"
];

const seedState = {
  runDate: CLIENT_SEED.runDate || "2026-06-16",
  clientImport: CLIENT_SEED.metadata || null,
  customers: CLIENT_SEED.customers || [],
  skus: CLIENT_SEED.skus || [],
  vendors: CLIENT_SEED.vendors || [],
  salesOrders: CLIENT_SEED.salesOrders || [],
  purchaseOrders: CLIENT_SEED.purchaseOrders || [],
  bufferTransfers: [],
  whatsappOutbox: [],
  receipts: [],
  barcodes: [],
  invoices: [],
  posInvoices: [],
  payments: [],
  cancellationRequests: [],
  ledger: CLIENT_SEED.ledger || []
};

let state = normalizeStateData(clone(seedState));
let activeModule = "dashboard";
let activePoQueue = "wip";
let activePoStatusFilter = "all";
let searchQueries = {
  sales: "",
  wipPo: "",
  jwPo: ""
};
let returnOrderSearch = "";
let selectedReturnSoId = "";

const els = {};

document.addEventListener("DOMContentLoaded", async () => {
  cacheElements();
  initializeTheme();
  bindEvents();

  // Try auto-login via refresh token
  const refreshed = await refreshToken();
  if (refreshed) {
    // Fetch user info
    try {
      const data = await api("/auth/refresh", { method: "POST" });
      // We already have the token from refreshToken(), just need user info
    } catch { /* ignore */ }

    // We have a valid token but need user info — fetch from a lightweight endpoint
    try {
      const users = await api("/users");
      // If this succeeds, user is admin — use token payload
    } catch { /* non-admin, that's fine */ }

    // Decode user from JWT payload (it's not encrypted, just signed)
    try {
      const payload = JSON.parse(atob(accessToken.split(".")[1]));
      currentUser = { id: payload.sub, email: payload.email, role: payload.role, name: payload.name };
    } catch { /* ignore */ }

    if (currentUser) {
      showApp();
      return;
    }
  }

  // No valid session — show login
  document.getElementById("loginScreen").hidden = false;
  document.getElementById("appShell").hidden = true;
  // state stays as empty default until login succeeds
  window.lucide?.createIcons();
});

function cacheElements() {
  els.moduleNav = document.getElementById("moduleNav");
  els.moduleKicker = document.getElementById("moduleKicker");
  els.moduleTitle = document.getElementById("moduleTitle");
  els.runDate = document.getElementById("runDate");
  els.logoutButton = document.getElementById("logoutButton");
  els.loginForm = document.getElementById("loginForm");
  els.summaryStats = document.getElementById("summaryStats");
  els.viewRoot = document.getElementById("viewRoot");
  els.proofDialog = document.getElementById("proofDialog");
  els.proofFrame = document.getElementById("proofFrame");
  els.proofTitle = document.getElementById("proofTitle");
  els.printProof = document.getElementById("printProof");
  els.drawerBackdrop = document.getElementById("drawerBackdrop");
  els.workDrawer = document.getElementById("workDrawer");
  els.drawerTitle = document.getElementById("drawerTitle");
  els.drawerBody = document.getElementById("drawerBody");
  els.closeDrawer = document.getElementById("closeDrawer");
  els.themeToggle = document.getElementById("themeToggle");
  els.confirmDialog = document.getElementById("confirmDialog");
  els.confirmTitle = document.getElementById("confirmTitle");
  els.confirmMessage = document.getElementById("confirmMessage");
  els.confirmOk = document.getElementById("confirmOk");
  els.confirmCancel = document.getElementById("confirmCancel");
}

function bindEvents() {
  els.moduleNav.addEventListener("click", (event) => {
    const button = event.target.closest("[data-module]");
    if (!button) return;
    activeModule = button.dataset.module;
    render();
  });

  els.runDate.addEventListener("change", () => {
    state.runDate = els.runDate.value;
    saveState();
    render();
  });

  // Login form handler
  els.loginForm?.addEventListener("submit", handleLogin);

  // Logout handler
  els.logoutButton?.addEventListener("click", logout);

  els.themeToggle?.addEventListener("click", () => {
    document.body.classList.toggle("light-mode");
    const mode = document.body.classList.contains("light-mode") ? "light" : "dark";
    localStorage.setItem(THEME_KEY, mode);
    updateThemeToggle();
    window.lucide?.createIcons();
  });

  document.body.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const { action } = button.dataset;
    if (action === "open-so-form") {
      activeModule = "sales";
      render();
      openDrawer("New Sales Order", renderSalesOrderForm());
      setTimeout(() => document.getElementById("soCustomerName")?.focus(), 0);
    }
    if (action === "open-sku-form") {
      activeModule = "inventory";
      render();
      openDrawer("Add SKU", renderSkuForm());
      setTimeout(() => document.getElementById("skuId")?.focus(), 0);
    }
    if (action === "open-vendor-form") {
      activeModule = "masters";
      render();
      openDrawer("Add Vendor", renderVendorForm());
      setTimeout(() => document.getElementById("vendorName")?.focus(), 0);
    }
    if (action === "set-po-view") {
      activePoQueue = button.dataset.poView || "wip";
      render();
    }
    if (action === "set-po-status-filter") {
      activePoStatusFilter = button.dataset.poStatusFilter || "all";
      render();
    }
    if (action === "apply-search-suggestion") {
      const scope = button.dataset.searchScope;
      if (scope && Object.prototype.hasOwnProperty.call(searchQueries, scope)) {
        searchQueries[scope] = button.dataset.searchValue || "";
        render();
      }
    }
    if (action === "open-return-for-so") {
      selectedReturnSoId = button.dataset.soId || "";
      returnOrderSearch = selectedReturnSoId;
      activeModule = "returns";
      render();
      openDrawer("Return / Cancellation", renderCancellationForm());
    }
    if (action === "open-return-form") {
      selectedReturnSoId = "";
      returnOrderSearch = "";
      activeModule = "returns";
      render();
      openDrawer("Return / Cancellation", renderCancellationForm());
    }
    if (action === "select-return-order") {
      selectedReturnSoId = button.dataset.soId || "";
      returnOrderSearch = selectedReturnSoId;
      els.drawerBody.innerHTML = renderCancellationForm();
      window.lucide?.createIcons();
    }
    if (action === "add-so") addSalesOrder();
    if (action === "confirm-vendor") {
      const whatsappUrl = getConfirmVendorWhatsAppUrl(button.dataset.poId);
      if (button.tagName === "A" && whatsappUrl) button.href = whatsappUrl;
      if (!confirmVendor(button.dataset.poId)) event.preventDefault();
    }
    if (action === "apply-buffer") applyBufferMatch(button.dataset.poId);
    if (action === "cancel-po") cancelPurchaseOrder(button.dataset.poId);
    if (action === "receive-po") receivePurchaseOrder(button.dataset.poId);
    if (action === "create-invoice") createInvoice(button.dataset.soId);
    if (action === "create-pos-invoice") createPosInvoice();
    if (action === "pay-vendor") payVendor(button.dataset.ledgerId);
    if (action === "add-customer") addCustomer();
    if (action === "remove-customer") removeCustomer(button.dataset.customerId);
    if (action === "restore-customer") restoreCustomer(button.dataset.customerId);
    if (action === "add-sku") addSku();
    if (action === "add-vendor") addVendor();
    if (action === "request-cancel") createCancellationRequest();
    if (action === "approve-request") approveCancellationRequest(button.dataset.requestId);
    if (action === "download-so-sheet") downloadSalesOrderSheet();
    if (action === "download-po-sheet") downloadPoSheet(button.dataset.filter || "all");
    if (action === "view-barcode-batch") showBarcodeBatchDrawer(button.dataset.receiptId);
    if (action === "download-barcode-batch") downloadBarcodeBatch(button.dataset.receiptId);
    if (action === "print-barcode-batch") showBarcodeLabelProof(button.dataset.receiptId);
    if (action === "show-so-proof") showSalesOrderProof(button.dataset.soId);
    if (action === "show-po-proof") showPurchaseOrderProof(button.dataset.poId);
    if (action === "show-invoice-proof") showInvoiceProof(button.dataset.invoiceId);
    if (action === "copy-wa") copyWhatsAppMessage(button.dataset.messageId);
  });

  document.body.addEventListener("input", (event) => {
    const returnSearchInput = event.target.closest("[data-action='search-return-order']");
    if (returnSearchInput) {
      const cursor = returnSearchInput.selectionStart;
      returnOrderSearch = returnSearchInput.value;
      selectedReturnSoId = "";
      els.drawerBody.innerHTML = renderCancellationForm();
      window.lucide?.createIcons();
      setTimeout(() => {
        const nextInput = document.getElementById("returnOrderSearch");
        nextInput?.focus();
        if (typeof cursor === "number") nextInput?.setSelectionRange(cursor, cursor);
      }, 0);
      return;
    }

    const searchInput = event.target.closest("[data-action='search-work-queue']");
    if (searchInput) {
      const scope = searchInput.dataset.searchScope;
      if (scope && Object.prototype.hasOwnProperty.call(searchQueries, scope)) {
        const cursor = searchInput.selectionStart;
        searchQueries[scope] = searchInput.value;
        render();
        setTimeout(() => {
          const nextInput = document.getElementById(searchInput.id);
          nextInput?.focus();
          if (typeof cursor === "number") nextInput?.setSelectionRange(cursor, cursor);
        }, 0);
      }
      return;
    }

    const input = event.target.closest("[data-action='filter-barcode-list']");
    if (!input) return;
    filterBarcodeDrawer(input);
  });

  document.body.addEventListener("click", (event) => {
    const trigger = event.target.closest(".dropdown-trigger");
    if (trigger) {
      const menu = trigger.closest(".dropdown-wrap")?.querySelector(".dropdown-menu");
      const isOpen = menu?.classList.contains("open");
      document.querySelectorAll(".dropdown-menu.open").forEach((item) => item.classList.remove("open"));
      document.querySelectorAll(".dropdown-trigger[aria-expanded='true']").forEach((item) => item.setAttribute("aria-expanded", "false"));
      if (menu && !isOpen) {
        menu.classList.add("open");
        trigger.setAttribute("aria-expanded", "true");
      }
      return;
    }
    if (!event.target.closest(".dropdown-wrap")) {
      document.querySelectorAll(".dropdown-menu.open").forEach((item) => item.classList.remove("open"));
      document.querySelectorAll(".dropdown-trigger[aria-expanded='true']").forEach((item) => item.setAttribute("aria-expanded", "false"));
    }
  });

  els.printProof.addEventListener("click", () => {
    const frameWindow = els.proofFrame.contentWindow;
    if (!frameWindow) return;
    frameWindow.focus();
    frameWindow.print();
  });

  els.closeDrawer.addEventListener("click", closeDrawer);
  els.drawerBackdrop.addEventListener("click", closeDrawer);
}

function openDrawer(title, html) {
  els.drawerTitle.textContent = title;
  els.drawerBody.innerHTML = html;
  els.drawerBackdrop.hidden = false;
  els.workDrawer.setAttribute("aria-hidden", "false");
  els.workDrawer.classList.add("open");
  document.body.classList.add("drawer-open");
  window.lucide?.createIcons();
}

function closeDrawer() {
  els.workDrawer.classList.remove("open");
  els.workDrawer.setAttribute("aria-hidden", "true");
  els.drawerBackdrop.hidden = true;
  els.drawerBody.innerHTML = "";
  document.body.classList.remove("drawer-open");
}

function showConfirm(title, message) {
  return new Promise((resolve) => {
    els.confirmTitle.textContent = title;
    els.confirmMessage.textContent = message;
    els.confirmDialog.showModal();
    window.lucide?.createIcons({ nodes: [els.confirmDialog] });

    function cleanup() {
      els.confirmOk.removeEventListener("click", onOk);
      els.confirmCancel.removeEventListener("click", onCancel);
      els.confirmDialog.removeEventListener("cancel", onCancel);
      els.confirmDialog.close();
    }
    function onOk() { cleanup(); resolve(true); }
    function onCancel() { cleanup(); resolve(false); }

    els.confirmOk.addEventListener("click", onOk);
    els.confirmCancel.addEventListener("click", onCancel);
    els.confirmDialog.addEventListener("cancel", onCancel);
  });
}

function initializeTheme() {
  const stored = localStorage.getItem(THEME_KEY);
  if (stored === "light") document.body.classList.add("light-mode");
  updateThemeToggle();
}

function updateThemeToggle() {
  if (!els.themeToggle) return;
  const isLight = document.body.classList.contains("light-mode");
  els.themeToggle.innerHTML = isLight ? `<i data-lucide="moon"></i>` : `<i data-lucide="sun"></i>`;
  els.themeToggle.title = isLight ? "Switch to dark mode" : "Switch to light mode";
  els.themeToggle.setAttribute("aria-label", els.themeToggle.title);
}

function loadState() {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (!stored) return normalizeStateData(clone(seedState));
  try {
    const parsed = JSON.parse(stored);
    if (!parsed.salesOrders || !parsed.purchaseOrders || !parsed.vendors) return normalizeStateData(clone(seedState));
    parsed.clientImport ||= CLIENT_SEED.metadata || null;
    parsed.customers ||= [];
    parsed.skus ||= [];
    parsed.whatsappOutbox ||= [];
    parsed.receipts ||= [];
    parsed.bufferTransfers ||= [];
    parsed.barcodes ||= [];
    parsed.invoices ||= [];
    parsed.posInvoices ||= [];
    parsed.payments ||= [];
    parsed.cancellationRequests ||= [];
    parsed.ledger ||= [];
    return normalizeStateData(parsed);
  } catch {
    return normalizeStateData(clone(seedState));
  }
}

function normalizeStateData(nextState) {
  nextState.vendors ||= [];
  nextState.purchaseOrders ||= [];
  nextState.receipts ||= [];
  nextState.salesOrders ||= [];

  nextState.vendors.forEach((vendor) => {
    const stages = vendor.stageTypes?.length ? vendor.stageTypes : ["JW"];
    vendor.stageTypes = Array.from(new Set(stages.map(normalizeStage)));
  });

  nextState.purchaseOrders.forEach((po) => {
    po.stage = normalizeStage(po.stage);
    po.status = normalizeWorkflowStatus(po.status);
  });

  nextState.receipts.forEach((receipt) => {
    receipt.stage = normalizeStage(receipt.stage);
  });

  nextState.salesOrders.forEach((order) => {
    order.status = normalizeWorkflowStatus(order.status);
  });

  return nextState;
}

function normalizeWorkflowStatus(status) {
  const legacyStage = ["Fab", "rication"].join("");
  return String(status || "")
    .replaceAll(legacyStage, "JW")
    .replaceAll(legacyStage.toLowerCase(), "JW");
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

async function refreshState() {
  try {
    const data = await api("/dashboard");
    if (data) {
      state = normalizeStateData({
        runDate: state.runDate || new Date().toISOString().split("T")[0],
        clientImport: CLIENT_SEED.metadata || null,
        ...data,
      });
      saveState();
    }
  } catch {
    // Silently fall back to current state
  }
  render();
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function render() {
  const module = MODULES.find((item) => item.id === activeModule) || MODULES[0];
  els.runDate.value = state.runDate;
  els.moduleKicker.textContent = module.kicker;
  els.moduleTitle.textContent = module.title;
  renderNav();
  renderSummary();
  renderView();
  window.lucide?.createIcons();
}

function renderNav() {
  let group = "";
  const visibleModules = MODULES.filter((m) => !m.adminOnly || (currentUser && currentUser.role === "ADMIN"));
  els.moduleNav.innerHTML = visibleModules.map((module) => {
    const label = module.group !== group ? `<span class="nav-group-label">${escapeHtml(module.group)}</span>` : "";
    group = module.group;
    return `
      ${label}
      <button class="nav-button ${module.id === activeModule ? "active" : ""}" data-module="${module.id}" type="button">
        <i data-lucide="${module.icon}"></i>
        <span>${escapeHtml(module.label)}</span>
      </button>
    `;
  }).join("");
}

function getDerived() {
  const customersById = new Map(state.customers.map((customer) => [customer.id, customer]));
  const skusById = new Map(state.skus.map((sku) => [sku.id, sku]));
  const vendorsById = new Map(state.vendors.map((vendor) => [vendor.id, vendor]));
  const posBySo = groupBy(state.purchaseOrders, "soId");
  const invoicesBySo = new Map(state.invoices.map((invoice) => [invoice.soId, invoice]));
  const barcodesBySo = groupBy(state.barcodes, "soId");
  const requestsBySo = groupBy(state.cancellationRequests, "soId");

  const orderViews = state.salesOrders.map((so) => {
    const customer = getOrderCustomer(so, customersById);
    const sku = skusById.get(so.skuId);
    const linkedPOs = (posBySo.get(so.id) || []).map((po) => ({
      ...po,
      sku: skusById.get(po.skuId),
      vendor: vendorsById.get(po.vendorId)
    }));
    const totals = calculateOrderTotals(so, sku);
    const pendingPOs = linkedPOs.filter((po) => po.status === "Vendor Pending");
    const confirmedPOs = linkedPOs.filter((po) => ["Confirmed", "In Production"].includes(po.status));
    const receivedPOs = linkedPOs.filter((po) => po.status === "Received");
    const cancelledPOs = linkedPOs.filter((po) => po.status === "Cancelled");
    const deliveryDate = parseDate(so.expectedDeliveryDate);
    const poDeadline = addDays(deliveryDate, -7);
    const daysToDeadline = daysBetween(parseDate(state.runDate), poDeadline);
    const invoice = invoicesBySo.get(so.id);
    const request = (requestsBySo.get(so.id) || [])[0];
    const readyForInvoice = linkedPOs.length > 0
      && linkedPOs.every((po) => po.status === "Received" || po.status === "Cancelled")
      && receivedPOs.length > 0
      && !invoice
      && so.status !== "Cancelled";

    return {
      ...so,
      customer,
      sku,
      linkedPOs,
      pendingPOs,
      confirmedPOs,
      receivedPOs,
      cancelledPOs,
      invoice,
      request,
      barcodes: barcodesBySo.get(so.id) || [],
      totals,
      deliveryDate,
      poDeadline,
      daysToDeadline,
      readyForInvoice
    };
  }).sort((left, right) => parseDate(left.expectedDeliveryDate) - parseDate(right.expectedDeliveryDate));

  const poViews = state.purchaseOrders.map((po) => {
    const so = state.salesOrders.find((order) => order.id === po.soId);
    return {
      ...po,
      so,
      customer: so ? getOrderCustomer(so, customersById) : null,
      sku: skusById.get(po.skuId),
      vendor: vendorsById.get(po.vendorId)
    };
  }).sort((left, right) => {
    const leftDate = left.so?.expectedDeliveryDate || left.expectedReadyDate || left.poDate;
    const rightDate = right.so?.expectedDeliveryDate || right.expectedReadyDate || right.poDate;
    return parseDate(leftDate) - parseDate(rightDate);
  });

  return { customersById, skusById, vendorsById, orderViews, poViews };
}

function renderSummary() {
  const { orderViews, poViews } = getDerived();
  const pendingPOs = poViews.filter((po) => po.status === "Vendor Pending");
  const wipPending = pendingPOs.filter((po) => getPoStage(po) === "WIP");
  const jwPending = pendingPOs.filter((po) => getPoStage(po) === "JW");
  const confirmedQty = poViews.filter((po) => ["Confirmed", "In Production"].includes(po.status)).reduce((sum, po) => sum + Number(po.quantity || 0), 0);
  const readyToInvoice = orderViews.filter((order) => order.readyForInvoice);

  els.summaryStats.innerHTML = [
    statPanel("WIP Pending", wipPending.length, `${sumBy(wipPending, "quantity")} pcs`),
    statPanel("JW Pending", jwPending.length, `${sumBy(jwPending, "quantity")} pcs`),
    statPanel("Vendor Confirmed", confirmedQty, "pcs"),
    statPanel("Ready Dispatch", readyToInvoice.length, "orders")
  ].join("");
}

function renderView() {
  const renderers = {
    dashboard: renderDashboard,
    sales: renderSales,
    wipPo: () => renderPurchaseOrders("WIP"),
    jwPo: () => renderPurchaseOrders("JW"),
    whatsapp: renderWhatsApp,
    wipInward: () => renderInward("WIP"),
    jwInward: () => renderInward("JW"),
    barcodes: renderBarcodeBatchesModule,
    invoice: renderInvoice,
    billing: renderPosBilling,
    inventory: renderInventory,
    payments: renderPayments,
    returns: renderReturns,
    masters: renderMasters,
    settings: renderSettings
  };
  els.viewRoot.innerHTML = (renderers[activeModule] || renderDashboard)();
  window.lucide?.createIcons();
}

function renderDashboard() {
  const { orderViews, poViews } = getDerived();
  const pendingPOs = poViews.filter((po) => po.status === "Vendor Pending");
  const receiptQueue = poViews.filter((po) => ["Confirmed", "In Production"].includes(po.status));
  const invoiceQueue = orderViews.filter((order) => order.readyForInvoice);
  const priorityReceiptQueue = receiptQueue
    .slice()
    .sort((left, right) => parseDate(left.expectedReadyDate || left.poDate) - parseDate(right.expectedReadyDate || right.poDate));

  return `
    ${renderClientImportPanel()}

    <section class="section-panel">
      <div class="section-header">
        <div>
          <h3>Vendor Selection</h3>
        </div>
        <button class="primary-button" data-action="open-so-form" type="button">
          <i data-lucide="file-plus-2"></i><span>Create SO</span>
        </button>
      </div>
      <div class="section-body">
        ${pendingPOs.length ? renderPoTable(pendingPOs, { vendorControls: true, limit: 40 }) : emptyState("Vendor confirmations clear", "Client sheet POs already have vendors mapped. New SOs that need a vendor will appear here.")}
      </div>
    </section>

    ${receiptQueue.length ? `
      <section class="section-panel">
        <div class="section-header">
          <div>
            <h3>Vendor Backlog by Workshop</h3>
          </div>
          <span class="badge badge-amber">${sumBy(receiptQueue, "quantity")} pcs due</span>
        </div>
        <div class="section-body">
          ${renderVendorQueueCards(receiptQueue)}
        </div>
      </section>
    ` : ""}

    <section class="section-panel">
      <div class="section-header">
        <div>
          <h3>Flow Status</h3>
        </div>
      </div>
      <div class="section-body">
        ${renderFlowStatusTable([
          { step: "SO Captured", count: `${state.salesOrders.length} orders`, status: "Open" },
          { step: "WIP PO", count: `${pendingPOs.filter((po) => getPoStage(po) === "WIP").length} pending`, status: "Vendor Pending" },
          { step: "Vendor WA", count: `${state.whatsappOutbox.length} batches`, status: "Confirmed" },
          { step: "JW PO", count: `${pendingPOs.filter((po) => getPoStage(po) === "JW").length} pending`, status: "Vendor Pending" },
          { step: "Barcode", count: `${state.barcodes.length} units`, status: "Received" },
          { step: "Invoice", count: `${invoiceQueue.length} ready`, status: "Ready" },
          { step: "POS", count: `${state.posInvoices.length} bills`, status: "Paid" }
        ])}
      </div>
    </section>

    <section class="section-panel">
      <div class="section-header">
        <div>
          <h3>Inward Queue</h3>
        </div>
        <span class="badge badge-gray">${receiptQueue.length} open POs</span>
      </div>
      <div class="section-body">
        ${receiptQueue.length ? renderPoTable(priorityReceiptQueue, { compact: true, limit: 40 }) : emptyState("No dispatch blockers", "Nothing is waiting for inward right now.")}
      </div>
    </section>

    ${state.bufferTransfers.length ? `
      <section class="section-panel">
        <div class="section-header">
          <div>
            <h3>Recent Buffer Match</h3>
          </div>
          <span class="badge badge-teal">${state.bufferTransfers.length} transfer</span>
        </div>
        <div class="section-body">
          ${renderBufferTransferTable()}
        </div>
      </section>
    ` : ""}
  `;
}

function renderClientImportPanel() {
  const meta = state.clientImport;
  if (!meta) return "";
  return `
    <section class="client-import-strip" aria-label="Client sheet import status">
      <div>
        <span class="eyebrow">Client Sheet Loaded</span>
        <strong>SO & PO & SKU Code Sheet</strong>
      </div>
      <div class="ops-metric-row">
        <span><strong>${Number(meta.soPendingRows || 0)}</strong> SO pending</span>
        <span><strong>${Number(meta.poPendingRows || 0)}</strong> PO pending</span>
        <span><strong>${Number(meta.skuRows || state.skus.length)}</strong> SKU codes</span>
        <span><strong>${Number(meta.vendorCount || state.vendors.length)}</strong> vendors</span>
      </div>
    </section>
  `;
}

function renderVendorQueueCards(pos) {
  const grouped = Array.from(groupBy(pos, "vendorId").entries())
    .map(([vendorId, rows]) => {
      const vendor = getVendor(vendorId);
      const overdue = rows.filter((po) => parseDate(po.expectedReadyDate || po.poDate) < parseDate(state.runDate)).length;
      return {
        vendorId,
        vendorName: vendor?.name || "Vendor not mapped",
        rows,
        qty: sumBy(rows, "quantity"),
        overdue
      };
    })
    .sort((left, right) => right.qty - left.qty)
    .slice(0, 8);

  return `
    <div class="vendor-queue-grid">
      ${grouped.map((item) => `
        <article class="vendor-queue-card">
          <span>${escapeHtml(item.vendorName)}</span>
          <strong>${item.qty} pcs</strong>
          <div>
            ${badge(`${item.rows.length} PO lines`, "gray")}
            ${item.overdue ? badge(`${item.overdue} overdue`, "amber") : badge("On schedule", "green")}
          </div>
        </article>
      `).join("")}
    </div>
  `;
}

function renderSearchBar(scope, placeholder, visibleCount, totalCount, suggestions = []) {
  const value = searchQueries[scope] || "";
  return `
    <div class="ops-search-wrap">
      <div class="ops-search">
        <i data-lucide="search"></i>
        <input
          id="search-${escapeHtml(scope)}"
          data-action="search-work-queue"
          data-search-scope="${escapeHtml(scope)}"
          type="search"
          value="${escapeHtml(value)}"
          placeholder="${escapeHtml(placeholder)}"
          autocomplete="off"
        />
        <span>${Number(visibleCount)} / ${Number(totalCount)}</span>
      </div>
      ${value && suggestions.length ? `
        <div class="search-suggestions" aria-label="Search matches">
          ${suggestions.slice(0, 5).map((item) => `
            <button class="search-suggestion" data-action="apply-search-suggestion" data-search-scope="${escapeHtml(scope)}" data-search-value="${escapeHtml(item.value)}" type="button">
              <strong>${escapeHtml(item.title)}</strong>
              <span>${escapeHtml(item.meta)}</span>
            </button>
          `).join("")}
        </div>
      ` : ""}
    </div>
  `;
}

function buildSalesSearchSuggestions(orders) {
  return orders.slice(0, 5).map((order) => ({
    value: order.id,
    title: `${order.id} / ${order.customer?.name || order.customerName || "Customer"}`,
    meta: `${order.sku?.id || order.skuId} / ${order.status}`
  }));
}

function buildPoSearchSuggestions(pos) {
  return pos.slice(0, 5).map((po) => ({
    value: po.id,
    title: `${po.id} / ${po.vendor?.name || "Vendor pending"}`,
    meta: `${po.so?.id || po.clientOrderRef || "-"} / ${po.sku?.id || po.skuId} / ${po.status}`
  }));
}

function filterSalesOrders(orders, query) {
  return filterBySearch(orders, query, (order) => [
    order.id,
    order.ltbOrderNo,
    order.customer?.number,
    order.customer?.name,
    order.customer?.phone,
    order.customerName,
    order.sku?.id,
    order.sku?.designName,
    order.skuId,
    order.status,
    order.source,
    order.clientPoRef,
    order.clientVendorName,
    order.clientStatus,
    order.expectedDeliveryDate,
    order.orderDate
  ]);
}

function filterPurchaseOrders(pos, query) {
  return filterBySearch(pos, query, (po) => [
    po.id,
    po.clientPoNo,
    po.so?.id,
    po.clientOrderRef,
    po.customer?.name,
    po.clientCustomerName,
    po.sku?.id,
    po.sku?.designName,
    po.skuId,
    po.vendor?.name,
    po.status,
    getStageLabel(getPoStage(po)),
    po.poDate,
    po.expectedReadyDate,
    po.clientOverdue,
    po.clientSource
  ]);
}

function filterBySearch(items, query, collectValues) {
  const terms = normalizeSearch(query).split(" ").filter(Boolean);
  if (!terms.length) return items;
  return items.filter((item) => {
    const haystack = normalizeSearch(collectValues(item).filter(Boolean).join(" "));
    return terms.every((term) => haystack.includes(term));
  });
}

function normalizeSearch(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function renderSales() {
  const { orderViews } = getDerived();
  const filteredOrders = filterSalesOrders(orderViews, searchQueries.sales);
  const stockReady = filteredOrders.filter((order) => order.status === "Stock Available").length;
  const vendorProgress = filteredOrders.filter((order) => ["Vendor In Progress", "Panel Pending", "QC Pending"].includes(order.status)).length;
  return `
    <section class="work-surface">
      <div class="surface-toolbar">
        <div>
          <h3>Sales Orders</h3>
          <span>${filteredOrders.length} shown from ${orderViews.length} client records / ${stockReady} stock-ready / ${vendorProgress} in production follow-up</span>
        </div>
        <div class="row-actions">
          <button class="primary-button" data-action="open-so-form" type="button">
            <i data-lucide="file-plus-2"></i><span>New SO</span>
          </button>
        </div>
      </div>
      ${renderSearchBar("sales", "Search SO number, customer, SKU, vendor, status", filteredOrders.length, orderViews.length, buildSalesSearchSuggestions(filteredOrders))}
      ${renderSalesOrderTable(filteredOrders, { limit: 160 })}
    </section>
  `;
}

function renderSalesOrderForm() {
  const defaultSku = state.skus[0];
  return `
    <form id="soForm" class="form-grid">
      <label class="field">
        Customer
        <input id="soCustomerName" type="text" placeholder="Customer name" />
      </label>
      <label class="field">
        Customer phone
        <input id="soCustomerPhone" type="tel" placeholder="+91 90000 00000" />
      </label>
      <label class="field">
        Source
        <select id="soSource">
          ${["WhatsApp", "Instagram", "Facebook", "Email", "Call", "Website", "B2B PO"].map((source) => `<option value="${source}">${source}</option>`).join("")}
        </select>
      </label>
      <label class="field">
        SKU / Design
        <select id="soSku">
          ${state.skus.length
            ? state.skus.map((sku) => `<option value="${escapeHtml(sku.id)}">${escapeHtml(sku.id)} - ${escapeHtml(sku.designName)}</option>`).join("")
            : `<option value="">Add SKU in Inventory first</option>`}
        </select>
      </label>
      <label class="field">
        Quantity
        <input id="soQty" type="number" min="1" step="1" value="1" />
      </label>
      <label class="field">
        Customer expected delivery
        <input id="soDelivery" type="date" min="${escapeHtml(state.runDate)}" value="${formatInputDate(addDays(parseDate(state.runDate), 7))}" />
      </label>
      <label class="field">
        Delivery mode
        <select id="soDeliveryMode">
          ${["Courier", "Hand Delivery", "Customer Pickup", "Marketplace Logistics"].map((mode) => `<option value="${mode}">${mode}</option>`).join("")}
        </select>
      </label>
      <label class="field">
        Sale price
        <input id="soSalePrice" type="number" min="0" step="1" value="${defaultSku?.salePrice || 0}" />
      </label>
      <label class="field">
        Discount
        <input id="soDiscount" type="number" min="0" step="1" value="0" />
      </label>
      <label class="field">
        Advance mode
        <select id="soAdvanceMode">
          ${["UPI", "Card", "Cash", "COD", "Credit"].map((mode) => `<option value="${mode}">${mode}</option>`).join("")}
        </select>
      </label>
      <label class="field">
        Advance amount
        <input id="soAdvance" type="number" min="0" step="1" value="0" />
      </label>
      <label class="field">
        Monogram
        <input id="soMonogram" type="text" placeholder="Optional" />
      </label>
      <label class="field">
        First call
        <select id="soFirstCall">
          <option value="Done">Done</option>
          <option value="Pending">Pending</option>
        </select>
      </label>
      <label class="field span-2">
        Customer details
        <textarea id="soCustomerDetails" placeholder="Email, GST, address or any customer note"></textarea>
      </label>
      <label class="field span-2">
        Special instructions
        <textarea id="soInstructions" placeholder="Packing, dispatch, keepsake note or custom instruction"></textarea>
      </label>
      <div class="form-actions span-2">
        <button class="primary-button" data-action="add-so" type="button">
          <i data-lucide="save"></i><span>Submit SO and Auto Create WIP PO</span>
        </button>
        <span class="subtext">Auto WIP PO will appear on Dashboard with vendor selection pending.</span>
      </div>
    </form>
  `;
}

function renderPurchaseOrders(stage) {
  const { poViews } = getDerived();
  const normalizedStage = normalizeStage(stage);
  const scope = normalizedStage === "WIP" ? "wipPo" : "jwPo";
  const stageRows = poViews.filter((po) => getPoStage(po) === normalizedStage);
  const filteredRows = filterPurchaseOrders(stageRows, searchQueries[scope]);
  const queueMap = {
    all: { label: "All", rows: filteredRows },
    pending: { label: "Vendor Pending", rows: filteredRows.filter((po) => po.status === "Vendor Pending") },
    confirmed: { label: "Confirmed", rows: filteredRows.filter((po) => ["Confirmed", "In Production", "Received"].includes(po.status)) }
  };
  const activeFilter = queueMap[activePoStatusFilter] || queueMap.all;
  const stageLabel = getStageLabel(normalizedStage);
  return `
    <section class="work-surface po-work-surface">
      <div class="surface-toolbar">
        <div>
          <h3>${stageLabel} Purchase Orders</h3>
          <span>${filteredRows.length} shown from ${stageRows.length} ${stageLabel} PO lines</span>
        </div>
      </div>
      ${renderSearchBar(scope, `Search ${stageLabel} PO, SO, vendor, SKU, status`, filteredRows.length, stageRows.length, buildPoSearchSuggestions(filteredRows))}
      <div class="filter-bar po-filter-bar">
        <span class="filter-label">Show:</span>
        ${Object.entries(queueMap).map(([id, item]) => `
          <button class="filter-chip ${activePoStatusFilter === id ? "active" : ""}" data-action="set-po-status-filter" data-po-status-filter="${id}" type="button">
            ${escapeHtml(item.label)}
          </button>
        `).join("")}
      </div>
      <div class="queue-focus">
        ${activeFilter.rows.length ? renderPoTable(activeFilter.rows, { vendorControls: true, limit: 180 }) : emptyState(`No ${stageLabel} POs`, searchQueries[scope] ? "No record matches the current search." : `${stageLabel} queue is clear.`)}
      </div>
    </section>
  `;
}

function renderBufferMatch() {
  const { poViews } = getDerived();
  const pending = poViews.filter((po) => po.status === "Vendor Pending");
  const plans = pending
    .map((po) => getBufferPlan(po.id))
    .filter((plan) => plan.coveredQty > 0);

  return `
    <section class="section-panel">
      <div class="section-header">
        <div>
          <h3>Buffer Match Queue</h3>
          <span class="subtext">Use already confirmed same-SKU production from a later SO to cover an urgent SO, then create a replacement pending PO for the original SO.</span>
        </div>
        <span class="badge badge-teal">${plans.length} matches</span>
      </div>
      <div class="section-body">
        ${plans.length ? renderBufferPlanTable(plans) : emptyState("No buffer match is available right now. A pending PO needs a later same-SKU confirmed PO to borrow from.")}
      </div>
    </section>

    <section class="section-panel">
      <div class="section-header">
        <div>
          <h3>Buffer Transfer Audit</h3>
          <span class="subtext">Every buffer action keeps source SO, target SO, original PO, replacement PO and moved quantity.</span>
        </div>
        <span class="badge badge-gray">${state.bufferTransfers.length} transfers</span>
      </div>
      <div class="section-body">
        ${state.bufferTransfers.length ? renderBufferTransferTable() : emptyState("No Buffer Match transfer has been applied yet.")}
      </div>
    </section>
  `;
}

function renderBufferPlanTable(plans) {
  return `
    <div class="table-wrap">
      <table class="row-table">
        <thead>
          <tr>
            <th>Target PO / SO</th>
            <th>Design</th>
            <th>Customer</th>
            <th>Covered</th>
            <th>Still Open</th>
            <th>Source POs</th>
            <th>Replacement</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          ${plans.map((plan) => `
            <tr>
              <td><strong>${escapeHtml(plan.target.id)}</strong><span class="subtext">${escapeHtml(plan.target.so.id)}</span></td>
              <td><strong>${escapeHtml(plan.target.sku?.designName || plan.target.skuId)}</strong><span class="subtext">${escapeHtml(plan.target.sku?.id || plan.target.skuId)}</span></td>
              <td>${escapeHtml(plan.target.customer.name)}</td>
              <td>${badge(`${plan.coveredQty} pcs`, "teal")}</td>
              <td>${plan.remainingQty} pcs</td>
              <td>
                ${plan.selected.map((item) => `
                  <span class="stack-line">
                    <strong>${escapeHtml(item.po.id)}</strong>
                    <span class="subtext">${escapeHtml(item.sourceSo.id)} / ${escapeHtml(item.po.vendor?.name || "Vendor")} / ${item.useQty} of ${item.po.quantity} pcs</span>
                  </span>
                `).join("")}
              </td>
              <td><span class="subtext">Auto pending PO for source SO</span></td>
              <td>
                <button class="primary-button" data-action="apply-buffer" data-po-id="${escapeHtml(plan.target.id)}" type="button">
                  <i data-lucide="shuffle"></i>
                  <span>Apply</span>
                </button>
              </td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderBufferTransferTable() {
  return `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Transfer</th>
            <th>Target SO</th>
            <th>Source SO</th>
            <th>Original PO</th>
            <th>Target PO</th>
            <th>Replacement PO</th>
            <th>Qty</th>
          </tr>
        </thead>
        <tbody>
          ${state.bufferTransfers.slice().reverse().map((transfer) => `
            <tr>
              <td><strong>${escapeHtml(transfer.id)}</strong><span class="subtext">${formatDate(parseDate(transfer.date))}</span></td>
              <td>${escapeHtml(transfer.targetSoId)}</td>
              <td>${escapeHtml(transfer.sourceSoId)}</td>
              <td>${escapeHtml(transfer.sourcePoId)}</td>
              <td>${escapeHtml(transfer.targetPoId)}</td>
              <td>${escapeHtml(transfer.replacementPoId)}</td>
              <td>${transfer.quantity}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderWhatsApp() {
  return `
    <section class="section-panel">
      <div class="section-header">
        <div>
          <h3>Vendor Message Outbox</h3>
          <span class="subtext">This screen records the vendor batch that will be sent over WhatsApp after approval.</span>
        </div>
        <span class="badge badge-green">${state.whatsappOutbox.length} messages</span>
      </div>
      <div class="section-body">
        ${state.whatsappOutbox.length ? renderMessageTable(state.whatsappOutbox) : emptyState("No WhatsApp batches generated yet. Confirm a pending PO vendor first.")}
      </div>
    </section>
  `;
}

function renderInward(stage) {
  const { poViews } = getDerived();
  const normalizedStage = normalizeStage(stage);
  const stageLabel = getStageLabel(normalizedStage);
  const receivable = poViews.filter((po) => getPoStage(po) === normalizedStage && ["Confirmed", "In Production"].includes(po.status));
  const receiptBatches = getBarcodeBatches().filter((batch) => normalizeStage(batch.receipt.stage || getPoStage(batch.po)) === normalizedStage);
  return `
    <section class="section-panel">
      <div class="section-header">
        <div>
          <h3>${stageLabel} Material Inward</h3>
          <span class="subtext">${normalizedStage === "WIP" ? "Accept WIP goods and create the linked JW PO." : "Accept JW goods, update stock, and generate unit barcodes."}</span>
        </div>
        <span class="badge badge-gray">${receivable.length} waiting</span>
      </div>
      <div class="section-body">
        ${receivable.length ? renderPoTable(receivable, { receiptControls: true, limit: 180 }) : emptyState(`No ${stageLabel} inward waiting`, `${stageLabel} confirmed POs ready for inward will appear here.`)}
      </div>
    </section>

    <section class="section-panel">
      <div class="section-header">
        <div>
          <h3>${stageLabel} Inward Register</h3>
          <span class="subtext">Only ${stageLabel} inward records are shown here.</span>
        </div>
        <span class="badge badge-gray">${receiptBatches.length} inward records</span>
      </div>
      <div class="section-body">
        ${receiptBatches.length ? renderReceiptRegister(receiptBatches) : emptyState(`No ${stageLabel} inward posted yet`, `Accept a confirmed ${stageLabel} PO to create the first inward record.`)}
      </div>
    </section>
  `;
}

function renderBarcodeBatchesModule() {
  const receiptBatches = getBarcodeBatches();
  const barcodeBatches = receiptBatches.filter((batch) => batch.barcodes.length);
  return `
    <section class="section-panel">
      <div class="section-header">
        <div>
          <h3>Barcode Batches</h3>
          <span class="subtext">Only JW inward creates unit barcodes. Batches are separated from material inward to avoid operational confusion.</span>
        </div>
        <span class="badge badge-teal">${barcodeBatches.length} batches / ${state.barcodes.length} units</span>
      </div>
      <div class="section-body">
        ${barcodeBatches.length ? renderBarcodeBatchTable(barcodeBatches) : emptyState("No barcode batches yet", "Accept JW inward to generate barcode batches.")}
      </div>
    </section>
  `;
}

function renderInvoice() {
  const { orderViews } = getDerived();
  const ready = orderViews.filter((order) => order.readyForInvoice);
  return `
    <section class="section-panel">
      <div class="section-header">
        <div>
          <h3>Dispatch & Invoice Queue</h3>
          <span class="subtext">After material inward and barcode, approve dispatch and create the customer invoice.</span>
        </div>
        <span class="badge badge-green">${ready.length} ready</span>
      </div>
      <div class="section-body">
        ${ready.length ? renderSalesOrderTable(ready, { invoiceControls: true }) : emptyState("No SO is ready for dispatch and invoice yet.")}
      </div>
    </section>

    <section class="section-panel">
      <div class="section-header">
        <div>
          <h3>Invoices and Ledger</h3>
          <span class="subtext">Customer invoices, vendor liabilities, material inward and credit notes stay inside the system.</span>
        </div>
        <span class="badge badge-gray">${state.ledger.length} ledger rows</span>
      </div>
      <div class="section-body">
        ${renderInvoiceTable()}
        ${renderLedgerTable()}
      </div>
    </section>
  `;
}

function renderPosBilling() {
  const available = getAvailablePosBarcodes();
  return `
    <section class="section-panel">
      <div class="section-header">
        <div>
          <h3>POS Barcode Billing</h3>
          <span class="subtext">Simple counter billing: scan/select one generated barcode and create a paid invoice.</span>
        </div>
        <span class="badge badge-teal">${available.length} barcodes ready</span>
      </div>
      <div class="section-body">
        ${available.length ? renderPosBillingForm(available) : emptyState("No barcode is available for POS billing yet. Complete JW inward first.")}
      </div>
    </section>

    <section class="section-panel">
      <div class="section-header">
        <div>
          <h3>POS Invoice Register</h3>
          <span class="subtext">Lightweight POS invoices generated from scanned barcodes.</span>
        </div>
        <span class="badge badge-gray">${state.posInvoices.length} invoices</span>
      </div>
      <div class="section-body">
        ${state.posInvoices.length ? renderPosInvoiceTable() : emptyState("No POS invoice generated yet.")}
      </div>
    </section>
  `;
}

function renderPosBillingForm(available) {
  return `
    <form class="form-grid">
      <label class="field span-2">
        Barcode
        <select id="posBarcode">
          ${available.map((item) => `<option value="${escapeHtml(item.barcode.code)}">${escapeHtml(item.barcode.code)} - ${escapeHtml(item.sku?.designName || item.barcode.skuId)} - ${escapeHtml(item.customer?.name || "Customer")}</option>`).join("")}
        </select>
      </label>
      <label class="field">
        Payment mode
        <select id="posPaymentMode">
          ${["UPI", "Card", "Cash"].map((mode) => `<option value="${mode}">${mode}</option>`).join("")}
        </select>
      </label>
      <div class="form-actions">
        <button class="primary-button" data-action="create-pos-invoice" type="button">
          <i data-lucide="scan-barcode"></i><span>Create POS Invoice</span>
        </button>
      </div>
    </form>

    <div class="table-wrap compact-table-wrap">
      <table class="row-table">
        <thead>
          <tr>
            <th>Barcode</th>
            <th>Design</th>
            <th>SO / Customer</th>
            <th>Sale Price</th>
          </tr>
        </thead>
        <tbody>
          ${available.map((item) => `
            <tr>
              <td><span class="barcode-code compact-code">${escapeHtml(item.barcode.code)}</span></td>
              <td><strong>${escapeHtml(item.sku?.designName || item.barcode.skuId)}</strong><span class="subtext">${escapeHtml(item.barcode.skuId)}</span></td>
              <td><strong>${escapeHtml(item.barcode.soId)}</strong><span class="subtext">${escapeHtml(item.customer?.name || "-")}</span></td>
              <td>${formatMoney(item.sku?.salePrice || 0)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderPosInvoiceTable() {
  return `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Invoice</th>
            <th>Barcode</th>
            <th>SKU</th>
            <th>Customer</th>
            <th>Mode</th>
            <th>Amount</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          ${state.posInvoices.slice().reverse().map((invoice) => `
            <tr>
              <td><strong>${escapeHtml(invoice.id)}</strong><span class="subtext">${formatDate(parseDate(invoice.date))}</span></td>
              <td>${escapeHtml(invoice.barcodeCode)}</td>
              <td>${escapeHtml(invoice.skuId)}</td>
              <td>${escapeHtml(invoice.customerName)}</td>
              <td>${escapeHtml(invoice.paymentMode)}</td>
              <td>${formatMoney(invoice.amount)}</td>
              <td>${statusBadge(invoice.status)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderPayments() {
  const openPayables = state.ledger.filter((row) => row.type === "PO Payable" && row.status === "Open");
  const vendorPayments = state.payments.filter((payment) => payment.type === "Vendor Payment");
  return `
    <section class="section-panel">
      <div class="section-header">
        <div>
          <h3>Vendor Payouts</h3>
          <span class="subtext">Pay vendor bills created from confirmed POs and material inward.</span>
        </div>
        <span class="badge badge-amber">${openPayables.length} open</span>
      </div>
      <div class="section-body">
        ${openPayables.length ? renderVendorPaymentTable(openPayables) : emptyState("No vendor payable is pending.")}
      </div>
    </section>

    <section class="section-panel">
      <div class="section-header">
        <div>
          <h3>Vendor Payment Register</h3>
          <span class="subtext">All vendor payouts with finance verification.</span>
        </div>
        <span class="badge badge-gray">${vendorPayments.length} payments</span>
      </div>
      <div class="section-body">
        ${vendorPayments.length ? renderPaymentRegister(vendorPayments) : emptyState("No vendor payment transaction yet.")}
      </div>
    </section>
  `;
}

function renderVendorPaymentTable(rows) {
  return `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Payable</th>
            <th>Reference</th>
            <th>Vendor</th>
            <th>Amount</th>
            <th>Status</th>
            <th>Mode</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map((row) => `
            <tr>
              <td><strong>${escapeHtml(row.id)}</strong><span class="subtext">${formatDate(parseDate(row.date))}</span></td>
              <td>${escapeHtml(row.ref)}</td>
              <td>${escapeHtml(row.party)}</td>
              <td>${formatMoney(row.amount)}</td>
              <td>${statusBadge(row.status)}</td>
              <td>${renderPaymentModeSelect(`vendorPayMode-${row.id}`, ["Bank Transfer", "UPI", "Cheque", "Cash"])}</td>
              <td>
                <button class="primary-button" data-action="pay-vendor" data-ledger-id="${escapeHtml(row.id)}" type="button">
                  <i data-lucide="send"></i><span>Pay Vendor</span>
                </button>
              </td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderPaymentModeSelect(id, modes) {
  return `
    <select id="${escapeHtml(id)}" class="inline-select compact-select">
      ${modes.map((mode) => `<option value="${escapeHtml(mode)}">${escapeHtml(mode)}</option>`).join("")}
    </select>
  `;
}

function renderPaymentRegister(payments = state.payments.filter((payment) => payment.type === "Vendor Payment")) {
  return `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Payment</th>
            <th>Type</th>
            <th>Reference</th>
            <th>Party</th>
            <th>Mode</th>
            <th>Txn ID</th>
            <th>Amount</th>
            <th>Finance</th>
          </tr>
        </thead>
        <tbody>
          ${payments.slice().reverse().map((payment) => `
            <tr>
              <td><strong>${escapeHtml(payment.id)}</strong><span class="subtext">${formatDate(parseDate(payment.date))}</span></td>
              <td>${escapeHtml(payment.type)}</td>
              <td>${escapeHtml(payment.ref)}</td>
              <td>${escapeHtml(payment.party)}</td>
              <td>${escapeHtml(payment.mode)}</td>
              <td>${escapeHtml(payment.transactionId)}</td>
              <td>${formatMoney(payment.amount)}</td>
              <td>${statusBadge(payment.financeStatus)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderReturns() {
  return `
    <section class="work-surface">
      <div class="surface-toolbar">
        <div>
          <h3>Returns & Approvals</h3>
          <span>${state.cancellationRequests.filter((request) => request.status === "Approval Pending").length} pending approval</span>
        </div>
        <button class="primary-button" data-action="open-return-form" type="button">
          <i data-lucide="undo-2"></i><span>New Request</span>
        </button>
      </div>
      <div class="queue-focus">
        ${state.cancellationRequests.length ? renderCancellationTable() : emptyState("No return risk", "No cancellation or return approval is waiting.")}
      </div>
    </section>
  `;
}

function renderInventory() {
  const skuCount = state.skus.length;
  const stockUnits = state.skus.reduce((sum, sku) => sum + Number(sku.stock || 0), 0);
  return `
    <section class="work-surface">
      <div class="surface-toolbar">
        <div>
          <h3>Inventory</h3>
          <span>${skuCount} client SKU codes / ${stockUnits} units marked in SO pending stock</span>
        </div>
        <button class="primary-button" data-action="open-sku-form" type="button">
          <i data-lucide="plus"></i><span>Add SKU</span>
        </button>
      </div>
      ${renderSkuPrefixSummary()}
      ${renderSkuMasterTable()}
    </section>
  `;
}

function renderMasters() {
  return `
    <section class="work-surface">
      <div class="surface-toolbar">
        <div>
          <h3>Vendor Master</h3>
          <span>${state.vendors.length} vendors / ${state.vendors.filter((vendor) => (vendor.stageTypes || []).includes("WIP")).length} WIP / ${state.vendors.filter((vendor) => (vendor.stageTypes || []).includes("JW")).length} JW</span>
        </div>
        <button class="primary-button" data-action="open-vendor-form" type="button">
          <i data-lucide="factory"></i><span>Add Vendor</span>
        </button>
      </div>
      ${renderVendorMasterTable()}
    </section>
  `;
}

function renderCustomerForm() {
  return `
    <form class="form-grid master-form">
      <label class="field">
        Customer type
        <select id="customerType">
          <option value="B2C">B2C</option>
          <option value="B2B">B2B</option>
        </select>
      </label>
      <label class="field">
        Phone
        <input id="customerPhone" type="tel" placeholder="+91 90000 00000" />
      </label>
      <label class="field">
        First name
        <input id="customerFirstName" type="text" placeholder="First name" />
      </label>
      <label class="field">
        Last / business name
        <input id="customerLastName" type="text" placeholder="Last name or company" />
      </label>
      <label class="field">
        Email
        <input id="customerEmail" type="email" placeholder="customer@example.com" />
      </label>
      <label class="field">
        GST
        <input id="customerGst" type="text" placeholder="Optional" />
      </label>
      <label class="field span-2">
        Address
        <textarea id="customerAddress" placeholder="Delivery address"></textarea>
      </label>
      <label class="field">
        City
        <input id="customerCity" type="text" placeholder="Mumbai" />
      </label>
      <label class="field">
        Pincode
        <input id="customerPincode" type="text" placeholder="400001" />
      </label>
      <div class="form-actions span-2">
        <button class="primary-button" data-action="add-customer" type="button">
          <i data-lucide="user-plus"></i><span>Add Customer</span>
        </button>
      </div>
    </form>
  `;
}

function renderCustomerMasterTable() {
  return `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Customer</th>
            <th>Type</th>
            <th>Phone</th>
            <th>GST</th>
            <th>City</th>
            <th>Status</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          ${state.customers.map((customer) => `
            <tr>
              <td><strong>${escapeHtml(customer.name)}</strong><span class="subtext">${escapeHtml(customer.number || customer.id)}</span></td>
              <td>${escapeHtml(customer.type)}</td>
              <td>${escapeHtml(customer.phone || "-")}</td>
              <td>${escapeHtml(customer.gst || "-")}</td>
              <td>${escapeHtml(customer.city || "-")}</td>
              <td>${customer.status === "Removed" ? badge("Removed", "gray") : badge("Active", "green")}</td>
              <td>
                ${customer.status === "Removed"
                  ? `<button class="small-button" data-action="restore-customer" data-customer-id="${escapeHtml(customer.id)}" type="button">Restore</button>`
                  : `<button class="danger-button mini-button" data-action="remove-customer" data-customer-id="${escapeHtml(customer.id)}" type="button"><i data-lucide="user-minus"></i><span>Remove</span></button>`}
              </td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderSkuForm() {
  return `
    <form class="form-grid master-form">
      <label class="field">
        SKU code
        <input id="skuId" type="text" placeholder="SKU-E" />
      </label>
      <label class="field">
        Design name
        <input id="skuDesignName" type="text" placeholder="Mini Sling" />
      </label>
      <label class="field">
        Shape
        <input id="skuShape" type="text" placeholder="Sling" />
      </label>
      <label class="field">
        Color
        <input id="skuColor" type="text" placeholder="Black" />
      </label>
      <label class="field">
        MRP
        <input id="skuMrp" type="number" min="0" step="1" value="0" />
      </label>
      <label class="field">
        Sale price
        <input id="skuSalePrice" type="number" min="0" step="1" value="0" />
      </label>
      <label class="field">
        GST %
        <input id="skuGstRate" type="number" min="0" step="1" value="12" />
      </label>
      <label class="field">
        Opening stock
        <input id="skuOpeningStock" type="number" min="0" step="1" value="0" />
      </label>
      <div class="form-actions span-2">
        <button class="primary-button" data-action="add-sku" type="button">
          <i data-lucide="plus"></i><span>Add SKU</span>
        </button>
      </div>
    </form>
  `;
}

function renderSkuMasterTable() {
  if (!state.skus.length) return emptyState("No SKU added yet. Add your first SKU from this Inventory screen.");
  const visibleSkus = getVisibleRows(state.skus, 220);
  return `
    <div class="table-wrap">
      <table class="row-table">
        <thead>
          <tr>
            <th>SKU Code</th>
            <th>Design Name</th>
            <th>Shape / Color</th>
            <th>MRP</th>
            <th>Sale Price</th>
            <th>GST</th>
            <th>Stock</th>
          </tr>
        </thead>
        <tbody>
          ${visibleSkus.map((sku) => `
            <tr>
              <td><strong>${escapeHtml(sku.id)}</strong></td>
              <td>${escapeHtml(sku.designName)}</td>
              <td>${escapeHtml(sku.shape)} / ${escapeHtml(sku.color)}</td>
              <td>${formatMoney(sku.mrp)}</td>
              <td><strong>${formatMoney(sku.salePrice)}</strong></td>
              <td>${Number(sku.gstRate || 0)}%</td>
              <td>${badge(`${Number(sku.stock || 0)} pcs`, Number(sku.stock || 0) > 0 ? "green" : "amber")}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
    ${renderTableLimitNote(state.skus, visibleSkus)}
  `;
}

function renderSkuPrefixSummary() {
  const prefixCounts = Array.from(state.skus.reduce((map, sku) => {
    const prefix = String(sku.id || "").split("-", 1)[0] || "SKU";
    map.set(prefix, (map.get(prefix) || 0) + 1);
    return map;
  }, new Map()).entries())
    .sort((left, right) => right[1] - left[1])
    .slice(0, 12);

  return `
    <div class="sku-prefix-strip">
      ${prefixCounts.map(([prefix, count]) => `<span><strong>${escapeHtml(prefix)}</strong>${count}</span>`).join("")}
    </div>
  `;
}

function renderVendorForm() {
  return `
    <form class="form-grid master-form">
      <label class="field">
        Vendor name
        <input id="vendorName" type="text" placeholder="Vendor name" />
      </label>
      <label class="field">
        Phone
        <input id="vendorPhone" type="tel" placeholder="+91 90000 00000" />
      </label>
      <label class="field">
        Lead time days
        <input id="vendorLeadTime" type="number" min="1" step="1" value="3" />
      </label>
      <label class="field">
        Vendor stage
        <select id="vendorStage">
          <option value="WIP">WIP</option>
          <option value="JW">JW</option>
          <option value="Both">Both</option>
        </select>
      </label>
      <label class="field">
        TDS %
        <input id="vendorTdsRate" type="number" min="0" step="0.1" value="1" />
      </label>
      <label class="field">
        GST
        <input id="vendorGst" type="text" placeholder="GSTIN" />
      </label>
      <label class="field">
        PAN
        <input id="vendorPan" type="text" placeholder="PAN" />
      </label>
      <label class="field span-2">
        Supplies SKU codes
        <textarea id="vendorSkuIds" placeholder="SKU-A, SKU-B"></textarea>
      </label>
      <label class="field span-2">
        SKU rates
        <textarea id="vendorRates" placeholder="SKU-A:118, SKU-B:96"></textarea>
      </label>
      <div class="form-actions span-2">
        <button class="primary-button" data-action="add-vendor" type="button">
          <i data-lucide="factory"></i><span>Add Vendor</span>
        </button>
      </div>
    </form>
  `;
}

function renderFlowStatusTable(rows) {
  return `
    <div class="table-wrap">
      <table class="row-table flow-table">
        <thead>
          <tr>
            <th>Step</th>
            <th>Count</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map((row, index) => `
            <tr>
              <td><strong>${index + 1}. ${escapeHtml(row.step)}</strong></td>
              <td>${escapeHtml(row.count)}</td>
              <td>${statusBadge(row.status)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderSalesOrderTable(orders, options = {}) {
  if (!orders.length) return emptyState("No sales orders to show.");
  const visibleOrders = getVisibleRows(orders, options.limit);
  return `
    <div class="table-wrap">
      <table class="row-table">
        <thead>
          <tr>
            <th>SO</th>
            <th>Customer</th>
            <th>Design</th>
            <th>Qty</th>
            <th>Delivery</th>
            <th>Balance</th>
            <th>Status</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          ${visibleOrders.map((order) => `
            <tr>
              <td><strong>${escapeHtml(order.id)}</strong><span class="subtext">${escapeHtml(order.source)}</span></td>
              <td><strong>${escapeHtml(order.customer.name)}</strong><span class="subtext">${escapeHtml(order.customer.phone || "-")}</span></td>
              <td><strong>${escapeHtml(order.sku?.id || order.skuId)}</strong><span class="subtext">${escapeHtml(order.sku?.designName || order.skuId)}</span></td>
              <td>${Number(order.quantity || 0)} pcs</td>
              <td>${formatDate(parseDate(order.expectedDeliveryDate))}<span class="subtext">${escapeHtml(order.deliveryMode)}</span></td>
              <td><strong>${formatMoney(order.totals.balance)}</strong><span class="subtext">${formatMoney(order.advanceAmount || 0)} advance</span></td>
              <td><div class="status-stack inline-status">${statusBadge(order.status)}${renderSoReopenTags(order)}</div></td>
              <td>
                <div class="row-actions table-actions">
                  <button class="small-button" data-action="show-so-proof" data-so-id="${escapeHtml(order.id)}" type="button">SO PDF</button>
                  <button class="small-button" data-action="open-return-for-so" data-so-id="${escapeHtml(order.id)}" type="button">Return</button>
                  ${options.invoiceControls ? `<button class="primary-button" data-action="create-invoice" data-so-id="${escapeHtml(order.id)}" type="button"><i data-lucide="receipt-text"></i><span>Invoice</span></button>` : ""}
                </div>
              </td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
    ${renderTableLimitNote(orders, visibleOrders)}
  `;
}

function renderPoTable(pos, options = {}) {
  if (!pos.length) return emptyState("No POs to show.");
  const visiblePos = getVisibleRows(pos, options.limit);
  return `
    <div class="table-wrap">
      <table class="row-table po-row-table">
        <thead>
          <tr>
            <th>PO / SO</th>
            <th>Design</th>
            <th>Customer</th>
            <th>Qty</th>
            <th>Delivery</th>
            <th>Vendor</th>
            <th>Status</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          ${visiblePos.map((po) => {
            const showVendorControls = options.vendorControls && po.status === "Vendor Pending";
            const actionOptions = { ...options, vendorControls: showVendorControls };
            const linkedJwPo = getPoStage(po) === "WIP"
              ? state.purchaseOrders.find((item) => item.sourceWipPoId === po.id)
              : null;
            const relationLine = linkedJwPo
              ? `<span class="row-link">-> ${escapeHtml(linkedJwPo.id)} (JW)</span>`
              : po.sourceWipPoId
                ? `<span class="row-link">from ${escapeHtml(po.sourceWipPoId)} (WIP)</span>`
                : "";
            return `
              <tr>
                <td>
                  <strong>${escapeHtml(po.id)}</strong>
                  <span class="subtext">${escapeHtml(po.so?.id || po.clientOrderRef || "-")}</span>
                  ${relationLine}
                </td>
                <td><strong>${escapeHtml(po.sku?.designName || po.skuId)}</strong><span class="subtext">${escapeHtml(po.sku?.id || po.skuId)}</span></td>
                <td>${escapeHtml(po.customer?.name || po.clientCustomerName || "-")}</td>
                <td>${Number(po.quantity || 0)} pcs</td>
                <td>${formatDate(parseDate(po.so?.expectedDeliveryDate || po.expectedReadyDate || po.poDate))}<span class="subtext">PO ${formatDate(parseDate(po.poDate))}</span></td>
                <td>${showVendorControls ? renderInlineVendorSelect(po) : `<strong>${escapeHtml(po.vendor?.name || "Pending")}</strong>`}</td>
                <td><div class="status-stack inline-status">${stageBadge(getPoStage(po))}${statusBadge(po.status)}</div></td>
                <td>${renderPoActions(po, actionOptions)}</td>
              </tr>
            `;
          }).join("")}
        </tbody>
      </table>
    </div>
    ${renderTableLimitNote(pos, visiblePos)}
  `;
}

function renderSoReopenTags(order) {
  const tags = order.reopenTags || [];
  if (!tags.length) return "";
  const latest = tags[tags.length - 1];
  return `<span class="badge badge-amber">${escapeHtml(latest.stage || "PO")} reopened</span>`;
}

function renderInlineVendorSelect(po) {
  const options = getVendorOptions(po);
  return `
    <select id="vendor-${escapeHtml(po.id)}" class="inline-select compact-select table-select" aria-label="${escapeHtml(getStageLabel(getPoStage(po)))} vendor">
      ${options.length
        ? options.map((vendor) => `<option value="${escapeHtml(vendor.id)}">${escapeHtml(vendor.name)} - ${vendor.leadTimeDays} days</option>`).join("")
        : `<option value="">Add matching vendor first</option>`}
    </select>
  `;
}

function getVisibleRows(rows, limit = MAX_TABLE_ROWS) {
  if (!limit || rows.length <= limit) return rows;
  return rows.slice(0, limit);
}

function renderTableLimitNote(rows, visibleRows) {
  if (rows.length <= visibleRows.length) return "";
  return `
    <div class="table-note">
      Showing ${visibleRows.length} priority rows from ${rows.length}. CSV download includes the full client sheet data.
    </div>
  `;
}

function renderPoActions(po, options = {}) {
  if (options.vendorControls) {
    const bufferPlan = getBufferPlan(po.id);
    const stageName = getStageLabel(getPoStage(po));
    return `
      <div class="row-actions">
        ${bufferPlan.coveredQty > 0 ? `
          <button class="ghost-button" data-action="apply-buffer" data-po-id="${escapeHtml(po.id)}" type="button">
            <i data-lucide="shuffle"></i>
            <span>Buffer Match ${bufferPlan.coveredQty} pcs</span>
          </button>
        ` : ""}
        <a class="primary-button" href="${escapeHtml(getConfirmVendorWhatsAppUrl(po.id))}" target="_blank" rel="noopener noreferrer" data-action="confirm-vendor" data-po-id="${escapeHtml(po.id)}">
          <i data-lucide="send"></i>
          <span>Confirm ${stageName} + WA</span>
        </a>
        ${po.so ? `<button class="small-button" data-action="show-so-proof" data-so-id="${escapeHtml(po.so.id)}" type="button">SO PDF</button>` : ""}
        ${renderCancelPoButton(po)}
      </div>
    `;
  }

  if (options.receiptControls) {
    return `
      <div class="row-actions">
        <button class="primary-button" data-action="receive-po" data-po-id="${escapeHtml(po.id)}" type="button">
          <i data-lucide="package-check"></i><span>${getPoStage(po) === "WIP" ? "Receive WIP Goods" : "Receive JW + Stock"}</span>
        </button>
        <button class="small-button" data-action="show-po-proof" data-po-id="${escapeHtml(po.id)}" type="button">PO PDF</button>
        ${renderCancelPoButton(po)}
      </div>
    `;
  }

  return po.vendor
    ? `<div class="row-actions"><button class="small-button" data-action="show-po-proof" data-po-id="${escapeHtml(po.id)}" type="button">PO PDF</button>${renderCancelPoButton(po)}</div>`
    : `<span class="subtext">Select vendor first</span>`;
}

function renderCancelPoButton(po) {
  if (!canCancelPo(po)) return "";
  return `<button class="danger-button mini-button" data-action="cancel-po" data-po-id="${escapeHtml(po.id)}" type="button"><i data-lucide="ban"></i><span>Cancel PO</span></button>`;
}

function canCancelPo(po) {
  return po && !["Cancelled", "Received", "Covered by Buffer"].includes(po.status);
}

function renderMessageTable(messages) {
  return `
    <div class="table-wrap">
      <table class="row-table message-row-table">
        <thead>
          <tr>
            <th>Message</th>
            <th>Vendor</th>
            <th>Trigger PO</th>
            <th>Qty</th>
            <th>Sent</th>
            <th>Preview</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          ${messages.map((message) => `
            <tr>
              <td><strong>${escapeHtml(message.id)}</strong></td>
              <td>${escapeHtml(message.vendorName)}</td>
              <td>${escapeHtml(message.triggerPoId)}</td>
              <td>${badge(`${message.totalQty} pcs`, "green")}</td>
              <td>${formatDate(parseDate(message.sentAt))}</td>
              <td><pre class="message-preview">${escapeHtml(message.body)}</pre></td>
              <td>
                <div class="row-actions table-actions">
                  <a class="primary-button" href="${escapeHtml(getWhatsAppUrl(message))}" target="_blank" rel="noopener noreferrer">
                    <i data-lucide="send"></i><span>Open WhatsApp</span>
                  </a>
                  <button class="small-button" data-action="copy-wa" data-message-id="${escapeHtml(message.id)}" type="button">Copy</button>
                </div>
              </td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function getBarcodeBatches() {
  const { vendorsById, customersById, skusById } = getDerived();
  return state.receipts.slice().reverse().map((receipt) => {
    const po = state.purchaseOrders.find((item) => item.id === receipt.poId);
    const so = state.salesOrders.find((item) => item.id === receipt.soId);
    const customer = so ? getOrderCustomer(so, customersById) : null;
    const sku = skusById.get(receipt.skuId);
    const vendor = vendorsById.get(receipt.vendorId);
    const barcodes = state.barcodes.filter((barcode) => barcode.receiptId === receipt.id);
    return { receipt, po, so, customer, sku, vendor, barcodes };
  });
}

function getAvailablePosBarcodes() {
  const soldCodes = new Set(state.posInvoices.map((invoice) => invoice.barcodeCode));
  const { customersById, skusById } = getDerived();
  return state.barcodes
    .filter((barcode) => !soldCodes.has(barcode.code))
    .map((barcode) => {
      const so = getSo(barcode.soId);
      return {
        barcode,
        so,
        customer: so ? getOrderCustomer(so, customersById) : null,
        sku: skusById.get(barcode.skuId)
      };
    });
}

function renderReceiptRegister(batches) {
  return `
    <div class="table-wrap">
      <table class="row-table">
        <thead>
          <tr>
            <th>Receipt</th>
            <th>PO / SO</th>
            <th>Design</th>
            <th>Vendor</th>
            <th>Qty</th>
            <th>Date</th>
            <th>Barcode</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          ${batches.map((batch) => {
            const first = batch.barcodes[0]?.code || "-";
            const last = batch.barcodes[batch.barcodes.length - 1]?.code || "-";
            return `
              <tr>
                <td><strong>${escapeHtml(batch.receipt.id)}</strong></td>
                <td><strong>${escapeHtml(batch.receipt.poId)}</strong><span class="subtext">${escapeHtml(batch.receipt.soId)}</span></td>
                <td><strong>${escapeHtml(batch.sku?.designName || batch.receipt.skuId)}</strong><span class="subtext">${escapeHtml(batch.receipt.skuId)}</span></td>
                <td>${escapeHtml(batch.vendor?.name || "-")}<span class="subtext">${escapeHtml(batch.customer?.name || "-")}</span></td>
                <td>${Number(batch.receipt.quantity || 0)} pcs</td>
                <td>${formatDate(parseDate(batch.receipt.date))}</td>
                <td>${batch.barcodes.length ? renderBarcodeRange(first, last) : `<span class="subtext">WIP stage</span>`}</td>
                <td><div class="status-stack inline-status">${stageBadge(batch.receipt.stage || getPoStage(batch.po))}${statusBadge(batch.receipt.qualityCheck)}</div></td>
              </tr>
            `;
          }).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderBarcodeBatchTable(batches) {
  return `
    <div class="table-wrap">
      <table class="row-table barcode-row-table">
        <thead>
          <tr>
            <th>Receipt / PO</th>
            <th>SO / Customer</th>
            <th>SKU</th>
            <th>Vendor</th>
            <th>Units</th>
            <th>Barcode Range</th>
            <th>Check / Export</th>
            <th>QC</th>
          </tr>
        </thead>
        <tbody>
          ${batches.map((batch) => {
            const first = batch.barcodes[0]?.code || "-";
            const last = batch.barcodes[batch.barcodes.length - 1]?.code || "-";
            const expectedQty = Number(batch.receipt.quantity || 0);
            const actualQty = batch.barcodes.length;
            const sequenceStatus = actualQty === expectedQty ? "Sequence OK" : `${actualQty} of ${expectedQty} generated`;
            return `
              <tr>
                <td><strong>${escapeHtml(batch.receipt.id)}</strong><span class="subtext">${escapeHtml(batch.receipt.poId)}</span></td>
                <td><strong>${escapeHtml(batch.receipt.soId)}</strong><span class="subtext">${escapeHtml(batch.customer?.name || "Customer")}</span></td>
                <td><strong>${escapeHtml(batch.sku?.id || batch.receipt.skuId)}</strong><span class="subtext">${escapeHtml(batch.sku?.designName || "")}</span></td>
                <td>${escapeHtml(batch.vendor?.name || "Vendor")}</td>
                <td>${badge(`${batch.barcodes.length} units`, "teal")}</td>
                <td>
                  ${renderBarcodeRange(first, last)}
                  <span class="subtext">${escapeHtml(sequenceStatus)}</span>
                </td>
                <td>
                  <div class="row-actions table-actions">
                    <button class="small-button" data-action="view-barcode-batch" data-receipt-id="${escapeHtml(batch.receipt.id)}" type="button">View Barcodes</button>
                    <button class="small-button" data-action="download-barcode-batch" data-receipt-id="${escapeHtml(batch.receipt.id)}" type="button">CSV</button>
                    <button class="small-button" data-action="print-barcode-batch" data-receipt-id="${escapeHtml(batch.receipt.id)}" type="button">Print</button>
                  </div>
                </td>
                <td>${statusBadge(batch.receipt.qualityCheck)}</td>
              </tr>
            `;
          }).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderBarcodeRange(first, last) {
  return `
    <span class="barcode-range-summary">
      <span class="barcode-range-line">
        <span class="range-label">From</span>
        <span class="barcode-code">${escapeHtml(first)}</span>
      </span>
      <span class="barcode-range-line">
        <span class="range-label">To</span>
        <span class="barcode-code">${escapeHtml(last)}</span>
      </span>
    </span>
  `;
}

function getBarcodeBatch(receiptId) {
  return getBarcodeBatches().find((batch) => batch.receipt.id === receiptId);
}

function showBarcodeBatchDrawer(receiptId) {
  const batch = getBarcodeBatch(receiptId);
  if (!batch) return;
  openDrawer(`Barcode Batch ${batch.receipt.id}`, renderBarcodeBatchDrawer(batch));
}

function renderBarcodeBatchDrawer(batch) {
  const first = batch.barcodes[0]?.code || "-";
  const last = batch.barcodes[batch.barcodes.length - 1]?.code || "-";
  const expectedQty = Number(batch.receipt.quantity || 0);
  const actualQty = batch.barcodes.length;
  const sequenceOk = expectedQty === actualQty;
  return `
    <div class="barcode-drawer" data-receipt-id="${escapeHtml(batch.receipt.id)}">
      <div class="barcode-summary-strip">
        <div class="barcode-summary-range">
          <span>Barcode Range</span>
          ${renderBarcodeRange(first, last)}
        </div>
        <div>
          <span>Generated</span>
          <strong>${actualQty} / ${expectedQty} units</strong>
        </div>
        <div>
          <span>Sequence</span>
          ${badge(sequenceOk ? "Sequence OK" : "Check quantity", sequenceOk ? "green" : "amber")}
        </div>
      </div>

      <div class="barcode-context-row">
        <div><span>Receipt</span><strong>${escapeHtml(batch.receipt.id)}</strong></div>
        <div><span>PO</span><strong>${escapeHtml(batch.receipt.poId)}</strong></div>
        <div><span>SO</span><strong>${escapeHtml(batch.receipt.soId)}</strong></div>
        <div><span>SKU</span><strong>${escapeHtml(batch.sku?.id || batch.receipt.skuId)}</strong></div>
        <div><span>Vendor</span><strong>${escapeHtml(batch.vendor?.name || "Vendor")}</strong></div>
      </div>

      <div class="row-actions barcode-drawer-actions">
        <button class="primary-button" data-action="download-barcode-batch" data-receipt-id="${escapeHtml(batch.receipt.id)}" type="button">
          <i data-lucide="download"></i><span>Download CSV</span>
        </button>
        <button class="small-button" data-action="print-barcode-batch" data-receipt-id="${escapeHtml(batch.receipt.id)}" type="button">Print Labels</button>
      </div>

      <label class="field barcode-search-field">
        Search barcode
        <input type="search" data-action="filter-barcode-list" placeholder="Type barcode, suffix, PO or SKU" autocomplete="off" />
      </label>
      <p class="subtext barcode-match-count" data-barcode-match-count>Showing ${actualQty} of ${actualQty} barcodes</p>

      <div class="barcode-drawer-list">
        ${chunkArray(batch.barcodes, 20).map((chunk, index) => {
          const chunkStart = chunk[0]?.code || "";
          const chunkEnd = chunk[chunk.length - 1]?.code || "";
          return `
            <section class="barcode-chunk" data-barcode-chunk>
              <h4>${escapeHtml(chunkStart)} to ${escapeHtml(chunkEnd)}</h4>
              <div class="barcode-chip-grid">
                ${chunk.map((barcode) => `
                  <span class="barcode-code" data-barcode-code="${escapeHtml([barcode.code, barcode.poId, barcode.soId, barcode.skuId, batch.customer?.name || "", batch.vendor?.name || ""].join(" ").toLowerCase())}">
                    ${escapeHtml(barcode.code)}
                  </span>
                `).join("")}
              </div>
            </section>
          `;
        }).join("")}
      </div>
    </div>
  `;
}

function filterBarcodeDrawer(input) {
  const drawer = input.closest(".barcode-drawer");
  if (!drawer) return;
  const query = input.value.trim().toLowerCase();
  let visible = 0;
  const chips = drawer.querySelectorAll("[data-barcode-code]");
  chips.forEach((chip) => {
    const match = !query || chip.dataset.barcodeCode.includes(query);
    chip.hidden = !match;
    if (match) visible += 1;
  });
  drawer.querySelectorAll("[data-barcode-chunk]").forEach((chunk) => {
    chunk.hidden = !chunk.querySelector("[data-barcode-code]:not([hidden])");
  });
  const counter = drawer.querySelector("[data-barcode-match-count]");
  if (counter) counter.textContent = `Showing ${visible} of ${chips.length} barcodes`;
}

function downloadBarcodeBatch(receiptId) {
  const batch = getBarcodeBatch(receiptId);
  if (!batch) return;
  const headers = ["Barcode", "Receipt", "PO", "SO", "SKU", "Customer", "Vendor", "Generated Date"];
  const rows = batch.barcodes.map((barcode) => [
    barcode.code,
    batch.receipt.id,
    barcode.poId,
    barcode.soId,
    barcode.skuId,
    batch.customer?.name || "",
    batch.vendor?.name || "",
    barcode.createdAt
  ]);
  const csv = [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
  downloadTextFile(csv, `Love2Bag-Barcodes-${batch.receipt.id}-${state.runDate}.csv`, "text/csv;charset=utf-8");
}

function showBarcodeLabelProof(receiptId) {
  const batch = getBarcodeBatch(receiptId);
  if (!batch) return;
  const html = buildBarcodeLabelDocument(batch);
  openProof(html, `${batch.receipt.id} barcode labels`);
}

function renderInvoiceTable() {
  if (!state.invoices.length) return emptyState("No invoice generated yet.");
  return `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Invoice</th>
            <th>SO</th>
            <th>Customer</th>
            <th>Total</th>
            <th>Balance</th>
            <th>Tracking</th>
            <th>Status</th>
            <th>Proof</th>
          </tr>
        </thead>
        <tbody>
          ${state.invoices.map((invoice) => {
            const { customersById } = getDerived();
            const so = state.salesOrders.find((order) => order.id === invoice.soId);
            const customer = so ? getOrderCustomer(so, customersById) : null;
            return `
              <tr>
                <td><strong>${escapeHtml(invoice.id)}</strong><span class="subtext">${formatDate(parseDate(invoice.date))}</span></td>
                <td>${escapeHtml(invoice.soId)}</td>
                <td>${escapeHtml(customer?.name || "-")}</td>
                <td>${formatMoney(invoice.total)}</td>
                <td>${formatMoney(invoice.balance)}</td>
                <td>${escapeHtml(invoice.trackingNo)}</td>
                <td>${statusBadge(invoice.status)}</td>
                <td><button class="small-button" data-action="show-invoice-proof" data-invoice-id="${escapeHtml(invoice.id)}" type="button">Invoice PDF</button></td>
              </tr>
            `;
          }).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderLedgerTable() {
  const ledgerRows = state.ledger.filter((row) => !["Customer Receivable", "Customer Payment"].includes(row.type));
  if (!ledgerRows.length) return "";
  return `
    <div class="table-wrap" style="margin-top: 14px;">
      <table>
        <thead>
          <tr>
            <th>Ledger</th>
            <th>Date</th>
            <th>Type</th>
            <th>Reference</th>
            <th>Party</th>
            <th>Amount</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          ${ledgerRows.slice().reverse().map((row) => `
            <tr>
              <td><strong>${escapeHtml(row.id)}</strong></td>
              <td>${formatDate(parseDate(row.date))}</td>
              <td>${escapeHtml(row.type)}</td>
              <td>${escapeHtml(row.ref)}</td>
              <td>${escapeHtml(row.party)}</td>
              <td>${formatMoney(row.amount)}</td>
              <td>${statusBadge(row.status)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderCancellationForm() {
  const { orderViews } = getDerived();
  const activeOrders = orderViews.filter((order) => !["Cancelled", "Returned"].includes(order.status));
  const filteredOrders = filterSalesOrders(activeOrders, returnOrderSearch).slice(0, 12);
  const selectedOrder = selectedReturnSoId
    ? activeOrders.find((order) => order.id === selectedReturnSoId)
    : null;
  const selectOrders = selectedOrder && !filteredOrders.some((order) => order.id === selectedOrder.id)
    ? [selectedOrder, ...filteredOrders]
    : filteredOrders;
  return `
    <form class="form-grid">
      <label class="field span-2">
        Search order
        <input id="returnOrderSearch" data-action="search-return-order" type="search" value="${escapeHtml(returnOrderSearch)}" placeholder="Search SO number, customer, SKU or status" autocomplete="off" />
      </label>
      <div class="return-search-results span-2">
        ${returnOrderSearch
          ? selectOrders.length
            ? selectOrders.slice(0, 6).map((order) => `
                <button class="return-result ${selectedReturnSoId === order.id ? "active" : ""}" data-action="select-return-order" data-so-id="${escapeHtml(order.id)}" type="button">
                  <strong>${escapeHtml(order.id)} / ${escapeHtml(order.customer?.name || order.customerName || "Customer")}</strong>
                  <span>${escapeHtml(order.sku?.id || order.skuId)} / ${escapeHtml(order.status)}</span>
                </button>
              `).join("")
            : `<span class="subtext">No matching active order.</span>`
          : `<span class="subtext">Type to find an order quickly.</span>`}
      </div>
      <label class="field span-2">
        Sales Order
        <select id="cancelSo">
          ${selectOrders.length
            ? selectOrders.map((order) => `<option value="${escapeHtml(order.id)}" ${selectedReturnSoId === order.id ? "selected" : ""}>${escapeHtml(order.id)} - ${escapeHtml(order.customer?.name || order.customerName || "Customer")} - ${escapeHtml(order.status)}</option>`).join("")
            : `<option value="">No active SO available</option>`}
        </select>
      </label>
      <label class="field">
        Request type
        <select id="cancelType">
          <option value="Request For Cancellation">Request For Cancellation</option>
          <option value="Request for Return">Request for Return</option>
        </select>
      </label>
      <label class="field">
        Requested decision
        <select id="cancelDecision">
          <option value="Cancelled">Cancelled</option>
          <option value="Okay for Dispatch">Okay for Dispatch</option>
        </select>
      </label>
      <label class="field span-2">
        Reason
        <select id="cancelReason">
          ${CANCELLATION_REASONS.map((reason) => `<option value="${escapeHtml(reason)}">${escapeHtml(reason)}</option>`).join("")}
        </select>
      </label>
      <label class="field span-2">
        Remark
        <textarea id="cancelRemark" placeholder="Optional approval note"></textarea>
      </label>
      <div class="form-actions span-2">
        <button class="warn-button" data-action="request-cancel" type="button">
          <i data-lucide="send"></i><span>Send to Ayushi Approval</span>
        </button>
      </div>
    </form>
  `;
}

function renderCancellationTable() {
  if (!state.cancellationRequests.length) return emptyState("No cancellation or return request yet.");
  return `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Request</th>
            <th>SO</th>
            <th>Type</th>
            <th>Decision</th>
            <th>Reason</th>
            <th>Status</th>
            <th>Approval</th>
          </tr>
        </thead>
        <tbody>
          ${state.cancellationRequests.slice().reverse().map((request) => `
            <tr>
              <td><strong>${escapeHtml(request.id)}</strong><span class="subtext">${formatDate(parseDate(request.date))}</span></td>
              <td>${escapeHtml(request.soId)}</td>
              <td>${escapeHtml(request.type)}</td>
              <td>${escapeHtml(request.decision)}</td>
              <td>${escapeHtml(request.reason)}</td>
              <td>${statusBadge(request.status)}</td>
              <td>
                ${request.status === "Approval Pending"
                  ? `<button class="primary-button" data-action="approve-request" data-request-id="${escapeHtml(request.id)}" type="button"><i data-lucide="check"></i><span>Approve</span></button>`
                  : `<span class="subtext">${escapeHtml(request.approvedBy || "")}</span>`}
              </td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderVendorMasterTable() {
  if (!state.vendors.length) return emptyState("No vendor added yet. Add WIP and JW vendors from this screen.");
  return `
    <div class="table-wrap">
      <table class="row-table">
        <thead>
          <tr>
            <th>Vendor</th>
            <th>Stage</th>
            <th>Phone</th>
            <th>Lead</th>
            <th>TDS</th>
            <th>GST / PAN</th>
            <th>SKU Rates</th>
          </tr>
        </thead>
        <tbody>
          ${state.vendors.map((vendor) => `
            <tr>
              <td><strong>${escapeHtml(vendor.name)}</strong><span class="subtext">${escapeHtml(vendor.id)}</span></td>
              <td><div class="status-stack inline-status">${(vendor.stageTypes || ["JW"]).map((stage) => stageBadge(stage)).join("")}</div></td>
              <td>${escapeHtml(vendor.phone || "-")}</td>
              <td>${Number(vendor.leadTimeDays || 0)} days</td>
              <td>${Number(vendor.tdsRate || 0)}%</td>
              <td><strong>${escapeHtml(vendor.gst || "-")}</strong><span class="subtext">${escapeHtml(vendor.pan || "-")}</span></td>
              <td><div class="chip-row table-chip-row">${renderVendorSkuChips(vendor)}</div></td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderVendorSkuChips(vendor) {
  const skuIds = vendor.skuIds || [];
  const visible = skuIds.slice(0, 10);
  const chips = visible.map((skuId) => `<span>${escapeHtml(skuId)} / ${formatMoney(vendor.rates?.[skuId] || 0)}</span>`);
  if (skuIds.length > visible.length) chips.push(`<span>+${skuIds.length - visible.length} more</span>`);
  return chips.join("");
}

async function addSalesOrder() {
  const customerName = valueOf("soCustomerName").trim();
  const customerPhone = valueOf("soCustomerPhone").trim();
  const skuId = valueOf("soSku");
  const sku = getSku(skuId);
  const quantity = Number(valueOf("soQty"));
  const deliveryDate = valueOf("soDelivery");
  const salePrice = Number(valueOf("soSalePrice"));
  const discount = Number(valueOf("soDiscount") || 0);
  const advanceAmount = Number(valueOf("soAdvance") || 0);

  if (!customerName || !skuId || !sku || quantity < 1 || !deliveryDate || salePrice < 0) {
    alert("Please fill customer name, select SKU, quantity, delivery date, and price.");
    return;
  }

  try {
    await api("/sales-orders", {
      method: "POST",
      body: JSON.stringify({
        customerName,
        customerPhone,
        customerEmail: valueOf("soCustomerEmail")?.trim() || "",
        customerGst: valueOf("soCustomerGst")?.trim() || "",
        customerAddress: valueOf("soCustomerAddress")?.trim() || "",
        skuId,
        quantity,
        expectedDeliveryDate: deliveryDate,
        salePrice,
        discount,
        advanceMode: valueOf("soAdvanceMode") || "",
        advanceAmount,
        specialInstructions: valueOf("soInstructions") || "",
        monogram: valueOf("soMonogram") || "",
        firstCall: valueOf("soFirstCall") || "Pending",
        source: valueOf("soSource") || "",
        deliveryMode: valueOf("soDeliveryMode") || "",
        orderDate: state.runDate,
      }),
    });
    closeDrawer();
    activeModule = "dashboard";
    await refreshState();
  } catch (err) {
    alert("Failed to create SO: " + err.message);
  }
}

async function confirmVendor(poId) {
  const po = state.purchaseOrders.find((item) => item.id === poId);
  if (!po || po.status !== "Vendor Pending") return false;
  const vendorId = valueOf(`vendor-${poId}`);
  const vendor = getVendor(vendorId);
  if (!vendor) {
    alert("Select a valid vendor.");
    return false;
  }

  try {
    await api(`/purchase-orders/${encodeURIComponent(poId)}/confirm`, {
      method: "PATCH",
      body: JSON.stringify({ vendorId }),
    });
    activeModule = getPoStage(po) === "WIP" ? "wipPo" : "jwPo";
    await refreshState();
    return true;
  } catch (err) {
    alert("Failed to confirm vendor: " + err.message);
    return false;
  }
}

async function cancelPurchaseOrder(poId) {
  const po = state.purchaseOrders.find((item) => item.id === poId);
  if (!canCancelPo(po)) return;
  const stage = getPoStage(po);
  const confirmed = await showConfirm(
    `Cancel ${stage} PO ${po.id}?`,
    `This will reopen the linked SO and create a replacement pending ${stage} PO.`
  );
  if (!confirmed) return;

  try {
    await api(`/purchase-orders/${encodeURIComponent(poId)}/cancel`, {
      method: "PATCH",
    });
    activeModule = stage === "WIP" ? "wipPo" : "jwPo";
    await refreshState();
  } catch (err) {
    alert("Failed to cancel PO: " + err.message);
  }
}

function getBufferPlan(targetPoId) {
  const { poViews } = getDerived();
  const target = poViews.find((po) => po.id === targetPoId && po.status === "Vendor Pending");
  const empty = { target, candidates: [], selected: [], coveredQty: 0, remainingQty: target?.quantity || 0 };
  if (!target || !target.so || getPoStage(target) !== "JW") return empty;

  const candidates = poViews
    .filter((po) => {
      return po.id !== target.id
        && po.skuId === target.skuId
        && getPoStage(po) === "JW"
        && ["Confirmed", "In Production"].includes(po.status)
        && po.vendor
        && po.so
        && parseDate(po.so.expectedDeliveryDate) > parseDate(target.so.expectedDeliveryDate)
        && !po.bufferReplacementFor
        && Number(po.quantity || 0) > 0;
    })
    .sort((left, right) => {
      const byDelivery = parseDate(left.so.expectedDeliveryDate) - parseDate(right.so.expectedDeliveryDate);
      if (byDelivery !== 0) return byDelivery;
      return Number(left.quantity || 0) - Number(right.quantity || 0);
    });

  let remainingQty = Number(target.quantity || 0);
  const selected = [];
  for (const po of candidates) {
    if (remainingQty <= 0) break;
    const useQty = Math.min(Number(po.quantity || 0), remainingQty);
    selected.push({ po, sourceSo: po.so, useQty });
    remainingQty -= useQty;
  }

  return {
    target,
    candidates,
    selected,
    coveredQty: Number(target.quantity || 0) - remainingQty,
    remainingQty
  };
}

async function applyBufferMatch(targetPoId) {
  const plan = getBufferPlan(targetPoId);
  if (!plan.target || plan.coveredQty <= 0) return;

  const matches = plan.selected.map((match) => ({
    sourcePoId: match.po.id,
  }));

  try {
    await api("/buffer-match", {
      method: "POST",
      body: JSON.stringify({ targetPoId, matches }),
    });
    activeModule = "dashboard";
    await refreshState();
  } catch (err) {
    alert("Failed to apply buffer match: " + err.message);
  }
}

async function receivePurchaseOrder(poId) {
  const po = state.purchaseOrders.find((item) => item.id === poId);
  if (!po || !["Confirmed", "In Production"].includes(po.status)) return;
  const stage = getPoStage(po);

  try {
    await api(`/purchase-orders/${encodeURIComponent(poId)}/receive`, {
      method: "PATCH",
    });
    activeModule = stage === "WIP" ? "wipInward" : "jwInward";
    await refreshState();
  } catch (err) {
    alert("Failed to receive PO: " + err.message);
  }
}

function createJwPoFromWip(wipPo) {
  const alreadyCreated = state.purchaseOrders.some((po) => po.sourceWipPoId === wipPo.id);
  if (alreadyCreated) return;
  state.purchaseOrders.push({
    id: nextId(state.purchaseOrders, "JWOUT"),
    stage: "JW",
    soId: wipPo.soId,
    clientOrderRef: wipPo.clientOrderRef || "",
    clientCustomerName: wipPo.clientCustomerName || "",
    skuId: wipPo.skuId,
    quantity: wipPo.quantity,
    vendorId: "",
    poDate: state.runDate,
    expectedReadyDate: "",
    status: "Vendor Pending",
    autoCreated: true,
    whatsappMessageId: "",
    sourceWipPoId: wipPo.id
  });
}

async function createInvoice(soId) {
  const so = getSo(soId);
  if (!so) return;

  try {
    await api("/invoices", {
      method: "POST",
      body: JSON.stringify({ soId }),
    });
    activeModule = "invoice";
    await refreshState();
  } catch (err) {
    alert("Failed to create invoice: " + err.message);
  }
}

async function createPosInvoice() {
  const barcodeCode = valueOf("posBarcode");
  const item = getAvailablePosBarcodes().find((entry) => entry.barcode.code === barcodeCode);
  if (!item) {
    alert("Select an available barcode.");
    return;
  }

  try {
    await api("/pos-invoices", {
      method: "POST",
      body: JSON.stringify({
        barcodeId: item.barcode.id,
        barcodeCode: item.barcode.code,
        soId: item.barcode.soId,
        skuId: item.barcode.skuId,
        customerName: item.customer?.name || "Walk-in Customer",
        paymentMode: valueOf("posPaymentMode") || "UPI",
        amount: Math.round(Number(item.sku?.salePrice || 0)),
      }),
    });
    activeModule = "billing";
    await refreshState();
  } catch (err) {
    alert("Failed to create POS invoice: " + err.message);
  }
}

async function payVendor(ledgerId) {
  const payable = state.ledger.find((row) => row.id === ledgerId && row.type === "PO Payable");
  if (!payable || payable.status !== "Open") return;

  const mode = valueOf(`vendorPayMode-${payable.id}`) || "Bank Transfer";

  try {
    await api(`/payments/${encodeURIComponent(ledgerId)}/pay`, {
      method: "POST",
      body: JSON.stringify({ mode }),
    });
    activeModule = "payments";
    await refreshState();
  } catch (err) {
    alert("Failed to process payment: " + err.message);
  }
}

async function addCustomer() {
  const type = valueOf("customerType") || "B2C";
  const firstName = valueOf("customerFirstName").trim();
  const lastName = valueOf("customerLastName").trim();
  const phone = valueOf("customerPhone").trim();
  const name = [firstName, lastName].filter(Boolean).join(" ");

  if (!name || !phone) {
    alert("Customer name and phone are required.");
    return;
  }

  try {
    await api("/customers", {
      method: "POST",
      body: JSON.stringify({
        type,
        name,
        phone,
        email: valueOf("customerEmail").trim(),
        gst: valueOf("customerGst").trim().toUpperCase(),
        address: valueOf("customerAddress").trim(),
        city: valueOf("customerCity").trim(),
        pincode: valueOf("customerPincode").trim(),
      }),
    });
    activeModule = "inventory";
    await refreshState();
  } catch (err) {
    alert("Failed to add customer: " + err.message);
  }
}

async function removeCustomer(customerId) {
  try {
    await api(`/customers/${encodeURIComponent(customerId)}/remove`, {
      method: "PATCH",
    });
    activeModule = "masters";
    await refreshState();
  } catch (err) {
    alert("Failed to remove customer: " + err.message);
  }
}

async function restoreCustomer(customerId) {
  try {
    await api(`/customers/${encodeURIComponent(customerId)}/restore`, {
      method: "PATCH",
    });
    activeModule = "masters";
    await refreshState();
  } catch (err) {
    alert("Failed to restore customer: " + err.message);
  }
}

async function addSku() {
  const id = valueOf("skuId").trim().toUpperCase();
  const designName = valueOf("skuDesignName").trim();
  const salePrice = Number(valueOf("skuSalePrice"));

  if (!id || !designName || salePrice < 0) {
    alert("Enter a unique SKU code, design name and valid sale price.");
    return;
  }

  try {
    await api("/skus", {
      method: "POST",
      body: JSON.stringify({
        id,
        designName,
        shape: valueOf("skuShape").trim() || "Custom",
        color: valueOf("skuColor").trim() || "Custom",
        mrp: Math.round(Number(valueOf("skuMrp") || salePrice)),
        salePrice: Math.round(salePrice),
        gstRate: Number(valueOf("skuGstRate") || 0),
        stock: Math.max(0, Math.round(Number(valueOf("skuOpeningStock") || 0))),
      }),
    });
    closeDrawer();
    activeModule = "inventory";
    await refreshState();
  } catch (err) {
    alert("Failed to add SKU: " + err.message);
  }
}

async function addVendor() {
  const name = valueOf("vendorName").trim();
  const phone = valueOf("vendorPhone").trim();
  const skuIds = parseSkuIds(valueOf("vendorSkuIds"));
  const leadTimeDays = Math.round(Number(valueOf("vendorLeadTime") || 0));
  const stageValue = valueOf("vendorStage") || "WIP";
  const stageTypes = stageValue === "Both" ? ["WIP", "JW"] : [stageValue].map(normalizeStage);

  if (!name || !phone || leadTimeDays <= 0 || !skuIds.length) {
    alert("Vendor name, phone, lead time and at least one valid SKU are required.");
    return;
  }

  const rates = parseVendorRates(valueOf("vendorRates"));
  skuIds.forEach((skuId) => {
    const sku = getSku(skuId);
    if (!rates[skuId] && sku) rates[skuId] = Math.round(sku.salePrice * 0.7);
  });

  try {
    await api("/vendors", {
      method: "POST",
      body: JSON.stringify({
        name,
        phone,
        leadTimeDays,
        gst: valueOf("vendorGst").trim().toUpperCase(),
        pan: valueOf("vendorPan").trim().toUpperCase(),
        tdsRate: Number(valueOf("vendorTdsRate") || 0),
        stageTypes,
        skuIds,
        rates,
      }),
    });
    closeDrawer();
    activeModule = "masters";
    await refreshState();
  } catch (err) {
    alert("Failed to add vendor: " + err.message);
  }
}

async function createCancellationRequest() {
  const soId = valueOf("cancelSo");
  if (!soId) return;

  try {
    await api("/cancellations", {
      method: "POST",
      body: JSON.stringify({
        soId,
        type: valueOf("cancelType"),
        decision: valueOf("cancelDecision"),
        reason: valueOf("cancelReason"),
        remark: valueOf("cancelRemark"),
      }),
    });
    closeDrawer();
    activeModule = "returns";
    await refreshState();
  } catch (err) {
    alert("Failed to create request: " + err.message);
  }
}

async function approveCancellationRequest(requestId) {
  const request = state.cancellationRequests.find((item) => item.id === requestId);
  if (!request || request.status !== "Approval Pending") return;

  try {
    await api(`/cancellations/${encodeURIComponent(requestId)}/approve`, {
      method: "PATCH",
    });
    await refreshState();
  } catch (err) {
    alert("Failed to approve request: " + err.message);
  }
}

function buildVendorMessage(vendorId, triggerPoId) {
  const { vendor, openPOs, totalQty, body } = buildVendorMessagePayload(vendorId, triggerPoId);

  return {
    id: nextId(state.whatsappOutbox, "WA"),
    vendorId,
    vendorName: vendor.name,
    targetPhone: VENDOR_WHATSAPP_NUMBER,
    whatsappUrl: buildWhatsAppUrl(body),
    triggerPoId,
    sentAt: state.runDate,
    totalQty,
    poCount: openPOs.length,
    body
  };
}

function getConfirmVendorWhatsAppUrl(poId) {
  const po = state.purchaseOrders.find((item) => item.id === poId);
  if (!po) return "#";
  const vendorId = valueOf(`vendor-${poId}`) || getVendorOptions(po)[0]?.id || po.vendorId;
  if (!vendorId) return "#";
  return buildWhatsAppUrl(buildVendorMessagePayload(vendorId, poId, poId).body);
}

function getWhatsAppUrl(message) {
  return message.whatsappUrl || buildWhatsAppUrl(message.body);
}

function buildVendorMessagePayload(vendorId, triggerPoId, pendingPoId = "") {
  const vendor = getVendor(vendorId);
  const openPOs = getVendorMessagePOs(vendorId, pendingPoId);
  const lines = openPOs.map((po, index) => {
    const orderRef = po.so?.id || po.clientOrderRef || "-";
    const skuId = po.sku?.id || po.skuId;
    const designName = po.sku?.designName || po.skuId;
    const deliveryDate = po.so?.expectedDeliveryDate || po.expectedReadyDate || po.poDate;
    return `${index + 1}. ${getStageLabel(getPoStage(po))} ${po.id} / ${orderRef} - ${skuId} ${designName} - ${po.quantity} pcs - delivery ${formatDate(parseDate(deliveryDate))}`;
  });
  const totalQty = openPOs.reduce((sum, po) => sum + Number(po.quantity || 0), 0);
  const body = [
    `Hi ${vendor.name},`,
    "",
    "Please confirm the pending Love2Bag production schedule:",
    ...lines,
    "",
    `Total pending quantity: ${totalQty} pcs`,
    "Please reply with accepted quantity and dispatch commitment for each PO.",
    "",
    "- Love2Bag Operations"
  ].join("\n");

  return { vendor, openPOs, totalQty, body, triggerPoId };
}

function getVendorMessagePOs(vendorId, pendingPoId = "") {
  const { poViews } = getDerived();
  return poViews
    .filter((po) => {
      const isExistingOpen = po.vendorId === vendorId && ["Confirmed", "In Production"].includes(po.status);
      const isPendingForThisVendor = pendingPoId && po.id === pendingPoId;
      return isExistingOpen || isPendingForThisVendor;
    })
    .map((po) => {
      if (po.id !== pendingPoId) return po;
      return {
        ...po,
        vendorId,
        vendor: getVendor(vendorId),
        status: "Confirmed"
      };
    })
    .sort((left, right) => {
      const leftDate = left.so?.expectedDeliveryDate || left.expectedReadyDate || left.poDate;
      const rightDate = right.so?.expectedDeliveryDate || right.expectedReadyDate || right.poDate;
      return parseDate(leftDate) - parseDate(rightDate);
    });
}

function buildWhatsAppUrl(body) {
  return `https://wa.me/${VENDOR_WHATSAPP_NUMBER}?text=${encodeURIComponent(body)}`;
}

async function copyWhatsAppMessage(messageId) {
  const message = state.whatsappOutbox.find((item) => item.id === messageId);
  if (!message) return;
  try {
    await navigator.clipboard.writeText(message.body);
    alert("Message copied.");
  } catch {
    alert("Copy is blocked in this browser. The message is visible in the row preview.");
  }
}

function downloadSalesOrderSheet() {
  const { orderViews } = getDerived();
  const headers = [
    "Order Date",
    "Expected Delivery Date",
    "Order Number",
    "Customer Number",
    "Customer",
    "Mobile No",
    "Email ID",
    "Customer GST",
    "Source",
    "Delivery Mode",
    "Monogram",
    "Design Name SKU Code",
    "Design Name",
    "Design Shape",
    "Color",
    "Qty",
    "MRP",
    "Sale Price",
    "GST @ 12%",
    "Discount",
    "Advance Mode",
    "Advance Amount",
    "Balance Amount",
    "Quality Check",
    "Dispatch Approval",
    "Delivery Status",
    "Tracking No",
    "Invoice No",
    "Linked POs",
    "Status"
  ];
  const rows = orderViews.map((order) => [
    order.orderDate,
    order.expectedDeliveryDate,
    order.id,
    order.customer.number,
    order.customer.name,
    order.customer.phone,
    order.customer.email,
    order.customer.gst,
    order.source,
    order.deliveryMode,
    order.monogram,
    order.sku?.id || order.skuId,
    order.sku?.designName || order.skuId,
    order.sku?.shape || "",
    order.sku?.color || "",
    order.quantity,
    order.sku?.mrp || 0,
    order.salePrice,
    order.totals.gst,
    order.discount,
    order.advanceMode,
    order.advanceAmount,
    order.totals.balance,
    order.qualityCheck,
    order.dispatchApproval,
    order.deliveryStatus,
    order.trackingNo || "",
    order.invoice?.id || "",
    order.linkedPOs.map((po) => `${po.id}:${po.status}:${po.vendor?.name || "Vendor pending"}:${po.quantity}`).join(" | "),
    order.status
  ]);
  const csv = [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `Love2Bag-SO-Sheet-${state.runDate}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function downloadPoSheet(filter = "all") {
  const { poViews } = getDerived();
  let rows = poViews;
  let filename = `Love2Bag-PO-All-${state.runDate}.csv`;

  if (filter === "wip") {
    rows = poViews.filter((po) => getPoStage(po) === "WIP");
    filename = `Love2Bag-PO-WIP-${state.runDate}.csv`;
  }
  if (filter === "jw") {
    rows = poViews.filter((po) => getPoStage(po) === "JW");
    filename = `Love2Bag-PO-JW-${state.runDate}.csv`;
  }

  const headers = [
    "Stage",
    "PO Number",
    "SO Number",
    "Customer",
    "SKU Code",
    "Design Name",
    "Quantity",
    "Vendor",
    "Vendor Phone",
    "PO Date",
    "Expected Ready Date",
    "Rate",
    "Amount",
    "TDS Rate",
    "TDS Amount",
    "Net Payable",
    "Status"
  ];

  const csvRows = rows.map((po) => {
    const vendor = po.vendor || null;
    const rate = vendor ? getVendorRate(vendor, po.skuId) : "";
    const amount = vendor ? calculatePoAmount(po, vendor) : "";
    const tdsRate = Number(vendor?.tdsRate || 0);
    const tdsAmount = amount ? Math.round(Number(amount) * (tdsRate / 100)) : "";
    const netPayable = amount ? Number(amount) - Number(tdsAmount || 0) : "";
    return [
      getStageLabel(getPoStage(po)),
      po.id,
      po.so?.id || po.clientOrderRef || "",
      po.customer?.name || po.clientCustomerName || "",
      po.sku?.id || po.skuId,
      po.sku?.designName || po.skuId,
      po.quantity,
      vendor?.name || "Pending",
      vendor?.phone || "",
      po.poDate || "",
      po.expectedReadyDate || "",
      rate,
      amount,
      tdsRate ? `${tdsRate}%` : "0%",
      tdsAmount,
      netPayable,
      po.status
    ];
  });

  const csv = [headers, ...csvRows].map((row) => row.map(csvCell).join(",")).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  document.querySelectorAll(".dropdown-menu.open").forEach((item) => item.classList.remove("open"));
  document.querySelectorAll(".dropdown-trigger[aria-expanded='true']").forEach((item) => item.setAttribute("aria-expanded", "false"));
}

function showSalesOrderProof(soId) {
  const { orderViews } = getDerived();
  const order = orderViews.find((item) => item.id === soId);
  if (!order) return;
  const skuId = order.sku?.id || order.skuId;
  const designName = order.sku?.designName || order.skuId;
  const color = order.sku?.color || "";
  const html = buildProofDocument({
    label: "Sales Order Confirmation",
    documentNo: order.id,
    status: order.status,
    accent: "#2563eb",
    toTitle: "Customer",
    to: partyFromCustomer(order.customer),
    meta: [
      ["Order Date", formatDate(parseDate(order.orderDate))],
      ["Expected Delivery", formatDate(parseDate(order.expectedDeliveryDate))],
      ["Source", order.source],
      ["Delivery Mode", order.deliveryMode],
      ["First Call", order.firstCall],
      ["Advance", formatMoney(order.advanceAmount || 0)]
    ],
    lineHeaders: ["SKU", "Design", "Qty", "Sale Price", "Amount"],
    lineRows: [[skuId, `${designName} ${color}`, order.quantity, formatMoney(order.salePrice), formatMoney(order.totals.subtotal)]],
    totals: [
      ["Subtotal", formatMoney(order.totals.subtotal)],
      ["GST @ 12%", formatMoney(order.totals.gst)],
      ["Discount", formatMoney(order.discount || 0)],
      ["Total", formatMoney(order.totals.total)],
      ["Balance", formatMoney(order.totals.balance)]
    ],
    notes: [
      order.specialInstructions || "No special instruction.",
      "Auto PO is created when this SO is submitted.",
      "This document can be printed or saved as PDF from the system."
    ]
  });
  openProof(html, `${order.id} SO proof`);
}

function showPurchaseOrderProof(poId) {
  const { poViews } = getDerived();
  const po = poViews.find((item) => item.id === poId);
  if (!po || !po.vendor) return;
  const amount = calculatePoAmount(po, po.vendor);
  const skuId = po.sku?.id || po.skuId;
  const designName = po.sku?.designName || po.skuId;
  const orderRef = po.so?.id || po.clientOrderRef || "-";
  const customerDate = po.so?.expectedDeliveryDate || po.expectedReadyDate || po.poDate;
  const html = buildProofDocument({
    label: "Purchase Order",
    documentNo: po.id,
    status: po.status,
    accent: "#0f766e",
    toTitle: "Vendor",
    to: partyFromVendor(po.vendor),
    meta: [
      ["PO Stage", getStageLabel(getPoStage(po))],
      ["PO Date", formatDate(parseDate(po.poDate))],
      ["Linked SO", orderRef],
      ["Customer Delivery", formatDate(parseDate(customerDate))],
      ["Expected Ready", po.expectedReadyDate ? formatDate(parseDate(po.expectedReadyDate)) : "-"],
      ["Lead Time", `${po.vendor.leadTimeDays} days`],
      ["WA Batch", po.whatsappMessageId || "-"]
    ],
    lineHeaders: ["SKU", "Design", "Qty", "Vendor Rate", "Amount"],
    lineRows: [[skuId, designName, po.quantity, formatMoney(getVendorRate(po.vendor, po.skuId)), formatMoney(amount)]],
    totals: [
      ["PO Value", formatMoney(amount)],
      ["TDS Rate", `${po.vendor.tdsRate}%`],
      ["Estimated Payable", formatMoney(amount)]
    ],
    notes: [
      "This PO follows mapped vendor capability.",
      "Vendor should confirm accepted quantity and dispatch commitment."
    ]
  });
  openProof(html, `${po.id} PO proof`);
}

function showInvoiceProof(invoiceId) {
  const invoice = state.invoices.find((item) => item.id === invoiceId);
  const so = invoice ? getSo(invoice.soId) : null;
  const customer = so ? getOrderCustomer(so) : null;
  const sku = so ? getSku(so.skuId) : null;
  if (!invoice || !so || !customer || !sku) return;
  const html = buildProofDocument({
    label: "Tax Invoice",
    documentNo: invoice.id,
    status: invoice.status,
    accent: "#2563eb",
    toTitle: "Bill To",
    to: partyFromCustomer(customer),
    meta: [
      ["Invoice Date", formatDate(parseDate(invoice.date))],
      ["SO", so.id],
      ["Delivery Mode", so.deliveryMode],
      ["Tracking No", invoice.trackingNo],
      ["Payment", so.advanceMode],
      ["Balance", formatMoney(invoice.balance)]
    ],
    lineHeaders: ["SKU", "Design", "Qty", "Sale Price", "Amount"],
    lineRows: [[sku.id, sku.designName, so.quantity, formatMoney(so.salePrice), formatMoney(invoice.subtotal)]],
    totals: [
      ["Subtotal", formatMoney(invoice.subtotal)],
      ["GST @ 12%", formatMoney(invoice.gst)],
      ["Invoice Total", formatMoney(invoice.total)],
      ["Advance", formatMoney(invoice.advance)],
      ["Balance", formatMoney(invoice.balance)]
    ],
    notes: [
      "Dispatch approved and invoice generated inside Love2Bag Operations.",
      "This replaces the Tally invoice handoff in the system."
    ]
  });
  openProof(html, `${invoice.id} invoice proof`);
}

function buildBarcodeLabelDocument(batch) {
  return `
    <!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <title>${escapeHtml(batch.receipt.id)} barcode labels</title>
        <style>
          * { box-sizing: border-box; }
          body { margin: 0; background: #eef3f6; color: #172033; font-family: Arial, sans-serif; }
          .page { width: 210mm; min-height: 297mm; margin: 14px auto; background: #fff; padding: 18px; }
          .header { display: flex; justify-content: space-between; gap: 16px; border-bottom: 1px solid #dce5ec; padding-bottom: 12px; margin-bottom: 14px; }
          h1 { margin: 0; font-size: 20px; }
          .meta { color: #607086; font-size: 12px; line-height: 1.5; }
          .labels { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
          .label { border: 1px solid #cfd8e3; border-radius: 6px; min-height: 72px; padding: 9px; page-break-inside: avoid; }
          .label-top { display: flex; justify-content: space-between; gap: 8px; color: #607086; font-size: 9px; font-weight: 700; text-transform: uppercase; }
          .bars { height: 20px; margin: 8px 0; background: repeating-linear-gradient(90deg, #111827 0 2px, transparent 2px 4px, #111827 4px 5px, transparent 5px 8px); }
          .code { font-family: Consolas, 'Courier New', monospace; font-size: 11px; font-weight: 800; letter-spacing: 0.03em; }
          .foot { margin-top: 4px; color: #607086; font-size: 9px; }
          @media print { body { background: #fff; } .page { width: auto; min-height: auto; margin: 0; padding: 0; } }
        </style>
      </head>
      <body>
        <main class="page">
          <section class="header">
            <div>
              <h1>${escapeHtml(COMPANY.name)} Barcode Labels</h1>
              <div class="meta">${escapeHtml(batch.receipt.id)} / ${escapeHtml(batch.receipt.poId)} / ${escapeHtml(batch.receipt.soId)}<br>${escapeHtml(batch.sku?.id || batch.receipt.skuId)} - ${escapeHtml(batch.sku?.designName || "")}</div>
            </div>
            <div class="meta">Vendor: ${escapeHtml(batch.vendor?.name || "Vendor")}<br>Generated: ${formatDate(parseDate(batch.receipt.date))}<br>Total: ${batch.barcodes.length} units</div>
          </section>
          <section class="labels">
            ${batch.barcodes.map((barcode, index) => `
              <article class="label">
                <div class="label-top"><span>${escapeHtml(batch.receipt.poId)}</span><span>${String(index + 1).padStart(3, "0")} / ${batch.barcodes.length}</span></div>
                <div class="bars" aria-hidden="true"></div>
                <div class="code">${escapeHtml(barcode.code)}</div>
                <div class="foot">${escapeHtml(batch.receipt.soId)} / ${escapeHtml(batch.customer?.name || "Customer")}</div>
              </article>
            `).join("")}
          </section>
        </main>
      </body>
    </html>
  `;
}

function buildProofDocument(config) {
  return `
    <!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <title>${escapeHtml(config.documentNo)}</title>
        <style>
          :root { --accent: ${config.accent}; --ink: #172033; --muted: #607086; --line: #dce5ec; }
          * { box-sizing: border-box; }
          body { margin: 0; background: #eef3f6; color: var(--ink); font-family: Arial, sans-serif; font-size: 13px; }
          .page { width: 210mm; min-height: 297mm; margin: 18px auto; background: #fff; padding: 26px; box-shadow: 0 18px 46px rgba(29, 41, 57, 0.18); }
          .shell { border: 1px solid var(--line); border-radius: 8px; overflow: hidden; }
          .hero { display: grid; grid-template-columns: 1fr auto; gap: 20px; padding: 24px; background: var(--accent); color: #fff; }
          .brand { font-size: 28px; font-weight: 800; }
          .legal { margin-top: 6px; opacity: 0.88; line-height: 1.5; }
          .doc { text-align: right; }
          .doc h1 { margin: 0; font-size: 24px; text-transform: uppercase; }
          .doc-no { margin-top: 8px; font-size: 15px; font-weight: 800; }
          .status { display: inline-block; margin-top: 10px; padding: 6px 10px; border-radius: 999px; background: rgba(255,255,255,0.16); font-weight: 800; }
          .content { padding: 24px; }
          .parties { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px; margin-bottom: 18px; }
          .box { border: 1px solid var(--line); border-radius: 8px; padding: 14px; background: #fbfdff; }
          .label { margin: 0 0 8px; color: var(--accent); font-size: 11px; font-weight: 800; text-transform: uppercase; }
          .box h2 { margin: 0 0 8px; font-size: 18px; }
          .box p { margin: 4px 0; color: var(--muted); line-height: 1.45; }
          .meta { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin-bottom: 18px; }
          .meta span { display: block; color: var(--muted); font-size: 10px; font-weight: 800; text-transform: uppercase; }
          .meta strong { display: block; margin-top: 5px; }
          table { width: 100%; border-collapse: collapse; margin: 8px 0 18px; }
          th { background: #f2f6fb; color: #475467; font-size: 11px; text-transform: uppercase; }
          th, td { border: 1px solid var(--line); padding: 11px; text-align: left; }
          td:last-child, th:last-child { text-align: right; }
          .summary { display: grid; grid-template-columns: minmax(0, 1fr) 270px; gap: 18px; align-items: start; }
          .notes ul { margin: 8px 0 0; padding-left: 18px; color: var(--muted); line-height: 1.5; }
          .totals { border: 1px solid var(--line); border-radius: 8px; overflow: hidden; }
          .total-row { display: flex; justify-content: space-between; gap: 12px; padding: 11px 13px; border-bottom: 1px solid var(--line); }
          .total-row:last-child { border-bottom: 0; }
          .grand { background: #f8fbff; color: var(--accent); font-size: 16px; }
          .signatures { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 26px; margin-top: 22px; }
          .signature { padding-top: 34px; border-top: 1px solid #98a2b3; color: var(--muted); font-weight: 700; }
          .footer { margin-top: 18px; color: var(--muted); font-size: 11px; text-align: center; }
          @media print { body { background: #fff; } .page { width: auto; min-height: auto; margin: 0; padding: 0; box-shadow: none; } }
        </style>
      </head>
      <body>
        <div class="page">
          <section class="shell">
            <header class="hero">
              <div>
                <div class="brand">${escapeHtml(COMPANY.name)}</div>
                <div class="legal">${escapeHtml(COMPANY.legalName)}<br>${escapeHtml(COMPANY.address)}<br>${escapeHtml(COMPANY.gst)}</div>
              </div>
              <div class="doc">
                <h1>${escapeHtml(config.label)}</h1>
                <div class="doc-no">${escapeHtml(config.documentNo)}</div>
                <div class="status">${escapeHtml(config.status)}</div>
              </div>
            </header>
            <main class="content">
              <section class="parties">
                ${partyBlock("From", partyFromCompany())}
                ${partyBlock(config.toTitle, config.to)}
              </section>
              <section class="meta">${config.meta.map(([label, value]) => `<div class="box"><span>${escapeHtml(label)}</span><strong>${escapeHtml(String(value))}</strong></div>`).join("")}</section>
              <table>
                <thead><tr>${config.lineHeaders.map((header) => `<th>${escapeHtml(header)}</th>`).join("")}</tr></thead>
                <tbody>${config.lineRows.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(String(cell))}</td>`).join("")}</tr>`).join("")}</tbody>
              </table>
              <section class="summary">
                <div class="box notes">
                  <p class="label">Notes</p>
                  <ul>${config.notes.map((note) => `<li>${escapeHtml(note)}</li>`).join("")}</ul>
                </div>
                <div class="totals">${config.totals.map(([label, value], index) => `<div class="total-row ${index === config.totals.length - 1 ? "grand" : ""}"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`).join("")}</div>
              </section>
              <section class="signatures">
                <div class="signature">Prepared by Love2Bag</div>
                <div class="signature">Authorized / Received by</div>
              </section>
              <p class="footer">Generated on ${formatDate(parseDate(state.runDate))} from Love2Bag Operations System</p>
            </main>
          </section>
        </div>
      </body>
    </html>
  `;
}

function openProof(html, title) {
  els.proofTitle.textContent = title;
  els.proofFrame.srcdoc = html;
  els.proofDialog.showModal();
  window.lucide?.createIcons();
}

function partyBlock(title, party) {
  return `
    <div class="box">
      <p class="label">${escapeHtml(title)}</p>
      <h2>${escapeHtml(party.name)}</h2>
      <p>${escapeHtml(party.idLine)}</p>
      <p>${escapeHtml(party.address)}</p>
      <p>${escapeHtml(party.contact)}</p>
    </div>
  `;
}

function partyFromCompany() {
  return {
    name: COMPANY.legalName,
    idLine: COMPANY.gst,
    address: COMPANY.address,
    contact: `${COMPANY.email} - ${COMPANY.phone}`
  };
}

function partyFromCustomer(customer) {
  return {
    name: customer?.name || "Customer",
    idLine: `${customer?.number || customer?.id || ""}${customer?.gst ? ` / GST ${customer.gst}` : ""}`,
    address: [customer?.address, customer?.city, customer?.pincode, customer?.state].filter(Boolean).join(", ") || "-",
    contact: [customer?.phone, customer?.email].filter(Boolean).join(" - ") || "-"
  };
}

function partyFromVendor(vendor) {
  return {
    name: vendor.name,
    idLine: `GST ${vendor.gst} / PAN ${vendor.pan}`,
    address: "Vendor manufacturing address on file",
    contact: `${vendor.phone} - Lead time ${vendor.leadTimeDays} days`
  };
}

function getVendorOptions(po) {
  const stage = getPoStage(po);
  return state.vendors
    .filter((vendor) => {
      const skuIds = vendor.skuIds || [];
      return (!skuIds.length || skuIds.includes(po.skuId)) && (vendor.stageTypes || ["JW"]).includes(stage);
    })
    .map((vendor) => {
      const openQty = state.purchaseOrders
        .filter((item) => item.vendorId === vendor.id && item.skuId === po.skuId && ["Confirmed", "In Production"].includes(item.status))
        .reduce((sum, item) => sum + Number(item.quantity || 0), 0);
      return { ...vendor, openQty };
    })
    .sort((left, right) => {
      if (right.openQty !== left.openQty) return right.openQty - left.openQty;
      if (left.leadTimeDays !== right.leadTimeDays) return left.leadTimeDays - right.leadTimeDays;
      return left.name.localeCompare(right.name);
    });
}

function calculateOrderTotals(so, sku) {
  const quantity = Number(so.quantity || 0);
  const salePrice = Number(so.salePrice || sku?.salePrice || 0);
  const discount = Number(so.discount || 0);
  const subtotal = Math.max(0, quantity * salePrice - discount);
  const gst = Math.round(subtotal * ((sku?.gstRate || 12) / 100));
  const total = subtotal + gst;
  const advance = Number(so.advanceAmount || 0);
  return {
    subtotal,
    gst,
    total,
    advance,
    balance: Math.max(0, total - advance)
  };
}

function calculatePoAmount(po, vendor) {
  const rate = getVendorRate(vendor, po.skuId);
  const subtotal = Number(po.quantity || 0) * rate;
  return Math.round(subtotal * 1.12);
}

function getVendorRate(vendor, skuId) {
  return Number(vendor?.rates?.[skuId] || getSku(skuId)?.salePrice * 0.7 || 0);
}

function addLedger(type, ref, party, amount, status) {
  state.ledger.push({
    id: nextId(state.ledger, "LG"),
    date: state.runDate,
    type,
    ref,
    party,
    amount: Math.round(Number(amount || 0)),
    status
  });
}

function getSo(id) {
  return state.salesOrders.find((order) => order.id === id);
}

function getCustomer(id) {
  return state.customers.find((customer) => customer.id === id);
}

function getOrderCustomer(so, customersById = new Map(state.customers.map((customer) => [customer.id, customer]))) {
  const savedCustomer = customersById.get(so?.customerId);
  if (savedCustomer) return savedCustomer;
  return {
    id: so?.customerId || "",
    number: so?.customerId || so?.id || "",
    name: so?.customerName || "Customer",
    phone: so?.customerPhone || "",
    email: so?.customerEmail || "",
    gst: so?.customerGst || "",
    address: so?.customerAddress || "",
    city: so?.customerCity || "",
    pincode: so?.customerPincode || "",
    state: so?.customerState || ""
  };
}

function getSku(id) {
  return state.skus.find((sku) => sku.id === id);
}

function getVendor(id) {
  return state.vendors.find((vendor) => vendor.id === id);
}

function statPanel(label, value, note) {
  const cleanValue = Number(value || 0);
  return `
    <article class="stat-panel ${cleanValue === 0 ? "stat-clear" : ""}">
      <p class="stat-label">${escapeHtml(label)}</p>
      <p class="stat-value">${escapeHtml(String(cleanValue))}</p>
      <p class="stat-note">${cleanValue === 0 ? "Queue clear" : escapeHtml(note)}</p>
    </article>
  `;
}

function detailBox(label, value) {
  return `
    <div class="detail-box">
      <p class="detail-label">${escapeHtml(label)}</p>
      <p class="detail-value">${escapeHtml(String(value))}</p>
    </div>
  `;
}

function miniMetric(label, value, raw = false) {
  return `
    <div class="mini-metric">
      <span>${escapeHtml(label)}</span>
      <strong>${raw ? value : escapeHtml(String(value))}</strong>
    </div>
  `;
}

function timelineRow(number, title, text) {
  return `
    <div class="timeline-row">
      <div class="timeline-dot">${number}</div>
      <div>
        <strong>${escapeHtml(title)}</strong>
        <span class="subtext">${escapeHtml(text)}</span>
      </div>
    </div>
  `;
}

function badge(text, tone = "gray") {
  return `<span class="badge badge-${tone}">${escapeHtml(text)}</span>`;
}

function stageBadge(stage) {
  const cleanStage = getStageLabel(stage);
  return badge(cleanStage, cleanStage === "WIP" ? "blue" : "teal");
}

function getPoStage(po) {
  return normalizeStage(po?.stage);
}

function getStageLabel(stage) {
  return normalizeStage(stage);
}

function normalizeStage(stage) {
  return String(stage || "").toLowerCase() === "wip" ? "WIP" : "JW";
}

function statusBadge(status) {
  const displayStatus = status === "Posted" ? "Recorded" : status;
  let tone = "gray";
  if (["Vendor Pending", "Approval Pending", "Balance Due", "Open", "Partially Buffer Matched", "On Hold", "QC Pending", "Panel Pending", "Pending", "Vendor Selection Pending", "Vendor In Progress", "WIP PO Cancelled - Reopened", "JW PO Cancelled - Reopened"].includes(status)) tone = "amber";
  if (["Confirmed", "In Production", "WIP PO Confirmed", "JW PO Confirmed", "Ready for Dispatch", "Stock Available", "Dispatched", "Invoiced", "Paid", "Posted", "Recorded", "Issued", "Covered by Buffer", "Passed", "Verified", "Active"].includes(status)) tone = "green";
  if (["Cancelled", "Returned", "Failed"].includes(status)) tone = "red";
  return badge(displayStatus, tone);
}

function emptyState(title, text = "System ready for the next action.") {
  return `
    <div class="empty-state">
      <strong>${escapeHtml(title)}</strong>
      <span>${escapeHtml(text)}</span>
    </div>
  `;
}

function renderSimpleTable(headers, rows) {
  return `
    <div class="table-wrap">
      <table>
        <thead><tr>${headers.map((header) => `<th>${escapeHtml(header)}</th>`).join("")}</tr></thead>
        <tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(String(cell))}</td>`).join("")}</tr>`).join("")}</tbody>
      </table>
    </div>
  `;
}

function valueOf(id) {
  return document.getElementById(id)?.value || "";
}

function sumBy(items, key) {
  return items.reduce((sum, item) => sum + Number(item[key] || 0), 0);
}

function groupBy(items, key) {
  return items.reduce((map, item) => {
    const value = item[key];
    if (!map.has(value)) map.set(value, []);
    map.get(value).push(item);
    return map;
  }, new Map());
}

function chunkArray(items, size) {
  const chunks = [];
  for (let index = 0; index < items.length; index += size) chunks.push(items.slice(index, index + size));
  return chunks;
}

function buildTransactionId(prefix, paymentId) {
  return `${prefix}-${state.runDate.replaceAll("-", "")}-${paymentId.replace(/\D/g, "")}`;
}

function nextCustomerId() {
  const max = state.customers.reduce((highest, customer) => {
    const match = String(customer.id || "").match(/^CUST-(\d+)$/);
    return match ? Math.max(highest, Number(match[1])) : highest;
  }, 1000);
  return `CUST-${String(max + 1).padStart(4, "0")}`;
}

function nextCustomerNumber(type) {
  const prefix = type === "B2B" ? "B2B" : "B2C";
  const max = state.customers.reduce((highest, customer) => {
    const match = String(customer.number || "").match(new RegExp(`^${prefix}-(\\d+)$`));
    return match ? Math.max(highest, Number(match[1])) : highest;
  }, 0);
  return `${prefix}-${String(max + 1).padStart(4, "0")}`;
}

function nextVendorId() {
  const max = state.vendors.reduce((highest, vendor) => {
    const match = String(vendor.id || "").match(/^VEN-(\d+)$/);
    return match ? Math.max(highest, Number(match[1])) : highest;
  }, 0);
  return `VEN-${String(max + 1).padStart(2, "0")}`;
}

function parseSkuIds(value) {
  const seen = new Set();
  return String(value || "")
    .split(/[\s,]+/)
    .map((skuId) => skuId.trim().toUpperCase())
    .filter(Boolean)
    .filter((skuId) => {
      if (seen.has(skuId) || !getSku(skuId)) return false;
      seen.add(skuId);
      return true;
    });
}

function parseVendorRates(value) {
  return String(value || "")
    .split(/[\n,]+/)
    .reduce((rates, entry) => {
      const [rawSkuId, rawRate] = entry.split(/[:=]/);
      const skuId = rawSkuId?.trim().toUpperCase();
      const rate = Math.round(Number(rawRate));
      if (skuId && getSku(skuId) && rate > 0) rates[skuId] = rate;
      return rates;
    }, {});
}

function nextId(items, prefix, options = {}) {
  const fiscalYear = fiscalYearCode(state.runDate);
  const pad = options.pad ?? 3;
  const escapedPrefix = escapeRegex(prefix);
  const pattern = new RegExp(`^${escapedPrefix}/${fiscalYear}/(\\d+)`, "i");
  const max = items.reduce((highest, item) => {
    return collectCodeFields(item).reduce((fieldMax, value) => {
      const match = String(value || "").match(pattern);
      return match ? Math.max(fieldMax, Number(match[1])) : fieldMax;
    }, highest);
  }, 0);
  return `${prefix}/${fiscalYear}/${String(max + 1).padStart(pad, "0")}`;
}

function collectCodeFields(item) {
  return [item?.id, item?.ref, item?.clientPoNo, item?.clientOrderRef, item?.poId, item?.soId].filter(Boolean);
}

function fiscalYearCode(value) {
  const date = parseDate(value || new Date().toISOString().slice(0, 10));
  const year = date.getFullYear();
  const startYear = date.getMonth() >= 3 ? year : year - 1;
  return `${String(startYear).slice(-2)}-${String(startYear + 1).slice(-2)}`;
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseDate(value) {
  return new Date(`${value}T00:00:00`);
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function daysBetween(start, end) {
  const cleanStart = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const cleanEnd = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate());
  return Math.round((cleanEnd - cleanStart) / MS_PER_DAY);
}

function formatDate(date) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  }).format(date);
}

function formatInputDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatMoney(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(Number(value || 0));
}

function csvCell(value) {
  return `"${String(value ?? "").replaceAll('"', '""')}"`;
}

function downloadTextFile(text, filename, type = "text/plain;charset=utf-8") {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

// ── Settings / User Management ───────────────────────────
let settingsUsers = [];

async function loadSettingsUsers() {
  try {
    const users = await api("/users");
    settingsUsers = users || [];
  } catch {
    settingsUsers = [];
  }
}

function renderSettings() {
  if (!currentUser || currentUser.role !== "ADMIN") {
    return `<section class="section-panel"><div class="section-body">${emptyState("Access Denied", "Only admins can access settings.")}</div></section>`;
  }

  // Load users async then re-render the settings panel
  if (!settingsUsers.length) {
    loadSettingsUsers().then(() => {
      if (activeModule === "settings") {
        els.viewRoot.innerHTML = renderSettingsContent();
        window.lucide?.createIcons();
      }
    });
    return `<section class="section-panel"><div class="section-body" style="padding:40px;text-align:center;color:var(--ink-muted)">Loading users...</div></section>`;
  }

  return renderSettingsContent();
}

function renderSettingsContent() {
  const ROLES = ["ADMIN", "OPERATIONS", "FINANCE", "VIEWER"];

  return `
    <section class="section-panel">
      <div class="section-header">
        <div>
          <h3>User Management</h3>
          <span class="subtext">${settingsUsers.length} user${settingsUsers.length === 1 ? "" : "s"} registered</span>
        </div>
        <button class="primary-button" data-action="open-create-user-form" type="button">
          <i data-lucide="user-plus"></i><span>Create User</span>
        </button>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Status</th>
              <th>Created</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${settingsUsers.map((user) => {
              const isLocked = user.lockedUntil && new Date(user.lockedUntil) > new Date();
              const isSelf = user.email === currentUser?.email;
              return `
                <tr>
                  <td><strong>${escapeHtml(user.name)}</strong>${isSelf ? ' <span class="badge badge-teal">You</span>' : ""}</td>
                  <td>${escapeHtml(user.email)}</td>
                  <td>
                    <select class="inline-select compact-select" data-action="change-user-role" data-user-id="${escapeHtml(user.id)}" ${isSelf ? "disabled" : ""}>
                      ${ROLES.map((r) => `<option value="${r}" ${user.role === r ? "selected" : ""}>${r}</option>`).join("")}
                    </select>
                  </td>
                  <td>${isLocked ? badge("Locked", "red") : badge("Active", "green")}</td>
                  <td>${user.createdAt ? new Date(user.createdAt).toLocaleDateString() : "-"}</td>
                  <td>
                    <div class="row-actions">
                      ${isLocked ? `<button class="ghost-button" data-action="unlock-user" data-user-id="${escapeHtml(user.id)}" type="button"><i data-lucide="lock-open"></i><span>Unlock</span></button>` : ""}
                      ${!isSelf ? `<button class="ghost-button" data-action="reset-user-password" data-user-id="${escapeHtml(user.id)}" type="button"><i data-lucide="key-round"></i><span>Reset Pwd</span></button>` : ""}
                    </div>
                  </td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function renderCreateUserForm() {
  return `
    <div class="form-grid">
      <label class="field">
        Name
        <input id="newUserName" type="text" placeholder="Full name" required />
      </label>
      <label class="field">
        Email
        <input id="newUserEmail" type="email" placeholder="user@lovetobag.com" required />
      </label>
      <label class="field">
        Password
        <input id="newUserPassword" type="text" placeholder="Minimum 8 characters" required minlength="8" />
      </label>
      <label class="field">
        Role
        <select id="newUserRole">
          <option value="OPERATIONS">Operations</option>
          <option value="FINANCE">Finance</option>
          <option value="VIEWER">Viewer</option>
          <option value="ADMIN">Admin</option>
        </select>
      </label>
    </div>
    <div class="form-actions" style="margin-top:18px">
      <button class="primary-button" data-action="create-user" type="button">
        <i data-lucide="user-plus"></i><span>Create User</span>
      </button>
    </div>
  `;
}

async function createUser() {
  const name = valueOf("newUserName")?.trim();
  const email = valueOf("newUserEmail")?.trim();
  const password = valueOf("newUserPassword");
  const role = valueOf("newUserRole") || "VIEWER";

  if (!name || !email || !password || password.length < 8) {
    alert("Name, email, and password (min 8 chars) are required.");
    return;
  }

  try {
    await api("/users", {
      method: "POST",
      body: JSON.stringify({ name, email, password, role }),
    });
    closeDrawer();
    settingsUsers = [];
    activeModule = "settings";
    render();
  } catch (err) {
    alert("Failed to create user: " + err.message);
  }
}

async function changeUserRole(userId, newRole) {
  try {
    await api(`/users/${encodeURIComponent(userId)}`, {
      method: "PATCH",
      body: JSON.stringify({ role: newRole }),
    });
    settingsUsers = [];
    render();
  } catch (err) {
    alert("Failed to update role: " + err.message);
  }
}

async function unlockUser(userId) {
  try {
    await api(`/users/${encodeURIComponent(userId)}/unlock`, {
      method: "PATCH",
    });
    settingsUsers = [];
    render();
  } catch (err) {
    alert("Failed to unlock user: " + err.message);
  }
}

async function resetUserPassword(userId) {
  const newPassword = prompt("Enter new password (min 8 characters):");
  if (!newPassword || newPassword.length < 8) {
    if (newPassword !== null) alert("Password must be at least 8 characters.");
    return;
  }

  try {
    await api(`/users/${encodeURIComponent(userId)}/reset-password`, {
      method: "PATCH",
      body: JSON.stringify({ newPassword }),
    });
    alert("Password reset successfully.");
    settingsUsers = [];
    render();
  } catch (err) {
    alert("Failed to reset password: " + err.message);
  }
}

// Wire up settings actions in the existing event delegation
document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const { action } = button.dataset;

  if (action === "open-create-user-form") {
    openDrawer("Create User", renderCreateUserForm());
  }
  if (action === "create-user") createUser();
  if (action === "unlock-user") unlockUser(button.dataset.userId);
  if (action === "reset-user-password") resetUserPassword(button.dataset.userId);
});

document.addEventListener("change", (event) => {
  const select = event.target.closest("[data-action='change-user-role']");
  if (select) {
    changeUserRole(select.dataset.userId, select.value);
  }
});
