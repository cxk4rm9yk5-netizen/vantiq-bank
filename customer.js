// VANTIQ BANK - CUSTOMER DASHBOARD

const SUPABASE_URL = "https://xxwwhzsrmzdtigzsdfma.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_zj-NseBYEWurmx-MEA4lzQ_GRyhDnF8";

const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  }
);

let currentUser = null;
let customerProfile = null;
let customerAccount = null;
let portalLoadPromise = null;
let activePortalUserId = null;
let authSubscription = null;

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

// APPROVAL CHECK

function isApprovedCustomer() {
  return String(customerProfile?.account_status || "")
    .trim()
    .toLowerCase() === "active";
}

// DEFAULT CURRENCY UPDATED TO USD

function accountCurrency() {
  return customerAccount?.currency || "USD";
}

function formatAmount(amount, currency = accountCurrency()) {
  return `${Number(amount || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 8
  })} ${currency}`;
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

function syncCurrencySelectors() {
  const currency = accountCurrency();

  [
    "deposit-currency",
    "withdrawal-currency",
    "local-currency",
    "international-currency"
  ].forEach((id) => {
    const element = $(id);
    if (!element) return;

    const optionExists = Array.from(element.options).some(
      option => option.value === currency
    );

    if (optionExists) element.value = currency;
  });
}

// CLEAR ACCOUNT INFORMATION

function showPendingAccount() {
  customerAccount = null;

  if ($("balance-amount")) {
    $("balance-amount").textContent = "Pending approval";
  }

  if ($("account-number")) {
    $("account-number").textContent = "Pending approval";
  }

  if ($("balance-updated")) {
    $("balance-updated").textContent =
      "Your account details will appear after approval.";
  }

  if ($("profile-currency")) {
    $("profile-currency").textContent = "Pending approval";
  }
}

// DASHBOARD CLOCK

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

// CUSTOMER PROFILE

async function loadProfile() {
  const { data, error } = await db
    .from("customer_profiles")
    .select("id, full_name, email, account_status")
    .eq("id", currentUser.id)
    .maybeSingle();

  if (error) throw error;

  customerProfile = data || {
    id: currentUser.id,
    full_name: currentUser.user_metadata?.full_name || "Customer",
    email: currentUser.email || "",
    account_status: "Pending approval"
  };

  const name = customerProfile.full_name || "Customer";
  const email = customerProfile.email || currentUser.email || "—";
  const status = customerProfile.account_status || "Pending approval";

  if ($("home-customer-name")) {
    $("home-customer-name").textContent = name;
  }

  if ($("home-account-status")) {
    $("home-account-status").textContent = status;
  }

  if ($("profile-name")) $("profile-name").textContent = name;
  if ($("profile-email")) $("profile-email").textContent = email;
  if ($("profile-status")) $("profile-status").textContent = status;

  if (!isApprovedCustomer()) {
    showPendingAccount();
  }

  updateDashboardClock();
}

// CUSTOMER ACCOUNT

async function loadAccount() {
  showPendingAccount();

  if (!isApprovedCustomer()) {
    return;
  }

  const { data, error } = await db
    .from("customer_accounts")
    .select("balance, currency, account_number, updated_at")
    .eq("user_id", currentUser.id)
    .maybeSingle();

  if (error) throw error;

  if (!isApprovedCustomer()) {
    showPendingAccount();
    return;
  }

  customerAccount = data;

  if (!data) {
    if ($("balance-amount")) $("balance-amount").textContent = "Account not set up";
    if ($("account-number")) $("account-number").textContent = "Not available";
    if ($("balance-updated")) {
      $("balance-updated").textContent = "Please contact customer support.";
    }
    if ($("profile-currency")) $("profile-currency").textContent = "—";
    return;
  }

  const currency = accountCurrency();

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

  if ($("account-number")) {
    $("account-number").textContent = data.account_number || "Not available";
  }

  syncCurrencySelectors();
}

// TRANSACTION HISTORY

async function loadTransactions() {
  const body = $("transaction-list");
  if (!body || !currentUser) return;

  if (!isApprovedCustomer()) {
    body.innerHTML =
      `<tr><td colspan="4">Transactions will be available after your account is approved.</td></tr>`;

    if ($("full-transaction-list")) {
      $("full-transaction-list").innerHTML =
        `<tr><td colspan="4">Transactions will be available after approval.</td></tr>`;
    }
    return;
  }

  try {
    const [transactionResult, transferResult] = await Promise.all([
      db.from("account_transactions")
        .select("transaction_type, amount, currency, description, reference, created_at")
        .eq("user_id", currentUser.id)
        .order("created_at", { ascending: false })
        .limit(50),

      db.from("transfer_requests")
        .select("id, amount, currency, status, created_at")
        .eq("sender_id", currentUser.id)
        .order("created_at", { ascending: false })
        .limit(50)
    ]);

    if (transactionResult.error) throw transactionResult.error;
    if (transferResult.error) throw transferResult.error;

    const transactionRows = (transactionResult.data || []).map((item) => {
      let description = item.description || item.reference || "Account transaction";
      if (description === "Withdrawal reserved") description = "Pending";

      return {
        date: item.created_at,
        type: item.transaction_type || "Transaction",
        description,
        amount: item.amount,
        currency: item.currency
      };
    });

    const transferRows = (transferResult.data || []).map((item) => {
      const status = String(item.status || "pending").toLowerCase();
      let displayStatus = status.charAt(0).toUpperCase() + status.slice(1);
      if (status === "approved") displayStatus = "Completed";

      return {
        date: item.created_at,
        type: "Bank transfer",
        description: displayStatus,
        amount: item.amount,
        currency: item.currency
      };
    });

    const allRows = [...transactionRows, ...transferRows]
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 50);

    const html = allRows.length
      ? allRows.map((item) => `
          <tr>
            <td>${escapeHtml(formatDate(item.date))}</td>
            <td>${escapeHtml(item.type)}</td>
            <td>${escapeHtml(item.description)}</td>
            <td>${escapeHtml(formatAmount(item.amount, item.currency))}</td>
          </tr>
        `).join("")
      : `<tr><td colspan="4">No transactions yet.</td></tr>`;

    body.innerHTML = html;

    if ($("full-transaction-list")) {
      $("full-transaction-list").innerHTML = html;
    }
  } catch (error) {
    console.error("Transaction history error:", error);
    body.innerHTML =
      `<tr><td colspan="4">Could not load transaction history.</td></tr>`;
  }
}

