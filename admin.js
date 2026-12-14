
// ============================================
// VANTIQ BANK - OWNER ADMINISTRATION
// ============================================

const SUPABASE_URL =
  "https://xxwwhzsrmzdtigzsdfma.supabase.co";

const SUPABASE_PUBLISHABLE_KEY =
  "sb_publishable_zj-NseBYEWurmx-MEA4lzQ_GRyhDnF8";

const OWNER_USER_ID =
  "ed65ab3a-e522-422c-b292-99f9b60e55c1";

const client = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

// Elements
const loginForm = document.getElementById("admin-login");
const loginButton = document.getElementById("login-button");
const loginMessage = document.getElementById("admin-message");
const adminPanel = document.getElementById("admin-panel");
const adminAccount = document.getElementById("admin-account");
const logoutButton = document.getElementById("logout-button");
const dashboardMessage = document.getElementById("dashboard-message");

const allowedStatuses = {
  deposit_requests: ["approved", "rejected"],
  withdrawal_requests: ["approved", "rejected"],
  transfer_requests: ["approved", "rejected"],
  support_messages: ["in_progress", "closed"]
};

let loadingDashboard = false;

// Safely display database content
function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function showLoginMessage(message) {
  loginMessage.textContent = message;
}

function showDashboardMessage(message) {
  dashboardMessage.textContent = message;
}

function showLogin() {
  loginForm.classList.remove("hidden");
  adminPanel.classList.add("hidden");
}

function showDashboard(user) {
  loginForm.classList.add("hidden");
  adminPanel.classList.remove("hidden");
  adminAccount.textContent = user.email || "Owner account";
}

// ============================================
// OWNER VERIFICATION
// ============================================

async function verifyOwner() {
  try {
    const { data, error } = await client.auth.getSession();

    if (error) throw error;

    const user = data.session?.user;

    if (!user) {
      showLogin();
      return false;
    }

    if (user.id !== OWNER_USER_ID) {
      await client.auth.signOut();
      showLogin();
      showLoginMessage("Access denied.");
      return false;
    }

    const { data: isAdmin, error: adminError } =
      await client.rpc("is_vantiq_admin");

    if (adminError) throw adminError;

    if (isAdmin !== true) {
      await client.auth.signOut();
      showLogin();
      showLoginMessage("Administrator permission denied.");
      return false;
    }

    showDashboard(user);
    await loadDashboard();

    return true;

  } catch (error) {
    console.error("Owner verification:", error);

    showLogin();

    showLoginMessage(
      "Verification error: " + error.message
    );

    return false;
  }
}

// ============================================
// LOGIN
// ============================================

loginForm.addEventListener("submit", async event => {
  event.preventDefault();

  loginButton.disabled = true;
  showLoginMessage("Verifying owner account...");

  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;

  try {
    const { error } = await client.auth.signInWithPassword({
      email,
      password
    });

    if (error) throw error;

    await verifyOwner();

  } catch (error) {
    console.error("Login error:", error);

    showLoginMessage(
      "Login error: " + error.message
    );

  } finally {
    loginButton.disabled = false;
  }
});

// ============================================
// LOGOUT
// ============================================

logoutButton.addEventListener("click", async () => {
  logoutButton.disabled = true;

  try {
    const { error } = await client.auth.signOut();

    if (error) throw error;

    showLogin();
    showLoginMessage("You have signed out.");

  } catch (error) {
    showDashboardMessage("Logout error: " + error.message);

  } finally {
    logoutButton.disabled = false;
  }
});

// ============================================
// NAVIGATION
// ============================================

document.querySelectorAll(".nav-button").forEach(button => {
  button.addEventListener("click", () => {
    const section = button.dataset.section;

    document.querySelectorAll(".page-section").forEach(page => {
      page.classList.add("hidden");
    });

    document.getElementById(section).classList.remove("hidden");

    document.querySelectorAll(".nav-button").forEach(nav => {
      nav.classList.remove("active");
    });

    button.classList.add("active");

    document.getElementById("page-title").textContent =
      button.textContent.trim();
  });
});

// ============================================
// DATE FORMATTING
// ============================================

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString();
}

// ============================================
// CUSTOMER TABLE
// ============================================

