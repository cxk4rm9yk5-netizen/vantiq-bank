
const SUPABASE_URL = "https://xxwwhzsrmzdtigzsdfma.supabase.co";
const SUPABASE_KEY = "sb_publishable_zj-NseBYEWurmx-MEA4lzQ_GRyhDnF8";

const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = (id) => document.getElementById(id);

let currentUser = null;

function showMessage(id, text, error = false) {
  const el = $(id);
  if (!el) return;
  el.textContent = text;
  el.style.color = error ? "#b42318" : "#16804a";
}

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

  const { data: profile, error: profileError } = await db
    .from("customer_profiles")
    .select("*")
    .eq("id", currentUser.id)
    .maybeSingle();

  if (profileError) throw profileError;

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

async function loadRequests() {
  const tables = [
    ["deposit_requests", "user_id"],
    ["withdrawal_requests", "user_id"],
    ["transfer_requests", "sender_id"],
    ["support_messages", "user_id"]
  ];

  let allRecords = [];

  for (const [table, ownerColumn] of tables) {
    const { data, error } = await db
      .from(table)
      .select("*")
      .eq(ownerColumn, currentUser.id)
      .order("created_at", { ascending: false });

    if (error) throw error;

    allRecords = allRecords.concat(
      data.map((item) => ({ ...item, requestType: table }))
    );

    if (table === "deposit_requests") {
      $("deposit-total").textContent = data.length;
    }

    if (table === "withdrawal_requests") {
      $("withdrawal-total").textContent = data.length;
    }

    if (table === "transfer_requests") {
      $("transfer-total").textContent = data.length;
    }
  }

  const history = $("request-history");
  history.replaceChildren();

  if (!allRecords.length) {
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

    let details = item.message || item.reference ||
      item.recipient_reference || "Request";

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

async function submitRequest(event, tableName, ownerColumn) {
  event.preventDefault();

  if (!currentUser) {
    showMessage("dashboard-message", "Please sign in first.", true);
    return;
  }

  const form = event.currentTarget;
  const values = Object.fromEntries(new FormData(form).entries());

  const record = {
    [ownerColumn]: currentUser.id
  };

  if (tableName === "deposit_requests" ||
      tableName === "withdrawal_requests") {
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
    showMessage("dashboard-message", error.message, true);
    return;
  }

  form.reset();
  showMessage("dashboard-message", "Your request has been submitted.");

  await loadRequests();
}

$("login-form").addEventListener("submit", async (event) => {
  event.preventDefault();

  const { error } = await db.auth.signInWithPassword({
    email: $("email").value.trim(),
    password: $("password").value
  });

  if (error) {
    showMessage("login-message", error.message, true);
    return;
  }

  try {
    await startPortal();
  } catch (err) {
    showMessage("login-message", err.message, true);
  }
});

$("logout-button").addEventListener("click", async () => {
  await db.auth.signOut();
  currentUser = null;
  await startPortal();
});

$("deposit-form").addEventListener("submit", (event) =>
  submitRequest(event, "deposit_requests", "user_id")
);

$("withdrawal-form").addEventListener("submit", (event) =>
  submitRequest(event, "withdrawal_requests", "user_id")
);

$("transfer-form").addEventListener("submit", (event) =>
  submitRequest(event, "transfer_requests", "sender_id")
);

$("support-form").addEventListener("submit", (event) =>
  submitRequest(event, "support_messages", "user_id")
);

document.querySelectorAll("[data-section]").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".customer-section").forEach((section) => {
      section.classList.add("hidden");
    });

    document.querySelectorAll(".tab").forEach((tab) => {
      tab.classList.remove("active");
    });

    $(button.dataset.section).classList.remove("hidden");
    button.classList.add("active");
  });
});

startPortal().catch((error) => {
  console.error(error);
  showMessage("login-message", error.message, true);
});