// CUSTOMER REQUESTS

async function loadRequests() {
  const body = $("request-list");
  if (!body || !currentUser) return;

  if (!isApprovedCustomer()) {
    body.innerHTML =
      `<tr><td colspan="4">Requests will be available after your account is approved.</td></tr>`;
    return;
  }

  const tables = [
    { table: "deposit_requests", label: "Deposit" },
    { table: "withdrawal_requests", label: "Withdrawal" },
    { table: "transfer_requests", label: "Bank transfer", userColumn: "sender_id" }
  ];

  const results = await Promise.all(
    tables.map(async (item) => {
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
    })
  );

  const allRequests = results.flat().sort((a, b) =>
    new Date(b.created_at) - new Date(a.created_at)
  );

  if (!allRequests.length) {
    body.innerHTML =
      `<tr><td colspan="4">You have not submitted any requests yet.</td></tr>`;
    return;
  }

  body.innerHTML = allRequests.map((request) => {
    let status = String(request.status || "Pending").toLowerCase();
    if (status === "approved") status = "completed";

    const statusClass =
      ["completed", "rejected"].includes(status) ? status : "";

    const displayStatus =
      status.charAt(0).toUpperCase() + status.slice(1);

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

// REFRESH DASHBOARD

async function refreshDashboard() {
  if (!currentUser) return;

  const button = $("refresh-balance");
  if (button) {
    button.disabled = true;
    button.textContent = "Refreshing...";
  }

  try {
    await loadProfile();
    await loadAccount();

    await Promise.all([
      loadTransactions(),
      loadRequests()
    ]);
  } catch (error) {
    console.error(error);

    showPendingAccount();

    if ($("balance-updated")) {
      $("balance-updated").textContent =
        "Could not refresh account details. Please try again.";
    }
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = "↻ Refresh";
    }
  }
}

function requireApproval(messageId) {
  if (isApprovedCustomer()) return true;

  showMessage(
    messageId,
    "Your application is awaiting approval. These services will become available after approval.",
    true
  );

  return false;
}

// DEPOSIT REQUEST

async function submitDeposit(event) {
  event.preventDefault();

  if (!requireApproval("deposit-message")) return;

  const amount = Number($("deposit-amount").value);
  const currency = accountCurrency();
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
    syncCurrencySelectors();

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

// WITHDRAWAL TYPE SELECTOR

function setupWithdrawalType() {
  const typeSelect = $("withdrawal-type");
  const localFields = $("withdrawal-local-fields");
  const internationalFields = $("withdrawal-international-fields");

  if (!typeSelect || !localFields || !internationalFields) return;

  const localInputs = localFields.querySelectorAll("input");
  const internationalInputs = internationalFields.querySelectorAll("input");

  function updateWithdrawalFields() {
    const type = typeSelect.value;
    const isLocal = type === "local";
    const isInternational = type === "international";

    localFields.classList.toggle("hidden", !isLocal);
    internationalFields.classList.toggle("hidden", !isInternational);

    localInputs.forEach((input) => {
      input.required = isLocal && input.id !== "withdrawal-local-code";
    });

    internationalInputs.forEach((input) => {
      input.required = isInternational && [
        "withdrawal-int-country",
        "withdrawal-int-bank",
        "withdrawal-int-holder",
        "withdrawal-int-swift"
      ].includes(input.id);
    });

    if ($("withdrawal-int-account")) $("withdrawal-int-account").required = false;
    if ($("withdrawal-int-iban")) $("withdrawal-int-iban").required = false;
  }

  typeSelect.addEventListener("change", updateWithdrawalFields);
  updateWithdrawalFields();
}

// WITHDRAWAL SUBMISSION

async function submitWithdrawal(event) {
  event.preventDefault();

  if (!requireApproval("withdrawal-message")) return;

  const amount = Number($("withdrawal-amount").value);
  const currency = accountCurrency();
  const withdrawalType = $("withdrawal-type").value;

  if (!Number.isFinite(amount) || amount <= 0) {
    showMessage("withdrawal-message", "Enter a valid withdrawal amount.", true);
    return;
  }

  if (!["local", "international"].includes(withdrawalType)) {
    showMessage("withdrawal-message", "Please choose Local Bank or International Bank.", true);
    return;
  }

  let bankDetails = [];

  if (withdrawalType === "local") {
    const country = $("withdrawal-local-country").value.trim();
    const bank = $("withdrawal-local-bank").value.trim();
    const holder = $("withdrawal-local-holder").value.trim();
    const account = $("withdrawal-local-account").value.trim();
    const localCode = $("withdrawal-local-code").value.trim();

    if (!country || !bank || !holder || !account) {
      showMessage("withdrawal-message", "Please complete the required local bank details.", true);
      return;
    }

    bankDetails = [
      "WITHDRAWAL TYPE: LOCAL BANK",
      `Country: ${country}`,
      `Bank name: ${bank}`,
      `Account holder: ${holder}`,
      `Account number: ${account}`,
      `Local bank code: ${localCode || "Not provided"}`
    ];
  }

  if (withdrawalType === "international") {
    const country = $("withdrawal-int-country").value.trim();
    const bank = $("withdrawal-int-bank").value.trim();
    const holder = $("withdrawal-int-holder").value.trim();
    const account = $("withdrawal-int-account").value.trim();
    const iban = $("withdrawal-int-iban").value.trim();
    const swift = $("withdrawal-int-swift").value.trim();
    const address = $("withdrawal-int-address").value.trim();

    if (!country || !bank || !holder || !swift) {
      showMessage("withdrawal-message", "Please complete the required international bank details.", true);
      return;
    }

    if (!account && !iban) {
      showMessage("withdrawal-message", "Enter an account number or IBAN.", true);
      return;
    }

    bankDetails = [
      "WITHDRAWAL TYPE: INTERNATIONAL BANK",
      `Destination country: ${country}`,
      `Bank name: ${bank}`,
      `Account holder: ${holder}`,
      `Account number: ${account || "Not provided"}`,
      `IBAN: ${iban || "Not provided"}`,
      `SWIFT/BIC: ${swift}`,
      `Bank address: ${address || "Not provided"}`
    ];
  }

  const details = bankDetails.join(" | ");
  const button = event.submitter;

  if (button) {
    button.disabled = true;
    button.textContent = "Submitting...";
  }

  try {
    const { data, error } = await db.rpc("customer_submit_withdrawal", {
      p_amount: amount,
      p_currency: currency,
      p_reference: details
    });

    if (error) throw error;
    if (!data) throw new Error("The withdrawal request was not confirmed. Please refresh and try again.");

    $("withdrawal-form").reset();
    $("withdrawal-type").dispatchEvent(new Event("change"));
    syncCurrencySelectors();

    showMessage("withdrawal-message", "Your withdrawal request has been submitted");
    await refreshDashboard();
  } catch (error) {
    console.error("Withdrawal submission:", error);
    showMessage("withdrawal-message", error.message || "Could not submit your withdrawal request.", true);
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = "Submit Withdrawal Request";
    }
  }
}

// LOCAL AND INTERNATIONAL TRANSFERS

async function submitTransfer(event, transferType) {
  event.preventDefault();

  const prefix = transferType === "local" ? "local" : "international";

  if (!requireApproval(`${prefix}-transfer-message`)) return;

  const isLocal = transferType === "local";
  const amount = Number($(`${prefix}-amount`).value);
  const currency = accountCurrency();

  if (!Number.isFinite(amount) || amount <= 0) {
    showMessage(`${prefix}-transfer-message`, "Enter a valid transfer amount.", true);
    return;
  }

  let recipientName = "";
  let recipientCountry = "";
  let bankName = "";
  let bankCountry = "";
  let accountNumber = "";
  let iban = "";
  let swiftBic = "";
  let paymentDescription = "";
  let recipientReference = "";

  if (isLocal) {
    recipientName = $("local-recipient-name").value.trim();
    bankName = $("local-bank-name").value.trim();
    accountNumber = $("local-account-number").value.trim();
    const bsb = $("local-bsb").value.trim();
    paymentDescription = $("local-description").value.trim();

    if (!recipientName || !bankName || !accountNumber || !bsb) {
      showMessage("local-transfer-message", "Please complete all required local bank details.", true);
      return;
    }

    recipientCountry = "Australia";
    bankCountry = "Australia";
    recipientReference = `BSB: ${bsb}`;
  } else {
    recipientName = $("international-recipient-name").value.trim();
    recipientCountry = $("international-recipient-country").value.trim();
    bankName = $("international-bank-name").value.trim();
    bankCountry = $("international-bank-country").value.trim();
    accountNumber = $("international-account-number").value.trim();
    iban = $("international-iban").value.trim();
    swiftBic = $("international-swift").value.trim();
    paymentDescription = $("international-description").value.trim();

    if (!recipientName || !recipientCountry || !bankName || !bankCountry ||
        !swiftBic || (!accountNumber && !iban)) {
      showMessage("international-transfer-message", "Complete the required details, including an account number or IBAN.", true);
      return;
    }
  }

  const button = event.submitter;
  if (button) {
    button.disabled = true;
    button.textContent = "Submitting...";
  }

  try {
    const { data: authData, error: authError } = await db.auth.getUser();
    if (authError) throw authError;

    if (!authData?.user || authData.user.id !== currentUser?.id) {
      throw new Error("Your session has changed. Please sign in again.");
    }

    const { data: transferId, error } = await db.rpc("customer_submit_transfer", {
      p_recipient_reference: recipientReference,
      p_amount: amount,
      p_currency: currency,
      p_recipient_name: recipientName,
      p_recipient_country: recipientCountry,
      p_bank_name: bankName,
      p_bank_country: bankCountry,
      p_account_number: accountNumber,
      p_iban: iban,
      p_swift_bic: swiftBic,
      p_payment_description: paymentDescription
    });

    if (error) throw error;
    if (!transferId) throw new Error("The transfer was not confirmed. Please refresh and check your account.");

    $(isLocal ? "local-transfer-form" : "international-transfer-form").reset();
    syncCurrencySelectors();

    showMessage(`${prefix}-transfer-message`, "Your transfer request has been submitted.");

    await Promise.all([
      loadAccount(),
      loadRequests(),
      loadTransactions()
    ]);
  } catch (error) {
    console.error("TRANSFER SUBMISSION FAILED:", error);
    showMessage(`${prefix}-transfer-message`, error.message || "Could not submit your transfer request.", true);
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = "Submit Transfer Request";
    }
  }
}

// CUSTOMER SUPPORT WITH EMAIL NOTIFICATION

async function submitSupport(event) {
  event.preventDefault();

  const messageElement = $("support-message");
  const message = messageElement?.value.trim();

  if (!message) {
    showMessage("support-feedback", "Please enter a message.", true);
    return;
  }

  const button = event.submitter;

  if (button) {
    button.disabled = true;
    button.textContent = "Sending...";
  }

  try {
    // Confirm that the customer is still signed in.
    const { data: authData, error: authError } = await db.auth.getUser();

    if (authError) throw authError;

    if (!authData?.user || authData.user.id !== currentUser?.id) {
      throw new Error("Please sign in again before sending your message.");
    }

    // Save the support message in Supabase.
    const { data: savedMessage, error: insertError } = await db
      .from("support_messages")
      .insert({
        user_id: currentUser.id,
        message,
        status: "Pending"
      })
      .select("id")
      .single();

    if (insertError) throw insertError;

    if (!savedMessage?.id) {
      throw new Error("Your message could not be confirmed as saved.");
    }

    // Send the saved message ID to the Supabase Edge Function.
    const { error: emailError } = await db.functions.invoke("notify-support", {
      body: {
        messageId: savedMessage.id
      }
    });

    // Clear the form because the message has already been saved.
    $("support-form").reset();

    if (emailError) {
      console.error("Support email notification failed:", emailError);

      showMessage(
        "support-feedback",
        "Your message was saved, but the email notification could not be sent. Please try again later.",
        true
      );
    } else {
      showMessage(
        "support-feedback",
        "Your message has been sent successfully. Our support team has been notified."
      );
    }

  } catch (error) {
    console.error("Support submission error:", error);

    showMessage(
      "support-feedback",
      error.message || "Could not send your message.",
      true
    );

  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = "Send Message";
    }
  }
}

