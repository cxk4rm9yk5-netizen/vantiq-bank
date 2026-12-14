
// VANTIQ BANK - CUSTOMER DASHBOARD
// This file must be named customer.js and kept beside customer.html.

const SUPABASE_URL = "https://xxwwhzsrmzdtigzsdfma.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_zj-NseBYEWurmx-MEA4lzQ_GRyhDnF8";

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let currentUser = null;
let customerProfile = null;
let customerAccount = null;

const $ = (id) => document.getElementById(id);

function showMessage(id, message, isError = false) {
  const element = $(id);
  if (!element) return;
  element.textContent = message;
  element.style.color = isError ? "#c23b47" : "#16865b";
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function formatAmount(amount, currency = "USDT") {
  const number = Number(amount || 0);
  return `${number.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 8
  })} ${currency}`;
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString();
}

function updateDashboardClock() {
  const now = new Date();
  const hour = now.getHours();
  let greeting = "Good evening";

  if (hour < 12) greeting = "Good morning";
  else if (hour < 18) greeting = "Good afternoon";

  const firstName = customerProfile?.full_name
    ? customerProfile.full_name.trim().split(/\s+/)[0]
    : "";

  if ($("greeting-message")) {
    $("greeting-message").textContent =
      `${greeting}${firstName ? `, ${firstName}` : ""}!`;
  }

  if ($("live-date")) {
    $("live-date").textContent = now.toLocaleDateString(undefined, {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric"
    });
  }

  if ($("live-clock")) {
    $("live-clock").textContent = now.toLocaleTimeString();
  }
}

function showDashboard() {
  $("login-screen")?.classList.add("hidden");
  $("dashboard")?.classList.remove("hidden");
  updateDashboardClock();
}

function showLogin() {
  $("dashboard")?.classList.add("hidden");
  $("login-screen")?.classList.remove("hidden");
}

function navigateTo(sectionName) {
  document.querySelectorAll(".dashboard-section").forEach((section) => {
    section.classList.add("hidden");
  });

  const target = $(`${sectionName}-section`);
  if (target) target.classList.remove("hidden");

  $("menu-panel")?.classList.add("hidden");
  $("menu-toggle")?.setAttribute("aria-expanded", "false");

  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function loadProfile() {
  const { data, error } = await db
    .from("customer_profiles")
    .select("id, full_name, email, account_status")
    .eq("id", currentUser.id)
    .maybeSingle();

  if (error) throw error;

  customerProfile = data || {
    full_name: currentUser.user_metadata?.full_name || "Customer",
    email: currentUser.email || "",
    account_status: "Active"
  };

  const name = customerProfile.full_name || "Customer";
  const email = customerProfile.email || currentUser.email || "—";
  const status = customerProfile.account_status || "Active";

  if ($("home-customer-name")) $("home-customer-name").textContent = name;
  if ($("home-account-status")) $("home-account-status").textContent = status;
  if ($("profile-name")) $("profile-name").textContent = name;
  if ($("profile-email")) $("profile-email").textContent = email;
  if ($("profile-status")) $("profile-status").textContent = status;

  updateDashboardClock();
}

async function loadAccount() {
  const { data, error } = await db
    .from("customer_accounts")
    .select("balance, currency, updated_at")
    .eq("user_id", currentUser.id)
    .maybeSingle();

  if (error) throw error;

  customerAccount = data;

  if (!data) {
    if ($("balance-amount")) $("balance-amount").textContent = "Account not set up";
    if ($("balance-updated")) {
      $("balance-updated").textContent = "Please contact customer support.";
    }
    if ($("profile-currency")) $("profile-currency").textContent = "—";
    return;
  }

  const currency = data.currency || "USDT";

  if ($("balance-amount")) {
    $("balance-amount").textContent = formatAmount(data.balance, currency);
  }

  if ($("balance-updated")) {
    $("balance-updated").textContent =
      `Last updated: ${data.updated_at ? formatDate(data.updated_at) : "Not available"}`;
  }

  if ($("profile-currency")) {
    $("profile-currency").textContent = currency;
  }
}

async function loadTransactions() {
  const body = $("transaction-list");
  if (!body) return;

  const { data, error } = await db
    .from("account_transactions")
    .select("transaction_type, amount, currency, description, reference, created_at")
    .eq("user_id", currentUser.id)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    body.innerHTML = `<tr><td colspan="4">Could not load transactions.</td></tr>`;
    console.error("Transaction history:", error);
    return;
  }

  if (!data?.length) {
    body.innerHTML = `<tr><td colspan="4">No posted transactions yet.</td></tr>`;
    return;
  }

  body.innerHTML = data.map((item) => `
    <tr>
      <td>${escapeHtml(formatDate(item.created_at))}</td>
      <td>${escapeHtml(item.transaction_type || "Transaction")}</td>
      <td>${escapeHtml(item.description || item.reference || "Account transaction")}</td>
      <td>${escapeHtml(formatAmount(item.amount, item.currency))}</td>
    </tr>
  `).join("");
}

async function loadRequests() {
  const body = $("request-list");
  if (!body) return;

  const tables = [
    { table: "deposit_requests", label: "Deposit" },
    { table: "withdrawal_requests", label: "Withdrawal" },
    { table: "transfer_requests", label: "Bank transfer", userColumn: "sender_id" }
  ];

  const results = await Promise.all(tables.map(async (item) => {
    const userColumn = item.userColumn || "user_id";

    const { data, error } = await db
      .from(item.table)
      .select("id, amount, currency, status, created_at")
      .eq(userColumn, currentUser.id)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      console.error(`Could not load ${item.table}:`, error);
      return [];
    }

    return (data || []).map((request) => ({
      ...request,
      requestType: item.label
    }));
  }));

  const allRequests = results.flat().sort((a, b) =>
    new Date(b.created_at) - new Date(a.created_at)
  );

  if (!allRequests.length) {
    body.innerHTML = `<tr><td colspan="4">You have not submitted any requests yet.</td></tr>`;
    return;
  }

  body.innerHTML = allRequests.map((request) => {
    const status = String(request.status || "Pending").toLowerCase();
    const statusClass = ["completed", "approved", "rejected"].includes(status)
      ? status
      : "";

    const displayStatus = status.charAt(0).toUpperCase() + status.slice(1);

    return `
      <tr>
        <td>${escapeHtml(formatDate(request.created_at))}</td>
        <td>${escapeHtml(request.requestType)}</td>
        <td>${escapeHtml(formatAmount(request.amount, request.currency))}</td>
        <td><span class="status ${statusClass}">${escapeHtml(displayStatus)}</span></td>
      </tr>
    `;
  }).join("");
}

