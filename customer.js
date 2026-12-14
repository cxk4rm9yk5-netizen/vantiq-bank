
const SUPABASE_URL = "https://xxwwhzsrmzdtigzsdfma.supabase.co";
const SUPABASE_KEY = "sb_publishable_zj-NseBYEWurmx-MEA4lzQ_GRyhDnF8";

const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const $ = (id) => document.getElementById(id);

let currentUser = null;

// Display messages
function showMessage(id, message, error = false) {
  const element = $(id);

  if (!element) {
    console.error(message);
    return;
  }

  element.textContent = message;
  element.style.color = error ? "#b42318" : "#16804a";
}

// Login and load customer portal
async function startPortal() {
  const { data, error } = await db.auth.getSession();

  if (error) throw error;

  currentUser = data.session?.user || null;

  if (!currentUser) {
    $("login-section").classList.remove("hidden");
    $("customer-dashboard").classList.add("hidden");
    $("logout-button").classList.add("hidden");
    return;
  }

  console.log("VANTIQ: Signed-in user:", currentUser.id);

  // Load customer profile
  const { data: profile, error: profileError } = await db
    .from("customer_profiles")
    .select("*")
    .eq("id", currentUser.id)
    .maybeSingle();

  if (profileError) {
    console.error("PROFILE ERROR:", profileError);
    throw new Error(
      "Could not load customer profile: " + profileError.message
    );
  }

  if (!profile) {
    await db.auth.signOut();
    currentUser = null;
    throw new Error("Customer profile not found.");
  }

  $("login-section").classList.add("hidden");
  $("customer-dashboard").classList.remove("hidden");
  $("logout-button").classList.remove("hidden");

  $("customer-name").textContent =
    profile.full_name || currentUser.email;

  $("customer-email").textContent =
    profile.email || currentUser.email;

  $("profile-name").textContent =
    "Name: " + (profile.full_name || "—");

  $("profile-email").textContent =
    "Email: " + (profile.email || currentUser.email);

  $("profile-status").textContent =
    "Status: " + (profile.account_status || "active");

  $("account-status").textContent =
    "Account status: " + (profile.account_status || "active");

  await loadRequests();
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
      throw new Error(
        "Could not load " + tableName + ": " + error.message
      );
    }

    allRecords = allRecords.concat(
      data.map((item) => ({
        ...item,
        requestType: tableName
      }))
    );

    if (tableName === "deposit_requests") {
      $("deposit-total").textContent = data.length;
    }

    if (tableName === "withdrawal_requests") {
      $("withdrawal-total").textContent = data.length;
    }

    if (tableName === "transfer_requests") {
      $("transfer-total").textContent = data.length;
    }
  }

  // Display request history
  const history = $("request-history");

  history.replaceChildren();

  if (allRecords.length === 0) {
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

  allRecords.forEach((item) => {
    const row = document.createElement("tr");

    const type = item.requestType.replace("_requests", "");

    let details =
      item.message ||
      item.reference ||
      item.recipient_reference ||
      "Request";

    if (item.amount !== undefined) {
      details = `${item.amount} ${item.currency}`;
    }

    [
      type,
      details,
      item.status,
      new Date(item.created_at).toLocaleDateString()
    ].forEach((value) => {
      const cell = document.createElement("td");
      cell.textContent = value || "—";
      row.appendChild(cell);
    });

    table.appendChild(row);
  });

  history.appendChild(table);
}

// Submit customer request
async function submitRequest(event, tableName, ownerColumn) {
  event.preventDefault();

  if (!currentUser) {
    showMessage(
      "dashboard-message",
      "Please sign in first.",
      true
    );
    return;
  }

  const form = event.currentTarget;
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
    record.amount = Number(values.amount);
    record.currency = values.currency;
    record.reference = values.reference || null;
    record.status = "pending";
  }

  if (tableName === "transfer_requests") {
    record.amount = Number(values.amount);
    record.currency = values.currency;
    record.recipient_reference = values.recipient_reference;
    record.status = "pending";
  }

  if (tableName === "support_messages") {
    record.message = values.message;
    record.status = "open";
  }

  const { error } = await db
    .from(tableName)
    .insert(record);

  if (error) {
    console.error("SUBMISSION ERROR:", error);

    showMessage(
      "dashboard-message",
      "Request error: " + error.message,
      true
    );

    return;
  }

  form.reset();

  showMessage(
    "dashboard-message",
    "Your request has been submitted."
  );

  try {
    await loadRequests();
  } catch (error) {
    console.error(error);
    showMessage(
      "dashboard-message",
      "Request saved, but history could not refresh: " +
        error.message,
      true
    );
  }
}

// Customer login
$("login-form").addEventListener("submit", async (event) => {
  event.preventDefault();

  showMessage("login-message", "Signing in...");

  console.log("VANTIQ: Login started");

  const { data, error } = await db.auth.signInWithPassword({
    email: $("email").value.trim(),
    password: $("password").value
  });

  if (error) {
    console.error("VANTIQ LOGIN ERROR:", error);

    showMessage(
      "login-message",
      "Login error: " + error.message,
      true
    );

    return;
  }

  console.log(
    "VANTIQ: Login successful",
    data.user.id
  );

  try {
    await startPortal();

    console.log("VANTIQ: Customer portal loaded");
  } catch (err) {
    console.error("VANTIQ PORTAL ERROR:", err);

    showMessage(
      "login-message",
      "Portal error: " + err.message,
      true
    );
  }
});

// Customer logout
$("logout-button").addEventListener("click", async () => {
  const { error } = await db.auth.signOut();

  if (error) {
    console.error("LOGOUT ERROR:", error);
    showMessage("dashboard-message", error.message, true);
    return;
  }

  currentUser = null;
  await startPortal();
});

// Deposit request
$("deposit-form").addEventListener("submit", (event) => {
  submitRequest(event, "deposit_requests", "user_id");
});

// Withdrawal request
$("withdrawal-form").addEventListener("submit", (event) => {
  submitRequest(event, "withdrawal_requests", "user_id");
});

// Transfer request
$("transfer-form").addEventListener("submit", (event) => {
  submitRequest(event, "transfer_requests", "sender_id");
});

// Support message
$("support-form").addEventListener("submit", (event) => {
  submitRequest(event, "support_messages", "user_id");
});

// Dashboard navigation
document.querySelectorAll("[data-section]").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".customer-section").forEach((section) => {
      section.classList.add("hidden");
    });

    document.querySelectorAll(".tab").forEach((tab) => {
      tab.classList.remove("active");
    });

    const section = $(button.dataset.section);

    if (section) {
      section.classList.remove("hidden");
      button.classList.add("active");
    }
  });
});

// Start portal when page loads
startPortal().catch((error) => {
  console.error("VANTIQ STARTUP ERROR:", error);

  showMessage(
    "login-message",
    "Portal error: " + error.message,
    true
  );
});
