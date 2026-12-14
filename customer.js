
const SUPABASE_URL = "https://xxwwhzsrmzdtigzsdfma.supabase.co";
const SUPABASE_KEY = "sb_publishable_zj-NseBYEWurmx-MEA4lzQ_GRyhDnF8";

const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const $ = (id) => document.getElementById(id);

let currentUser = null;

function showMessage(id, message, error = false) {
  const element = $(id);
  if (!element) return;

  element.textContent = message;
  element.style.color = error ? "#b42318" : "#16804a";
}

function formatUSDT(amount) {
  return Number(amount).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 8
  });
}

function displayStatus(status) {
  const labels = {
    pending: "Pending",
    approved: "Completed",
    completed: "Completed",
    rejected: "Rejected",
    open: "Pending",
    in_progress: "Pending",
    closed: "Completed"
  };

  return labels[String(status || "").toLowerCase()] || status || "—";
}

function withTimeout(promise, milliseconds = 12000) {
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      setTimeout(() => {
        reject(new Error("The request took too long. Please try again."));
      }, milliseconds)
    })
  ]);
}

// Dashboard navigation
function openSection(sectionId) {
  document.querySelectorAll(".customer-section").forEach((section) => {
    section.classList.add("hidden");
  });

  const section = $(sectionId);

  if (section) {
    section.classList.remove("hidden");
  }

  document.querySelectorAll(".menu-item").forEach((button) => {
    button.classList.toggle(
      "active",
      button.dataset.section === sectionId
    );
  });

  closeMenu();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// Hamburger menu
function closeMenu() {
  const panel = $("menu-panel");
  const toggle = $("menu-toggle");

  if (panel) panel.classList.add("hidden");
  if (toggle) toggle.setAttribute("aria-expanded", "false");
}

$("menu-toggle").addEventListener("click", () => {
  const panel = $("menu-panel");
  const isOpening = panel.classList.contains("hidden");

  panel.classList.toggle("hidden");
  $("menu-toggle").setAttribute("aria-expanded", String(isOpening));
});

document.addEventListener("click", (event) => {
  const panel = $("menu-panel");
  const toggle = $("menu-toggle");

  if (
    !panel.contains(event.target) &&
    !toggle.contains(event.target)
  ) {
    closeMenu();
  }
});

document.querySelectorAll("[data-section]").forEach((button) => {
  button.addEventListener("click", () => {
    openSection(button.dataset.section);
  });
});

// Load account balance
async function loadAccount() {
  if (!currentUser) return;

  $("balance-amount").textContent = "Loading balance...";
  $("balance-updated").textContent = "Checking your account...";

  try {
    const result = await withTimeout(
      db
        .from("customer_accounts")
        .select("balance, currency, updated_at")
        .eq("user_id", currentUser.id)
        .maybeSingle()
    );

    const { data: account, error } = result;

    if (error) throw error;

    if (!account) {
      $("balance-amount").textContent = "Account not found";
      $("balance-updated").textContent =
        "Please contact customer support.";
      return;
    }

    $("balance-amount").textContent =
      (account.currency || "USDT") + " " + formatUSDT(account.balance);

    $("balance-updated").textContent = account.updated_at
      ? "Last updated: " + new Date(account.updated_at).toLocaleString()
      : "Your current account balance";

    loadAccountTransactions().catch((error) => {
      console.error("TRANSACTION HISTORY ERROR:", error);
    });

  } catch (error) {
    console.error("ACCOUNT ERROR:", error);

    $("balance-amount").textContent = "Unavailable";
    $("balance-updated").textContent = error.message;

    showMessage(
      "dashboard-message",
      "Your balance could not be loaded. Please try Refresh balance.",
      true
    );
  }
}

// Render account transactions
function renderTransactions(containerId, records) {
  const container = $(containerId);
  if (!container) return;

  container.replaceChildren();

  if (!records || records.length === 0) {
    const empty = document.createElement("p");
    empty.textContent = "No account transactions yet.";
    container.appendChild(empty);
    return;
  }

  const table = document.createElement("table");
  const header = document.createElement("tr");

  ["Type", "Amount", "Description", "Date"].forEach((heading) => {
    const th = document.createElement("th");
    th.textContent = heading;
    header.appendChild(th);
  });

  table.appendChild(header);

  records.forEach((item) => {
    const row = document.createElement("tr");

    const isCredit =
      String(item.transaction_type).toLowerCase() === "credit";

    const amount =
      (isCredit ? "+" : "-") +
      (item.currency || "USDT") + " " +
      formatUSDT(item.amount);

    const values = [
      isCredit ? "Credit" : "Debit",
      amount,
      item.description || item.reference || "Account transaction",
      item.created_at
        ? new Date(item.created_at).toLocaleString()
        : "—"
    ];

    values.forEach((value) => {
      const cell = document.createElement("td");
      cell.textContent = value || "—";
      row.appendChild(cell);
    });

    table.appendChild(row);
  });

  container.appendChild(table);
}

// Load account transactions
async function loadAccountTransactions() {
  if (!currentUser) return;

  ["recent-transactions", "all-transactions"].forEach((id) => {
    if ($(id)) $(id).textContent = "Loading transactions...";
  });

  const { data, error } = await withTimeout(
    db
      .from("account_transactions")
      .select("transaction_type, amount, currency, reference, description, created_at")
      .eq("user_id", currentUser.id)
      .order("created_at", { ascending: false })
      .limit(50)
  );

  if (error) throw error;

  renderTransactions("recent-transactions", (data || []).slice(0, 5));
  renderTransactions("all-transactions", data || []);
}

// Start customer portal
async function startPortal() {
  const { data, error } = await db.auth.getSession();

  if (error) throw error;

  currentUser = data.session?.user || null;

  if (!currentUser) {
    $("login-section").classList.remove("hidden");
    $("customer-dashboard").classList.add("hidden");
    $("logout-button").classList.add("hidden");
    $("menu-toggle").classList.add("hidden");
    closeMenu();
    return;
  }

  const { data: profile, error: profileError } = await db
    .from("customer_profiles")
    .select("*")
    .eq("id", currentUser.id)
    .maybeSingle();

  if (profileError) {
    throw new Error("Could not load customer profile: " + profileError.message);
  }

  if (!profile) {
    await db.auth.signOut();
    currentUser = null;
    throw new Error("Customer profile not found.");
  }

  $("login-section").classList.add("hidden");
  $("customer-dashboard").classList.remove("hidden");
  $("logout-button").classList.remove("hidden");
  $("menu-toggle").classList.remove("hidden");

  $("profile-name").textContent =
    "Name: " + (profile.full_name || "—");

  $("profile-email").textContent =
    "Email: " + (profile.email || currentUser.email || "—");

  $("profile-status").textContent =
    "Account status: " + (profile.account_status || "active");

  openSection("home");

  loadAccount();

  loadRequests().catch((error) => {
    console.error("REQUEST LOAD ERROR:", error);
    showMessage(
      "dashboard-message",
      "Some request information could not be loaded: " + error.message,
      true
    );
  });
}

// Render customer request history
function renderRequestHistory(records) {
  const history = $("request-history");
  history.replaceChildren();

  if (!records || records.length === 0) {
    const empty = document.createElement("p");
    empty.textContent = "No requests yet.";
    history.appendChild(empty);
    return;
  }

  const table = document.createElement("table");
  const header = document.createElement("tr");

  ["Type", "Details", "Status", "Date"].forEach((heading) => {
    const th = document.createElement("th");
    th.textContent = heading;
    header.appendChild(th);
  });

  table.appendChild(header);

  records.forEach((item) => {
    const row = document.createElement("tr");

    const type = item.requestType.replace("_requests", "");

    let details =
      item.message ||
      item.reference ||
      item.recipient_reference ||
      "Request";

    if (item.amount !== undefined) {
      details = `${item.amount} ${item.currency || ""}`;

      if (item.recipient_reference) {
        details += " — To: " + item.recipient_reference;
      }
    }

    const values = [
      type.charAt(0).toUpperCase() + type.slice(1),
      details,
      displayStatus(item.status),
      item.created_at
        ? new Date(item.created_at).toLocaleString()
        : "—"
    ];

    values.forEach((value) => {
      const cell = document.createElement("td");
      cell.textContent = value || "—";
      row.appendChild(cell);
    });

    table.appendChild(row);
  });

  history.appendChild(table);
}

// Load customer requests
async function loadRequests() {
  if (!currentUser) return;

  const tables = [
    ["deposit_requests", "user_id"],
    ["withdrawal_requests", "user_id"],
    ["transfer_requests", "sender_id"],
    ["support_messages", "user_id"]
  ];

  let allRecords = [];

  for (const [tableName, ownerColumn] of tables) {
    const { data, error } = await db
      .from(tableName)
      .select("*")
      .eq(ownerColumn, currentUser.id)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("REQUEST LOAD ERROR:", tableName, error);
      throw new Error(tableName + ": " + error.message);
    }

    const records = data || [];

    allRecords = allRecords.concat(
      records.map((item) => ({
        ...item,
        requestType: tableName
      }))
    );

    if (tableName === "deposit_requests") {
      $("deposit-total").textContent = records.length;
    }

    if (tableName === "withdrawal_requests") {
      $("withdrawal-total").textContent = records.length;
    }

    if (tableName === "transfer_requests") {
      $("transfer-total").textContent = records.length;
    }
  }

  allRecords.sort((a, b) =>
    new Date(b.created_at) - new Date(a.created_at)
  );

  renderRequestHistory(allRecords);
}