async function refreshDashboard() {
  if (!currentUser) return;

  const button = $("refresh-balance");

  if (button) {
    button.disabled = true;
    button.textContent = "Refreshing...";
  }

  try {
    await Promise.all([
      loadAccount(),
      loadTransactions(),
      loadRequests()
    ]);
  } catch (error) {
    console.error(error);

    if ($("balance-updated")) {
      $("balance-updated").textContent = "Could not refresh account details.";
    }
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = "↻ Refresh";
    }
  }
}

async function submitDeposit(event) {
  event.preventDefault();

  const amount = Number($("deposit-amount").value);
  const currency = $("deposit-currency").value;
  const reference = $("deposit-reference").value.trim();

  if (!Number.isFinite(amount) || amount <= 0 || !reference) {
    showMessage("deposit-message", "Enter a valid amount and payment reference.", true);
    return;
  }

  const button = event.submitter;
  if (button) button.disabled = true;

  try {
    const { error } = await db.from("deposit_requests").insert({
      user_id: currentUser.id,
      amount,
      currency,
      reference,
      status: "Pending"
    });

    if (error) throw error;

    $("deposit-form").reset();

    showMessage(
      "deposit-message",
      "Your deposit request has been submitted. It will be credited only after verification."
    );

    await loadRequests();
  } catch (error) {
    console.error(error);
    showMessage("deposit-message", error.message || "Could not submit your deposit request.", true);
  } finally {
    if (button) button.disabled = false;
  }
}