// CUSTOMER PORTAL

async function startPortal(session) {
  if (!session?.user) {
    showLogin();
    return;
  }

  const user = session.user;

  if (activePortalUserId === user.id && portalLoadPromise) {
    return portalLoadPromise;
  }

  if (activePortalUserId === user.id && currentUser?.id === user.id) {
    showDashboard();
    return;
  }

  currentUser = user;
  activePortalUserId = user.id;

  customerProfile = null;
  showPendingAccount();

  portalLoadPromise = (async () => {
    try {
      await loadProfile();
      await loadAccount();

      showDashboard();
      navigateTo("home");

      await Promise.all([
        loadTransactions(),
        loadRequests()
      ]);
    } catch (error) {
      console.error("Could not start customer portal:", error);

      showPendingAccount();
      activePortalUserId = null;
      currentUser = null;
      customerProfile = null;

      showMessage("login-message", error.message || "Could not load your account.", true);
      showLogin();
      throw error;
    } finally {
      portalLoadPromise = null;
    }
  })();

  return portalLoadPromise;
}

// LOGIN

async function handleLogin(event) {
  event.preventDefault();

  const email = $("login-email").value.trim();
  const password = $("login-password").value;
  const button = event.submitter;

  if (!email || !password) {
    showMessage("login-message", "Enter your email address and password.", true);
    return;
  }

  if (button) {
    button.disabled = true;
    button.textContent = "Signing in...";
  }

  showMessage("login-message", "");

  try {
    const { data, error } = await db.auth.signInWithPassword({ email, password });
    if (error) throw error;

    if (!data?.session || !data?.user) {
      throw new Error("Sign-in did not return a session. Please try again.");
    }

    await startPortal(data.session);
  } catch (error) {
    console.error("LOGIN ERROR:", error);
    showMessage("login-message", error.message || "Login failed. Check your email and password.", true);
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = "Sign in";
    }
  }
}