// Submit customer request
async function submitRequest(event, tableName, ownerColumn) {
  event.preventDefault();

  if (!currentUser) {
    showMessage("dashboard-message", "Please sign in first.", true);
    return;
  }

  const form = event.currentTarget;
  const submitButton = form.querySelector('button[type="submit"]');
  const originalText = submitButton.textContent;

  submitButton.disabled = true;
  submitButton.textContent = "Submitting...";

  try {
    const values = Object.fromEntries(
      new FormData(form).entries()
    );

    const record = {
      [ownerColumn]: currentUser.id
    };

    if (
      tableName === "deposit_requests" ||
      tableName === "withdrawal_requests"
    ) {
      const amount = Number(values.amount);

      if (!Number.isFinite(amount) || amount <= 0) {
        throw new Error("Enter a valid amount.");
      }

      record.amount = amount;
      record.currency = values.currency;
      record.reference = values.reference || null;
      record.status = "pending";
    }

    if (tableName === "transfer_requests") {
      const amount = Number(values.amount);
      const recipient = String(values.recipient_reference || "").trim();

      if (!recipient) {
        throw new Error("Enter the recipient reference.");
      }

      if (!Number.isFinite(amount) || amount <= 0) {
        throw new Error("Enter a valid transfer amount.");
      }

      record.amount = amount;
      record.currency = values.currency;
      record.recipient_reference = recipient;
      record.status = "pending";
    }

    if (tableName === "support_messages") {
      record.message = values.message;
      record.status = "open";
    }

    const { error } = await db
      .from(tableName)
      .insert(record);

    if (error) throw error;

    form.reset();

    // Refresh history immediately after saving.
    await loadRequests();

    // Show the history instead of a generic success message.
    openSection("history");

    showMessage("dashboard-message", "");

  } catch (error) {
    console.error("SUBMISSION ERROR:", error);

    showMessage(
      "dashboard-message",
      "Request error: " + error.message,
      true
    );

  } finally {
    submitButton.disabled = false;
    submitButton.textContent = originalText;
  }
}