// SECURE BANK WITHDRAWAL SUBMISSION
async function submitWithdrawal(event) {
  event.preventDefault();

  const amount = Number($("withdrawal-amount").value);
  const currency = $("withdrawal-currency").value;

  const bankName = $("withdrawal-bank-name").value.trim();
  const bankCountry = $("withdrawal-bank-country").value.trim();
  const accountHolder = $("withdrawal-account-holder").value.trim();
  const accountNumber = $("withdrawal-account-number").value.trim();
  const routingNumber = $("withdrawal-routing-number").value.trim();
  const swiftBic = $("withdrawal-swift").value.trim();

  if (
    !Number.isFinite(amount) ||
    amount <= 0 ||
    !bankName ||
    !bankCountry ||
    !accountHolder ||
    !accountNumber
  ) {
    showMessage(
      "withdrawal-message",
      "Please complete all required bank details and enter a valid amount.",
      true
    );
    return;
  }

  const button = event.submitter;
  if (button) button.disabled = true;

  try {
    const { data, error } = await db.rpc("customer_submit_withdrawal", {
      p_amount: amount,
      p_currency: currency,
      p_bank_name: bankName,
      p_bank_country: bankCountry,
      p_account_holder_name: accountHolder,
      p_account_number: accountNumber,
      p_routing_number: routingNumber || null,
      p_swift_bic: swiftBic || null
    });

    if (error) throw error;
    if (!data) throw new Error("The withdrawal request was not confirmed.");

    $("withdrawal-form").reset();

    showMessage(
      "withdrawal-message",
      "Your withdrawal request has been submitted. The amount has been reserved and your request is Pending."
    );

    await refreshDashboard();
  } catch (error) {
    console.error("Withdrawal submission:", error);

    showMessage(
      "withdrawal-message",
      error.message || "Could not submit your withdrawal request.",
      true
    );
  } finally {
    if (button) button.disabled = false;
  }
}

async function submitTransfer(event, transferType) {
  event.preventDefault();

  const isLocal = transferType === "local";
  const prefix = isLocal ? "local" : "international";
  const amount = Number($(`${prefix}-amount`).value);
  const currency = $(`${prefix}-currency`).value;

  if (!Number.isFinite(amount) || amount <= 0) {
    showMessage(`${prefix}-transfer-message`, "Enter a valid transfer amount.", true);
    return;
  }

  let details;

  if (isLocal) {
    const recipient = $(`${prefix}-recipient-name`).value.trim();
    const bank = $(`${prefix}-bank-name`).value.trim();
    const accountNumber = $(`${prefix}-account-number`).value.trim();
    const bsb = $(`${prefix}-bsb`).value.trim();
    const description = $(`${prefix}-description`).value.trim();

    if (!recipient || !bank || !accountNumber || !bsb) {
      showMessage("local-transfer-message", "Please complete all required local bank details.", true);
      return;
    }

    details = [
      "LOCAL AUSTRALIAN BANK TRANSFER",
      `Recipient: ${recipient}`,
      `Bank: ${bank}`,
      `Account number: ${accountNumber}`,
      `BSB: ${bsb}`,
      `Description: ${description}`
    ].join(" | ");
  } else {
    const recipient = $("international-recipient-name").value.trim();
    const recipientCountry = $("international-recipient-country").value.trim();
    const bank = $("international-bank-name").value.trim();
    const bankCountry = $("international-bank-country").value.trim();
    const accountNumber = $("international-account-number").value.trim();
    const iban = $("international-iban").value.trim();
    const swift = $("international-swift").value.trim();
    const description = $("international-description").value.trim();

    if (
      !recipient ||
      !recipientCountry ||
      !bank ||
      !bankCountry ||
      !swift ||
      (!accountNumber && !iban)
    ) {
      showMessage(
        "international-transfer-message",
        "Complete the required details, including an account number or IBAN.",
        true
      );
      return;
    }

    details = [
      "INTERNATIONAL BANK TRANSFER",
      `Recipient: ${recipient}`,
      `Recipient country: ${recipientCountry}`,
      `Bank: ${bank}`,
      `Bank country: ${bankCountry}`,
      `Account number: ${accountNumber}`,
      `IBAN: ${iban}`,
      `SWIFT/BIC: ${swift}`,
      `Description: ${description}`
    ].join(" | ");
  }

  const button = event.submitter;
  if (button) button.disabled = true;

  try {
    const { error } = await db.from("transfer_requests").insert({
      sender_id: currentUser.id,
      recipient_reference: details,
      amount,
      currency,
      status: "Pending"
    });

    if (error) throw error;

    $(isLocal ? "local-transfer-form" : "international-transfer-form").reset();

    showMessage(
      `${prefix}-transfer-message`,
      "Your transfer request has been submitted and is Pending. This does not mean the money has been sent."
    );

    await loadRequests();
  } catch (error) {
    console.error(error);

    showMessage(
      `${prefix}-transfer-message`,
      error.message || "Could not submit your transfer request.",
      true
    );
  } finally {
    if (button) button.disabled = false;
  }
}