// LOGOUT

async function logout() {
  const { error } = await db.auth.signOut();

  if (error) {
    alert(error.message);
    return;
  }

  currentUser = null;
  customerProfile = null;
  customerAccount = null;
  activePortalUserId = null;
  portalLoadPromise = null;

  showPendingAccount();
  showLogin();
  $("login-form")?.reset();
}

// NAVIGATION

function setupNavigation() {
  $("menu-toggle")?.addEventListener("click", () => {
    const panel = $("menu-panel");
    if (!panel) return;

    panel.classList.toggle("hidden");

    $("menu-toggle").setAttribute(
      "aria-expanded",
      String(!panel.classList.contains("hidden"))
    );
  });

  document.querySelectorAll("[data-section]").forEach((button) => {
    button.addEventListener("click", () => navigateTo(button.dataset.section));
  });

  document.querySelectorAll("[data-go]").forEach((button) => {
    button.addEventListener("click", () => navigateTo(button.dataset.go));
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

    if (panel && toggle && !panel.classList.contains("hidden") &&
        !panel.contains(event.target) && !toggle.contains(event.target)) {
      panel.classList.add("hidden");
      toggle.setAttribute("aria-expanded", "false");
    }
  });
}

// FORM EVENT LISTENERS

function setupForms() {
  $("login-form")?.addEventListener("submit", handleLogin);
  $("deposit-form")?.addEventListener("submit", submitDeposit);
  $("withdrawal-form")?.addEventListener("submit", submitWithdrawal);

  $("local-transfer-form")?.addEventListener(
    "submit",
    (event) => submitTransfer(event, "local")
  );

  $("international-transfer-form")?.addEventListener(
    "submit",
    (event) => submitTransfer(event, "international")
  );

  $("support-form")?.addEventListener("submit", submitSupport);
  $("refresh-balance")?.addEventListener("click", refreshDashboard);

  setupWithdrawalType();
}

// AUTHENTICATION STATE

function setupAuthListener() {
  if (authSubscription) return;

  const { data } = db.auth.onAuthStateChange((event, session) => {
    window.setTimeout(() => {
      if (event === "SIGNED_OUT") {
        currentUser = null;
        customerProfile = null;
        customerAccount = null;
        activePortalUserId = null;
        portalLoadPromise = null;
        showPendingAccount();
        showLogin();
        return;
      }

      if (
        (event === "SIGNED_IN" || event === "TOKEN_REFRESHED" ||
          event === "INITIAL_SESSION") &&
        session?.user
      ) {
        if (activePortalUserId !== session.user.id || !currentUser) {
          startPortal(session).catch((error) => {
            console.error("Authentication session error:", error);
          });
        }
      }
    }, 0);
  });

  authSubscription = data.subscription;
}

// INITIALIZE PORTAL

async function initializePortal() {
  setupNavigation();
  setupForms();

  updateDashboardClock();
  window.setInterval(updateDashboardClock, 1000);

  showPendingAccount();
  showLogin();
  setupAuthListener();

  try {
    const { data, error } = await db.auth.getSession();
    if (error) throw error;

    if (data?.session?.user) {
      await startPortal(data.session);
    } else {
      showLogin();
    }
  } catch (error) {
    console.error("Session check failed:", error);
    showMessage("login-message", "Could not check your login session. Please try signing in.", true);
    showLogin();
  }
}