// Login
$("login-form").addEventListener("submit", async (event) => {
  event.preventDefault();

  const loginButton = $("login-button");
  loginButton.disabled = true;

  showMessage("login-message", "Signing in...");

  try {
    const { error } = await db.auth.signInWithPassword({
      email: $("email").value.trim(),
      password: $("password").value
    });

    if (error) throw error;

    await startPortal();

    showMessage("login-message", "");

  } catch (error) {
    console.error("VANTIQ LOGIN ERROR:", error);

    showMessage(
      "login-message",
      "Sign-in error: " + error.message,
      true
    );

  } finally {
    loginButton.disabled = false;
  }
});

// Logout
async function signOutCustomer() {
  const { error } = await db.auth.signOut();

  if (error) {
    showMessage("dashboard-message", error.message, true);
    return;
  }

  currentUser = null;
  closeMenu();
  await startPortal();
}

$("logout-button").addEventListener("click", signOutCustomer);
$("menu-logout").addEventListener("click", signOutCustomer);

// Refresh balance
$("refresh-balance").addEventListener("click", () => {
  loadAccount();
});

// Forms
$("deposit-form").addEventListener("submit", (event) => {
  submitRequest(event, "deposit_requests", "user_id");
});

$("withdrawal-form").addEventListener("submit", (event) => {
  submitRequest(event, "withdrawal_requests", "user_id");
});

$("transfer-form").addEventListener("submit", (event) => {
  submitRequest(event, "transfer_requests", "sender_id");
});

$("support-form").addEventListener("submit", (event) => {
  submitRequest(event, "support_messages", "user_id");
});

// Start portal
startPortal().catch((error) => {
  console.error("VANTIQ STARTUP ERROR:", error);

  showMessage(
    "login-message",
    "Portal error: " + error.message,
    true
  );
});