async function submitSupport(event) {
  event.preventDefault();

  const message = $("support-message").value.trim();

  if (!message) {
    showMessage("support-feedback", "Please enter a message.", true);
    return;
  }

  const button = event.submitter;
  if (button) button.disabled = true;

  try {
    const { error } = await db.from("support_messages").insert({
      user_id: currentUser.id,
      message,
      status: "Pending"
    });

    if (error) throw error;

    $("support-form").reset();
    showMessage("support-feedback", "Your message has been sent to support.");
  } catch (error) {
    console.error(error);
    showMessage("support-feedback", error.message || "Could not send your message.", true);
  } finally {
    if (button) button.disabled = false;
  }
}

async function startPortal(session) {
  currentUser = session.user;

  try {
    await loadProfile();
    showDashboard();
    navigateTo("home");
    await refreshDashboard();
  } catch (error) {
    console.error("Could not start customer portal:", error);
    showMessage("login-message", error.message || "Could not load your account.", true);
    showLogin();
  }
}

async function handleLogin(event) {
  event.preventDefault();

  const email = $("login-email").value.trim();
  const password = $("login-password").value;
  const button = event.submitter;

  if (button) {
    button.disabled = true;
    button.textContent = "Signing in...";
  }

  showMessage("login-message", "");

  try {
    const { data, error } = await db.auth.signInWithPassword({ email, password });

    if (error) throw error;

    await startPortal(data.session);
  } catch (error) {
    console.error(error);
    showMessage("login-message", error.message || "Login failed. Check your email and password.", true);
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = "Sign in";
    }
  }
}

async function logout() {
  const { error } = await db.auth.signOut();

  if (error) {
    alert(error.message);
    return;
  }

  currentUser = null;
  customerProfile = null;
  customerAccount = null;

  showLogin();
  $("login-form")?.reset();
  navigateTo("home");
}

function setupNavigation() {
  $("menu-toggle")?.addEventListener("click", () => {
    const panel = $("menu-panel");
    panel.classList.toggle("hidden");

    $("menu-toggle").setAttribute(
      "aria-expanded",
      String(!panel.classList.contains("hidden"))
    );
  });

  document.querySelectorAll("[data-section]").forEach((button) => {
    button.addEventListener("click", () => {
      navigateTo(button.dataset.section);
    });
  });

  document.querySelectorAll("[data-go]").forEach((button) => {
    button.addEventListener("click", () => {
      navigateTo(button.dataset.go);
    });
  });

  $("menu-logout")?.addEventListener("click", logout);

  $("back-button")?.addEventListener("click", () => {
    const visible = document.querySelector(".dashboard-section:not(.hidden)");

    if (visible && visible.id !== "home-section") {
      navigateTo("home");
    } else if (window.history.length > 1) {
      window.history.back();
    } else {
      navigateTo("home");
    }
  });

  document.addEventListener("click", (event) => {
    const panel = $("menu-panel");
    const toggle = $("menu-toggle");

    if (
      panel &&
      !panel.classList.contains("hidden") &&
      !panel.contains(event.target) &&
      !toggle.contains(event.target)
    ) {
      panel.classList.add("hidden");
      toggle.setAttribute("aria-expanded", "false");
    }
  });
}

function setupForms() {
  $("login-form")?.addEventListener("submit", handleLogin);
  $("deposit-form")?.addEventListener("submit", submitDeposit);
  $("withdrawal-form")?.addEventListener("submit", submitWithdrawal);

  $("local-transfer-form")?.addEventListener("submit", (event) =>
    submitTransfer(event, "local")
  );

  $("international-transfer-form")?.addEventListener("submit", (event) =>
    submitTransfer(event, "international")
  );

  $("support-form")?.addEventListener("submit", submitSupport);
  $("refresh-balance")?.addEventListener("click", refreshDashboard);
}

async function initializePortal() {
  setupNavigation();
  setupForms();
  updateDashboardClock();

  window.setInterval(updateDashboardClock, 1000);

  const { data, error } = await db.auth.getSession();

  if (error) {
    console.error("Session check failed:", error);
    showLogin();
    return;
  }

  if (data.session) {
    await startPortal(data.session);
  } else {
    showLogin();
  }

  db.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT") {
      currentUser = null;
      customerProfile = null;
      showLogin();
    } else if (event === "SIGNED_IN" && session && !currentUser) {
      startPortal(session);
    }
  });
}

document.addEventListener("DOMContentLoaded", initializePortal);