document.addEventListener("DOMContentLoaded", initializePortal);// VANTIQ BANK - CUSTOMER DASHBOARD

const SUPABASE_URL = "https://xxwwhzsrmzdtigzsdfma.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_zj-NseBYEWurmx-MEA4lzQ_GRyhDnF8";

const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  }
);

let currentUser = null;
let customerProfile = null;
let customerAccount = null;
let portalLoadPromise = null;
let activePortalUserId = null;
let authSubscription = null;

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

// APPROVAL CHECK

function isApprovedCustomer() {
  return String(customerProfile?.account_status || "")
    .trim()
    .toLowerCase() === "active";
}

// DEFAULT CURRENCY UPDATED TO USD

function accountCurrency() {
  return customerAccount?.currency || "USD";
}

function formatAmount(amount, currency = accountCurrency()) {
  return `${Number(amount || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 8
  })} ${currency}`;
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

function syncCurrencySelectors() {
  const currency = accountCurrency();

  [
    "deposit-currency",
    "withdrawal-currency",
    "local-currency",
    "international-currency"
  ].forEach((id) => {
    const element = $(id);
    if (!element) return;

    const optionExists = Array.from(element.options).some(
      option => option.value === currency
    );

    if (optionExists) element.value = currency;
  });
}

// CLEAR ACCOUNT INFORMATION

function showPendingAccount() {
  customerAccount = null;

  if ($("balance-amount")) {
    $("balance-amount").textContent = "Pending approval";
  }

  if ($("account-number")) {
    $("account-number").textContent = "Pending approval";
  }

  if ($("balance-updated")) {
    $("balance-updated").textContent =
      "Your account details will appear after approval.";
  }

  if ($("profile-currency")) {
    $("profile-currency").textContent = "Pending approval";
  }
}

// DASHBOARD CLOCK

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

// CUSTOMER PROFILE

async function loadProfile() {
  const { data, error } = await db
    .from("customer_profiles")
    .select("id, full_name, email, account_status")
    .eq("id", currentUser.id)
    .maybeSingle();

  if (error) throw error;

  customerProfile = data || {
    id: currentUser.id,
    full_name: currentUser.user_metadata?.full_name || "Customer",
    email: currentUser.email || "",
    account_status: "Pending approval"
  };

  const name = customerProfile.full_name || "Customer";
  const email = customerProfile.email || currentUser.email || "—";
  const status = customerProfile.account_status || "Pending approval";

  if ($("home-customer-name")) {
    $("home-customer-name").textContent = name;
  }

  if ($("home-account-status")) {
    $("home-account-status").textContent = status;
  }

  if ($("profile-name")) $("profile-name").textContent = name;
  if ($("profile-email")) $("profile-email").textContent = email;
  if ($("profile-status")) $("profile-status").textContent = status;

  if (!isApprovedCustomer()) {
    showPendingAccount();
  }

  updateDashboardClock();
}

// CUSTOMER ACCOUNT

async function loadAccount() {
  showPendingAccount();

  if (!isApprovedCustomer()) {
    return;
  }

  const { data, error } = await db
    .from("customer_accounts")
    .select("balance, currency, account_number, updated_at")
    .eq("user_id", currentUser.id)
    .maybeSingle();

  if (error) throw error;

  if (!isApprovedCustomer()) {
    showPendingAccount();
    return;
  }

  customerAccount = data;

  if (!data) {
    if ($("balance-amount")) $("balance-amount").textContent = "Account not set up";
    if ($("account-number")) $("account-number").textContent = "Not available";
    if ($("balance-updated")) {
      $("balance-updated").textContent = "Please contact customer support.";
    }
    if ($("profile-currency")) $("profile-currency").textContent = "—";
    return;
  }

  const currency = accountCurrency();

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

  if ($("account-number")) {
    $("account-number").textContent = data.account_number || "Not available";
  }

  syncCurrencySelectors();
}

// TRANSACTION HISTORY

async function loadTransactions() {
  const body = $("transaction-list");
  if (!body || !currentUser) return;

  if (!isApprovedCustomer()) {
    body.innerHTML =
      `<tr><td colspan="4">Transactions will be available after your account is approved.</td></tr>`;

    if ($("full-transaction-list")) {
      $("full-transaction-list").innerHTML =
        `<tr><td colspan="4">Transactions will be available after approval.</td></tr>`;
    }
    return;
  }

  try {
    const [transactionResult, transferResult] = await Promise.all([
      db.from("account_transactions")
        .select("transaction_type, amount, currency, description, reference, created_at")
        .eq("user_id", currentUser.id)
        .order("created_at", { ascending: false })
        .limit(50),

      db.from("transfer_requests")
        .select("id, amount, currency, status, created_at")
        .eq("sender_id", currentUser.id)
        .order("created_at", { ascending: false })
        .limit(50)
    ]);

    if (transactionResult.error) throw transactionResult.error;
    if (transferResult.error) throw transferResult.error;

    const transactionRows = (transactionResult.data || []).map((item) => {
      let description = item.description || item.reference || "Account transaction";
      if (description === "Withdrawal reserved") description = "Pending";

      return {
        date: item.created_at,
        type: item.transaction_type || "Transaction",
        description,
        amount: item.amount,
        currency: item.currency
      };
    });

    const transferRows = (transferResult.data || []).map((item) => {
      const status = String(item.status || "pending").toLowerCase();
      let displayStatus = status.charAt(0).toUpperCase() + status.slice(1);
      if (status === "approved") displayStatus = "Completed";

      return {
        date: item.created_at,
        type: "Bank transfer",
        description: displayStatus,
        amount: item.amount,
        currency: item.currency
      };
    });

    const allRows = [...transactionRows, ...transferRows]
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 50);

    const html = allRows.length
      ? allRows.map((item) => `
          <tr>
            <td>${escapeHtml(formatDate(item.date))}</td>
            <td>${escapeHtml(item.type)}</td>
            <td>${escapeHtml(item.description)}</td>
            <td>${escapeHtml(formatAmount(item.amount, item.currency))}</td>
          </tr>
        `).join("")
      : `<tr><td colspan="4">No transactions yet.</td></tr>`;

    body.innerHTML = html;

    if ($("full-transaction-list")) {
      $("full-transaction-list").innerHTML = html;
    }
  } catch (error) {
    console.error("Transaction history error:", error);
    body.innerHTML =
      `<tr><td colspan="4">Could not load transaction history.</td></tr>`;
  }
}

