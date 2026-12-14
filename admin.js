
const SUPABASE_URL = "https://xxwwhzsrmzdtigzsdfma.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_zj-NseBYEWurmx-MEA4lzQ_GRyhDnF8";
const OWNER_USER_ID = "ed65ab3a-e522-422c-b292-99f9b60e55c1";

const client = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

const loginPanel = document.getElementById("login-panel");
const loginForm = document.getElementById("admin-login");
const loginButton = document.getElementById("login-button");
const loginMessage = document.getElementById("admin-message");
const dashboard = document.getElementById("dashboard");
const dashboardMessage = document.getElementById("dashboard-message");
const accountLabel = document.getElementById("admin-account");
const logoutButton = document.getElementById("logout-button");

const sections = {
  customers: {
    table: "customer_profiles",
    title: "Customer profiles",
    columns: ["full_name", "email", "account_status", "created_at"]
  },
  deposits: {
    table: "deposit_requests",
    title: "Deposit requests",
    columns: ["user_id", "amount", "currency", "reference", "status", "created_at"]
  },
  withdrawals: {
    table: "withdrawal_requests",
    title: "Withdrawal requests",
    columns: ["user_id", "amount", "currency", "reference", "status", "created_at"]
  },
  transfers: {
    table: "transfer_requests",
    title: "Transfer requests",
    columns: ["sender_id", "recipient_reference", "amount", "currency", "status", "created_at"]
  },
  support: {
    table: "support_messages",
    title: "Support messages",
    columns: ["user_id", "message", "status", "created_at"]
  }
};

let records = {};
let activeSection = "customers";

function showLogin(message = "") {
  loginPanel.style.display = "block";
  dashboard.style.display = "none";
  loginMessage.textContent = message;
}

function showDashboard(email) {
  loginPanel.style.display = "none";
  dashboard.style.display = "block";
  accountLabel.textContent = email || "Owner account";
}

async function verifyOwner() {
  const { data, error } = await client.auth.getSession();
  const user = data?.session?.user;

  if (error || !user) {
    showLogin();
    return false;
  }

  if (user.id !== OWNER_USER_ID) {
    await client.auth.signOut();
    showLogin("This account is not authorised.");
    return false;
  }

  const { data: isAdmin, error: permissionError } =
    await client.rpc("is_vantiq_admin");

  if (permissionError || isAdmin !== true) {
    await client.auth.signOut();
    showLogin("Owner permission could not be verified.");
    return false;
  }

  showDashboard(user.email);
  await loadAllRecords();
  return true;
}

async function loadAllRecords() {
  dashboardMessage.textContent = "Loading records...";

  const results = await Promise.all(
    Object.entries(sections).map(async ([key, config]) => {
      const { data, error } = await client
        .from(config.table)
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);

      return { key, data, error };
    })
  );

  let errors = [];

  for (const result of results) {
    if (result.error) {
      records[result.key] = [];
      errors.push(sections[result.key].title);
    } else {
      records[result.key] = result.data || [];
    }
  }

  document.getElementById("count-customers").textContent = records.customers.length;
  document.getElementById("count-deposits").textContent = records.deposits.length;
  document.getElementById("count-withdrawals").textContent = records.withdrawals.length;
  document.getElementById("count-transfers").textContent = records.transfers.length;
  document.getElementById("count-support").textContent = records.support.length;

  dashboardMessage.textContent = errors.length
    ? "Some records could not be loaded: " + errors.join(", ") + ". Check table permissions."
    : "Your database records have loaded successfully.";

  renderSection(activeSection);
}

function readableValue(value) {
  if (value === null || value === undefined || value === "") return "—";

  if (typeof value === "string" && value.length > 70) {
    return value.slice(0, 67) + "...";
  }

  if (typeof value === "string" && value.includes("T") && !isNaN(Date.parse(value))) {
    return new Date(value).toLocaleString();
  }

  return String(value);
}

function addCell(row, value) {
  const cell = document.createElement("td");
  cell.textContent = readableValue(value);
  row.appendChild(cell);
}

function renderSection(sectionKey) {
  activeSection = sectionKey;

  const config = sections[sectionKey];
  const rows = records[sectionKey] || [];
  const head = document.getElementById("table-head");
  const body = document.getElementById("table-body");

  document.getElementById("table-title").textContent = config.title;
  head.replaceChildren();
  body.replaceChildren();

  const headerRow = document.createElement("tr");

  config.columns.forEach((column) => {
    const th = document.createElement("th");
    th.textContent = column.replaceAll("_", " ");
    headerRow.appendChild(th);
  });

  if (sectionKey !== "customers") {
    const actionHeader = document.createElement("th");
    actionHeader.textContent = "Review";
    headerRow.appendChild(actionHeader);
  }

  head.appendChild(headerRow);

  if (!rows.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = config.columns.length + (sectionKey === "customers" ? 0 : 1);
    cell.textContent = "No records found.";
    row.appendChild(cell);
    body.appendChild(row);
    return;
  }

  rows.forEach((record) => {
    const row = document.createElement("tr");

    config.columns.forEach((column) => {
      addCell(row, record[column]);
    });

    if (sectionKey !== "customers") {
      const actionCell = document.createElement("td");
      const actions = document.createElement("div");
      actions.className = "actions";

      const status = record.status;

      if (status === "pending" || status === "open" || status === "in_progress") {
        const choices = sectionKey === "support"
          ? ["in_progress", "closed"]
          : ["approved", "rejected"];

        choices.forEach((choice) => {
          const button = document.createElement("button");
          button.textContent = choice.replaceAll("_", " ");
          button.className = choice === "rejected" ? "danger" : "secondary";

          button.addEventListener("click", () => {
            updateRecord(sectionKey, record.id, choice, button);
          });

          actions.appendChild(button);
        });
      } else {
        actions.textContent = "Reviewed";
      }

      actionCell.appendChild(actions);
      row.appendChild(actionCell);
    }

    body.appendChild(row);
  });
}

async function updateRecord(sectionKey, recordId, newStatus, button) {
  button.disabled = true;
  dashboardMessage.textContent = "Updating request status...";

  const table = sections[sectionKey].table;

  const { error } = await client
    .from(table)
    .update({ status: newStatus })
    .eq("id", recordId);

  if (error) {
    dashboardMessage.textContent = "Could not update this record: " + error.message;
    button.disabled = false;
    return;
  }

  dashboardMessage.textContent =
    "Request status updated. This does not transfer or release funds.";

  await loadAllRecords();
}

document.querySelectorAll("[data-section]").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll("[data-section]").forEach((item) => {
      item.classList.remove("active");
    });

    button.classList.add("active");
    renderSection(button.dataset.section);
  });
});

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginButton.disabled = true;
  loginMessage.textContent = "Checking your sign-in...";

  try {
    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;

    const { error } = await client.auth.signInWithPassword({
      email,
      password
    });

    if (error) {
      showLogin("Sign-in failed. Please check your details.");
    } else {
      await verifyOwner();
    }
  } catch {
    showLogin("Unable to connect. Please try again.");
  } finally {
    loginButton.disabled = false;
  }
});

logoutButton.addEventListener("click", async () => {
  await client.auth.signOut();
  showLogin("You have signed out.");
});

client.auth.onAuthStateChange((event) => {
  if (event === "SIGNED_OUT") {
    showLogin();
  }
});

verifyOwner().catch(() => {
  showLogin("Unable to verify your owner account.");
});