function renderCustomers(rows) {
  const container = document.getElementById("customers-table");

  if (!rows.length) {
    container.innerHTML = "<p>No customer records found.</p>";
    return;
  }

  container.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Name</th>
          <th>Email</th>
          <th>Account status</th>
          <th>Created</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map(row => `
          <tr>
            <td>${escapeHTML(row.full_name || "Not provided")}</td>
            <td>${escapeHTML(row.email || "Not provided")}</td>
            <td>${escapeHTML(row.account_status)}</td>
            <td>${escapeHTML(formatDate(row.created_at))}</td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

// ============================================
// REQUEST TABLES
// ============================================

function renderRequests(tableName, containerId, rows, columns) {
  const container = document.getElementById(containerId);

  if (!rows.length) {
    container.innerHTML = "<p>No records found.</p>";
    return;
  }

  container.innerHTML = `
    <table>
      <thead>
        <tr>
          ${columns.map(column =>
            `<th>${escapeHTML(column.label)}</th>`
          ).join("")}
          <th>Status</th>
          <th>Created</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map(row => `
          <tr>
            ${columns.map(column =>
              `<td>${escapeHTML(row[column.key] ?? "—")}</td>`
            ).join("")}
            <td>${escapeHTML(row.status)}</td>
            <td>${escapeHTML(formatDate(row.created_at))}</td>
            <td>
              ${allowedStatuses[tableName]
                .filter(status => status !== row.status)
                .map(status => `
                  <button
                    class="action ${status === "rejected" ? "reject" : ""}"
                    data-table="${tableName}"
                    data-id="${escapeHTML(row.id)}"
                    data-status="${status}"
                  >
                    ${status.replace("_", " ")}
                  </button>
                `).join("") || "No actions"}
            </td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

// ============================================
// LOAD DATABASE RECORDS
// ============================================

async function loadDashboard() {
  if (loadingDashboard) return;

  loadingDashboard = true;

  showDashboardMessage("Connecting to database...");

  const tables = [
    "customer_profiles",
    "deposit_requests",
    "withdrawal_requests",
    "transfer_requests",
    "support_messages"
  ];

  try {
    const results = await Promise.all(
      tables.map(async table => {
        const { data, error } = await client
          .from(table)
          .select("*")
          .order("created_at", { ascending: false });

        if (error) {
          throw new Error(table + ": " + error.message);
        }

        return data || [];
      })
    );

    const [
      customers,
      deposits,
      withdrawals,
      transfers,
      support
    ] = results;

    document.getElementById("customer-count").textContent =
      customers.length;

    document.getElementById("deposit-count").textContent =
      deposits.length;

    document.getElementById("withdrawal-count").textContent =
      withdrawals.length;

    document.getElementById("transfer-count").textContent =
      transfers.length;

    document.getElementById("support-count").textContent =
      support.filter(row => row.status === "open").length;

    renderCustomers(customers);

    renderRequests(
      "deposit_requests",
      "deposits-table",
      deposits,
      [
        { key: "user_id", label: "Customer ID" },
        { key: "amount", label: "Amount" },
        { key: "currency", label: "Currency" },
        { key: "reference", label: "Reference" }
      ]
    );

    renderRequests(
      "withdrawal_requests",
      "withdrawals-table",
      withdrawals,
      [
        { key: "user_id", label: "Customer ID" },
        { key: "amount", label: "Amount" },
        { key: "currency", label: "Currency" },
        { key: "reference", label: "Reference" }
      ]
    );

    renderRequests(
      "transfer_requests",
      "transfers-table",
      transfers,
      [
        { key: "sender_id", label: "Sender ID" },
        { key: "recipient_reference", label: "Recipient reference" },
        { key: "amount", label: "Amount" },
        { key: "currency", label: "Currency" }
      ]
    );

    renderRequests(
      "support_messages",
      "support-table",
      support,
      [
        { key: "user_id", label: "Customer ID" },
        { key: "message", label: "Message" }
      ]
    );

    showDashboardMessage("Database records loaded successfully.");

  } catch (error) {
    console.error("VANTIQ database error:", error);

    showDashboardMessage(
      "Database error: " + error.message
    );

  } finally {
    loadingDashboard = false;
  }
}

// ============================================
// UPDATE REQUEST STATUS
// ============================================

document.addEventListener("click", async event => {
  const button = event.target.closest("button[data-table]");

  if (!button) return;

  const table = button.dataset.table;
  const id = button.dataset.id;
  const status = button.dataset.status;

  if (!allowedStatuses[table]?.includes(status)) {
    showDashboardMessage("Invalid action.");
    return;
  }

  const confirmed = confirm(
    `Change this request status to ${status}?`
  );

  if (!confirmed) return;

  button.disabled = true;

  try {
    const { data, error } = await client
      .from(table)
      .update({ status })
      .eq("id", id)
      .select("id");

    if (error) throw error;

    if (!data?.length) {
      throw new Error("No record was updated.");
    }

    showDashboardMessage("Record status updated.");

    await loadDashboard();

  } catch (error) {
    console.error("Update error:", error);

    showDashboardMessage(
      "Update error: " + error.message
    );

    button.disabled = false;
  }
});

// ============================================
// INITIAL SESSION CHECK
// ============================================

verifyOwner();