// CUSTOMER REQUESTS

async function loadRequests() {
  const body = $("request-list");
  if (!body || !currentUser) return;

  if (!isApprovedCustomer()) {
    body.innerHTML =
      `<tr><td colspan="4">Requests will be available after your account is approved.</td></tr>`;
    return;
  }

  const tables = [
    { table: "deposit_requests", label: "Deposit" },
    { table: "withdrawal_requests", label: "Withdrawal" },
    { table: "transfer_requests", label: "Bank transfer", userColumn: "sender_id" }
  ];

  const results = await Promise.all(
    tables.map(async (item) => {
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
    })
  );

  const allRequests = results.flat().sort((a, b) =>
    new Date(b.created_at) - new Date(a.created_at)
  );

  if (!allRequests.length) {
    body.innerHTML =
      `<tr><td colspan="4">You have not submitted any requests yet.</td></tr>`;
    return;
  }

  body.innerHTML = allRequests.map((request) => {
    let status = String(request.status || "Pending").toLowerCase();
    if (status === "approved") status = "completed";

    const statusClass =
      ["completed", "rejected"].includes(status) ? status : "";

    const displayStatus =
      status.charAt(0).toUpperCase() + status.slice(1);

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

// REFRESH DASHBOARD

async function refreshDashboard() {
  if (!currentUser) return;

  const button = $("refresh-balance");
  if (button) {
    button.disabled = true;
    button.textContent = "Refreshing...";
  }

  try {
    await loadProfile();
    await loadAccount();

    await Promise.all([
      loadTransactions(),
      loadRequests()
    ]);
  } catch (error) {
    console.error(error);

    showPendingAccount();

    if ($("balance-updated")) {
      $("balance-updated").textContent =
        "Could not refresh account details. Please try again.";
    }
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = "↻ Refresh";
    }
  }
}

function requireApproval(messageId) {
  if (isApprovedCustomer()) return true;

  showMessage(
    messageId,
    "Your application is awaiting approval. These services will become available after approval.",
    true
  );

  return false;
}

// DEPOSIT REQUEST

async function submitDeposit(event) {
  event.preventDefault();

  if (!requireApproval("deposit-message")) return;

  const amount = Number($("deposit-amount").value);
  const currency = accountCurrency();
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
    syncCurrencySelectors();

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

// WITHDRAWAL TYPE SELECTOR

function setupWithdrawalType() {
  const typeSelect = $("withdrawal-type");
  const localFields = $("withdrawal-local-fields");
  const internationalFields = $("withdrawal-international-fields");

  if (!typeSelect || !localFields || !internationalFields) return;

  const localInputs = localFields.querySelectorAll("input");
  const internationalInputs = internationalFields.querySelectorAll("input");

  function updateWithdrawalFields() {
    const type = typeSelect.value;
    const isLocal = type === "local";
    const isInternational = type === "international";

    localFields.classList.toggle("hidden", !isLocal);
    internationalFields.classList.toggle("hidden", !isInternational);

    localInputs.forEach((input) => {
      input.required = isLocal && input.id !== "withdrawal-local-code";
    });

    internationalInputs.forEach((input) => {
      input.required = isInternational && [
        "withdrawal-int-country",
        "withdrawal-int-bank",
        "withdrawal-int-holder",
        "withdrawal-int-swift"
      ].includes(input.id);
    });

    if ($("withdrawal-int-account")) $("withdrawal-int-account").required = false;
    if ($("withdrawal-int-iban")) $("withdrawal-int-iban").required = false;
  }

  typeSelect.addEventListener("change", updateWithdrawalFields);
  updateWithdrawalFields();
}

// WITHDRAWAL SUBMISSION

async function submitWithdrawal(event) {
  event.preventDefault();

  if (!requireApproval("withdrawal-message")) return;

  const amount = Number($("withdrawal-amount").value);
  const currency = accountCurrency();
  const withdrawalType = $("withdrawal-type").value;

  if (!Number.isFinite(amount) || amount <= 0) {
    showMessage("withdrawal-message", "Enter a valid withdrawal amount.", true);
    return;
  }

  if (!["local", "international"].includes(withdrawalType)) {
    showMessage("withdrawal-message", "Please choose Local Bank or International Bank.", true);
    return;
  }

  let bankDetails = [];

  if (withdrawalType === "local") {
    const country = $("withdrawal-local-country").value.trim();
    const bank = $("withdrawal-local-bank").value.trim();
    const holder = $("withdrawal-local-holder").value.trim();
    const account = $("withdrawal-local-account").value.trim();
    const localCode = $("withdrawal-local-code").value.trim();

    if (!country || !bank || !holder || !account) {
      showMessage("withdrawal-message", "Please complete the required local bank details.", true);
      return;
    }

    bankDetails = [
      "WITHDRAWAL TYPE: LOCAL BANK",
      `Country: ${country}`,
      `Bank name: ${bank}`,
      `Account holder: ${holder}`,
      `Account number: ${account}`,
      `Local bank code: ${localCode || "Not provided"}`
    ];
  }

  if (withdrawalType === "international") {
    const country = $("withdrawal-int-country").value.trim();
    const bank = $("withdrawal-int-bank").value.trim();
    const holder = $("withdrawal-int-holder").value.trim();
    const account = $("withdrawal-int-account").value.trim();
    const iban = $("withdrawal-int-iban").value.trim();
    const swift = $("withdrawal-int-swift").value.trim();
    const address = $("withdrawal-int-address").value.trim();

    if (!country || !bank || !holder || !swift) {
      showMessage("withdrawal-message", "Please complete the required international bank details.", true);
      return;
    }

    if (!account && !iban) {
      showMessage("withdrawal-message", "Enter an account number or IBAN.", true);
      return;
    }

    bankDetails = [
      "WITHDRAWAL TYPE: INTERNATIONAL BANK",
      `Destination country: ${country}`,
      `Bank name: ${bank}`,
      `Account holder: ${holder}`,
      `Account number: ${account || "Not provided"}`,
      `IBAN: ${iban || "Not provided"}`,
      `SWIFT/BIC: ${swift}`,
      `Bank address: ${address || "Not provided"}`
    ];
  }

  const details = bankDetails.join(" | ");
  const button = event.submitter;

  if (button) {
    button.disabled = true;
    button.textContent = "Submitting...";
  }

  try {
    const { data, error } = await db.rpc("customer_submit_withdrawal", {
      p_amount: amount,
      p_currency: currency,
      p_reference: details
    });

    if (error) throw error;
    if (!data) throw new Error("The withdrawal request was not confirmed. Please refresh and try again.");

    $("withdrawal-form").reset();
    $("withdrawal-type").dispatchEvent(new Event("change"));
    syncCurrencySelectors();

    showMessage("withdrawal-message", "Your withdrawal request has been submitted");
    await refreshDashboard();
  } catch (error) {
    console.error("Withdrawal submission:", error);
    showMessage("withdrawal-message", error.message || "Could not submit your withdrawal request.", true);
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = "Submit Withdrawal Request";
    }
  }
}

// LOCAL AND INTERNATIONAL TRANSFERS

async function submitTransfer(event, transferType) {
  event.preventDefault();

  const prefix = transferType === "local" ? "local" : "international";

  if (!requireApproval(`${prefix}-transfer-message`)) return;

  const isLocal = transferType === "local";
  const amount = Number($(`${prefix}-amount`).value);
  const currency = accountCurrency();

  if (!Number.isFinite(amount) || amount <= 0) {
    showMessage(`${prefix}-transfer-message`, "Enter a valid transfer amount.", true);
    return;
  }

  let recipientName = "";
  let recipientCountry = "";
  let bankName = "";
  let bankCountry = "";
  let accountNumber = "";
  let iban = "";
  let swiftBic = "";
  let paymentDescription = "";
  let recipientReference = "";

  if (isLocal) {
    recipientName = $("local-recipient-name").value.trim();
    bankName = $("local-bank-name").value.trim();
    accountNumber = $("local-account-number").value.trim();
    const bsb = $("local-bsb").value.trim();
    paymentDescription = $("local-description").value.trim();

    if (!recipientName || !bankName || !accountNumber || !bsb) {
      showMessage("local-transfer-message", "Please complete all required local bank details.", true);
      return;
    }

    recipientCountry = "Australia";
    bankCountry = "Australia";
    recipientReference = `BSB: ${bsb}`;
  } else {
    recipientName = $("international-recipient-name").value.trim();
    recipientCountry = $("international-recipient-country").value.trim();
    bankName = $("international-bank-name").value.trim();
    bankCountry = $("international-bank-country").value.trim();
    accountNumber = $("international-account-number").value.trim();
    iban = $("international-iban").value.trim();
    swiftBic = $("international-swift").value.trim();
    paymentDescription = $("international-description").value.trim();

    if (!recipientName || !recipientCountry || !bankName || !bankCountry ||
        !swiftBic || (!accountNumber && !iban)) {
      showMessage("international-transfer-message", "Complete the required details, including an account number or IBAN.", true);
      return;
    }
  }

  const button = event.submitter;
  if (button) {
    button.disabled = true;
    button.textContent = "Submitting...";
  }

  try {
    const { data: authData, error: authError } = await db.auth.getUser();
    if (authError) throw authError;

    if (!authData?.user || authData.user.id !== currentUser?.id) {
      throw new Error("Your session has changed. Please sign in again.");
    }

    const { data: transferId, error } = await db.rpc("customer_submit_transfer", {
      p_recipient_reference: recipientReference,
      p_amount: amount,
      p_currency: currency,
      p_recipient_name: recipientName,
      p_recipient_country: recipientCountry,
      p_bank_name: bankName,
      p_bank_country: bankCountry,
      p_account_number: accountNumber,
      p_iban: iban,
      p_swift_bic: swiftBic,
      p_payment_description: paymentDescription
    });

    if (error) throw error;
    if (!transferId) throw new Error("The transfer was not confirmed. Please refresh and check your account.");

    $(isLocal ? "local-transfer-form" : "international-transfer-form").reset();
    syncCurrencySelectors();

    showMessage(`${prefix}-transfer-message`, "Your transfer request has been submitted.");

    await Promise.all([
      loadAccount(),
      loadRequests(),
      loadTransactions()
    ]);
  } catch (error) {
    console.error("TRANSFER SUBMISSION FAILED:", error);
    showMessage(`${prefix}-transfer-message`, error.message || "Could not submit your transfer request.", true);
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = "Submit Transfer Request";
    }
  }
}

// CUSTOMER SUPPORT WITH EMAIL NOTIFICATION

async function submitSupport(event) {
  event.preventDefault();

  const messageElement = $("support-message");
  const message = messageElement?.value.trim();

  if (!message) {
    showMessage("support-feedback", "Please enter a message.", true);
    return;
  }

  const button = event.submitter;

  if (button) {
    button.disabled = true;
    button.textContent = "Sending...";
  }

  try {
    // Confirm that the customer is still signed in.
    const { data: authData, error: authError } = await db.auth.getUser();

    if (authError) throw authError;

    if (!authData?.user || authData.user.id !== currentUser?.id) {
      throw new Error("Please sign in again before sending your message.");
    }

    // Save the support message in Supabase.
    const { data: savedMessage, error: insertError } = await db
      .from("support_messages")
      .insert({
        user_id: currentUser.id,
        message,
        status: "Pending"
      })
      .select("id")
      .single();

    if (insertError) throw insertError;

    if (!savedMessage?.id) {
      throw new Error("Your message could not be confirmed as saved.");
    }

    // Send the saved message ID to the Supabase Edge Function.
    const { error: emailError } = await db.functions.invoke("notify-support", {
      body: {
        messageId: savedMessage.id
      }
    });

    // Clear the form because the message has already been saved.
    $("support-form").reset();

    if (emailError) {
      console.error("Support email notification failed:", emailError);

      showMessage(
        "support-feedback",
        "Your message was saved, but the email notification could not be sent. Please try again later.",
        true
      );
    } else {
      showMessage(
        "support-feedback",
        "Your message has been sent successfully. Our support team has been notified."
      );
    }

  } catch (error) {
    console.error("Support submission error:", error);

    showMessage(
      "support-feedback",
      error.message || "Could not send your message.",
      true
    );

  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = "Send Message";
    }
  }
}

// CUSTOMER PORTAL

async function startPortal(session) {
  if (!session?.user) {
    showLogin();
    return;
  }

  const user = session.user;

  if (activePortalUserId === user.id && portalLoadPromise) {
    return portalLoadPromise;
  }

  if (activePortalUserId === user.id && currentUser?.id === user.id) {
    showDashboard();
    return;
  }

  currentUser = user;
  activePortalUserId = user.id;

  customerProfile = null;
  showPendingAccount();

  portalLoadPromise = (async () => {
    try {
      await loadProfile();
      await loadAccount();

      showDashboard();
      navigateTo("home");

      await Promise.all([
        loadTransactions(),
        loadRequests()
      ]);
    } catch (error) {
      console.error("Could not start customer portal:", error);

      showPendingAccount();
      activePortalUserId = null;
      currentUser = null;
      customerProfile = null;

      showMessage("login-message", error.message || "Could not load your account.", true);
      showLogin();
      throw error;
    } finally {
      portalLoadPromise = null;
    }
  })();

  return portalLoadPromise;
}

// LOGIN

async function handleLogin(event) {
  event.preventDefault();

  const email = $("login-email").value.trim();
  const password = $("login-password").value;
  const button = event.submitter;

  if (!email || !password) {
    showMessage("login-message", "Enter your email address and password.", true);
    return;
  }

  if (button) {
    button.disabled = true;
    button.textContent = "Signing in...";
  }

  showMessage("login-message", "");

  try {
    const { data, error } = await db.auth.signInWithPassword({ email, password });
    if (error) throw error;

    if (!data?.session || !data?.user) {
      throw new Error("Sign-in did not return a session. Please try again.");
    }

    await startPortal(data.session);
  } catch (error) {
    console.error("LOGIN ERROR:", error);
    showMessage("login-message", error.message || "Login failed. Check your email and password.", true);
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = "Sign in";
    }
  }
}

// LOGOUT

async function logout() {
  const { error } = await db.auth.signOut();

  if (error) {
    alert(error.message);
    return;
  }

  currentUser = null;
  customerProfile = null;
  customerAccount = null;
  activePortalUserId = null;
  portalLoadPromise = null;

  showPendingAccount();
  showLogin();
  $("login-form")?.reset();
}

// NAVIGATION

function setupNavigation() {
  $("menu-toggle")?.addEventListener("click", () => {
    const panel = $("menu-panel");
    if (!panel) return;

    panel.classList.toggle("hidden");

    $("menu-toggle").setAttribute(
      "aria-expanded",
      String(!panel.classList.contains("hidden"))
    );
  });

  document.querySelectorAll("[data-section]").forEach((button) => {
    button.addEventListener("click", () => navigateTo(button.dataset.section));
  });

  document.querySelectorAll("[data-go]").forEach((button) => {
    button.addEventListener("click", () => navigateTo(button.dataset.go));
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

    if (panel && toggle && !panel.classList.contains("hidden") &&
        !panel.contains(event.target) && !toggle.contains(event.target)) {
      panel.classList.add("hidden");
      toggle.setAttribute("aria-expanded", "false");
    }
  });
}

// FORM EVENT LISTENERS

function setupForms() {
  $("login-form")?.addEventListener("submit", handleLogin);
  $("deposit-form")?.addEventListener("submit", submitDeposit);
  $("withdrawal-form")?.addEventListener("submit", submitWithdrawal);

  $("local-transfer-form")?.addEventListener(
    "submit",
    (event) => submitTransfer(event, "local")
  );

  $("international-transfer-form")?.addEventListener(
    "submit",
    (event) => submitTransfer(event, "international")
  );

  $("support-form")?.addEventListener("submit", submitSupport);
  $("refresh-balance")?.addEventListener("click", refreshDashboard);

  setupWithdrawalType();
}

// AUTHENTICATION STATE

function setupAuthListener() {
  if (authSubscription) return;

  const { data } = db.auth.onAuthStateChange((event, session) => {
    window.setTimeout(() => {
      if (event === "SIGNED_OUT") {
        currentUser = null;
        customerProfile = null;
        customerAccount = null;
        activePortalUserId = null;
        portalLoadPromise = null;
        showPendingAccount();
        showLogin();
        return;
      }

      if (
        (event === "SIGNED_IN" || event === "TOKEN_REFRESHED" ||
          event === "INITIAL_SESSION") &&
        session?.user
      ) {
        if (activePortalUserId !== session.user.id || !currentUser) {
          startPortal(session).catch((error) => {
            console.error("Authentication session error:", error);
          });
        }
      }
    }, 0);
  });

  authSubscription = data.subscription;
}

// INITIALIZE PORTAL

async function initializePortal() {
  setupNavigation();
  setupForms();

  updateDashboardClock();
  window.setInterval(updateDashboardClock, 1000);

  showPendingAccount();
  showLogin();
  setupAuthListener();

  try {
    const { data, error } = await db.auth.getSession();
    if (error) throw error;

    if (data?.session?.user) {
      await startPortal(data.session);
    } else {
      showLogin();
    }
  } catch (error) {
    console.error("Session check failed:", error);
    showMessage("login-message", "Could not check your login session. Please try signing in.", true);
    showLogin();
  }
}

document.addEventListener("DOMContentLoaded", initializePortal);
