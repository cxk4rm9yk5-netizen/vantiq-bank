
// ============================================
// VANTIQ BANK — OWNER ADMIN DASHBOARD
// ============================================

const SUPABASE_URL =
  "https://xxwwhzsrmzdtigzsdfma.supabase.co";

const SUPABASE_PUBLISHABLE_KEY =
  "sb_publishable_zj-NseBYEWurmx-MEA4lzQ_GRyhDnF8";

const OWNER_USER_ID =
  "ed65ab3a-e522-422c-b292-99f9b60e55c1";

// Connect to Supabase
const client = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

// Page elements
const loginForm = document.getElementById("admin-login");
const loginButton = document.getElementById("login-button");
const loginMessage = document.getElementById("admin-message");
const adminPanel = document.getElementById("admin-panel");
const adminAccount = document.getElementById("admin-account");
const logoutButton = document.getElementById("logout-button");
const dashboardMessage = document.getElementById("dashboard-message");

// Allowed request statuses
const allowedStatuses = {
  deposit_requests: ["approved", "rejected"],
  withdrawal_requests: ["approved", "rejected"],
  transfer_requests: ["approved", "rejected"],
  support_messages: ["in_progress", "closed"]
};

// Escape database content before inserting into HTML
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
  if (loginMessage) loginMessage.textContent = message;
}

function showDashboardMessage(message) {
  if (dashboardMessage) dashboardMessage.textContent = message;
}

function showLogin() {
  loginForm?.classList.remove("hidden");
  if (adminPanel) adminPanel.classList.add("hidden");
}

function showDashboard(user) {
  loginForm?.classList.add("hidden");
  adminPanel?.classList.remove("hidden");

  if (adminAccount) {
    adminAccount.textContent = user.email || "Owner account";
  }
}

// Verify owner account and database permission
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
      showLoginMessage("Access denied. Unauthorised account.");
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
    console.error("Owner verification error:", error);
    showLogin();
    showLoginMessage(
      "Verification error: " + error.message
    );
    return false;
  }
}

// Sign in
loginForm?.addEventListener("submit", async event => {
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
    showLoginMessage("Login error: " + error.message);

  } finally {
    loginButton.disabled = false;
  }
});

// Sign out
logoutButton?.addEventListener("click", async () => {
  logoutButton.disabled = true;

  try {
    const { error } = await client.auth.signOut();

    if (error) throw error;

    showLogin();
    showLoginMessage("You have signed out.");

  } catch (error) {
    showDashboardMessage("Sign-out error: " + error.message);

  } finally {
    logoutButton.disabled = false;
  }
});

// Navigation
document.querySelectorAll(".nav-button").forEach(button => {
  button.addEventListener("click", () => {
    const section = button.dataset.section;

    document.querySelectorAll(".page-section").forEach(page => {
      page.classList.add("hidden");
    });

    document.getElementById(section)?.classList.remove("hidden");

    document.querySelectorAll(".nav-button").forEach(nav => {
      nav.classList.remove("active");
    });

    button.classList.add("active");

    const title = button.textContent.trim();
    document.getElementById("page-title").textContent = title;
  });
});

// Format dates
function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString();
}

// Display empty state
function emptyTable(message) {
  return `<p class="muted">${escapeHTML(message)}</p>`;
}

// Render customer records
function renderCustomers(rows) {
  const container = document.getElementById("customers-table");

  if (!rows.length) {
    container.innerHTML = emptyTable("No customer records found.");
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

// Render request records
function renderRequests(tableName, containerId, rows, columns) {
  const container = document.getElementById(containerId);

  if (!rows.length) {
    container.innerHTML = emptyTable("No records found.");
    return;
  }

  const headings = columns.map(column =>
    `<th>${escapeHTML(column.label)}</th>`
  ).join("");

  container.innerHTML = `
    <table>
      <thead>
        <tr>
          ${headings}
          <th>Status</th>
          <th>Created</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map(row => {
          const cells = columns.map(column =>
            `<td>${escapeHTML(row[column.key] ?? "—")}</td>`
          ).join("");

          const options = allowedStatuses[tableName]
            .filter(status => status !== row.status);

          const actions = options.map(status => `
            <button
              class="action ${status === "rejected" ? "reject" : ""}"
              data-table="${tableName}"
              data-id="${escapeHTML(row.id)}"
              data-status="${status}"
            >
              ${status.replace("_", " ")}
            </button>
          `).join("");

          return `
            <tr>
              ${cells}
              <td>${escapeHTML(row.status)}</td>
              <td>${escapeHTML(formatDate(row.created_at))}</td>
              <td>${actions || "No actions"}</td>
            </tr>
          `;
        }).join("")}
      </tbody>
    </table>
  `;
}

// Load database records
async function loadDashboard() {
  showDashboardMessage("Loading database records...");

  try {
    const [
      customers,
      deposits,
      withdrawals,
      transfers,
      support
    ] = await Promise.all([
      client.from("customer_profiles").select("*").order("created_at", { ascending: false }),
      client.from("deposit_requests").select("*").order("created_at", { ascending: false }),
      client.from("withdrawal_requests").select("*").order("created_at", { ascending: false }),
      client.from("transfer_requests").select("*").order("created_at", { ascending: false }),
      client.from("support_messages").select("*").order("created_at", { ascending: false })
    ]);

    const results = [
      customers, deposits, withdrawals, transfers, support
    ];

    const failed = results.find(result => result.error);

    if (failed) throw failed.error;

    const customerRows = customers.data || [];
    const depositRows = deposits.data || [];
    const withdrawalRows = withdrawals.data || [];
    const transferRows = transfers.data || [];
    const supportRows = support.data || [];

    // Real database counts
    document.getElementById("customer-count").textContent = customerRows.length;
    document.getElementById("deposit-count").textContent = depositRows.length;
    document.getElementById("withdrawal-count").textContent = withdrawalRows.length;
    document.getElementById("transfer-count").textContent = transferRows.length;

    document.getElementById("support-count").textContent =
      supportRows.filter(row => row.status === "open").length;

    // Customer records
    renderCustomers(customerRows);

    // Deposit requests
    renderRequests("deposit_requests", "deposits-table", depositRows, [
      { key: "user_id", label: "Customer ID" },
      { key: "amount", label: "Amount" },
      { key: "currency", label: "Currency" },
      { key: "reference", label: "Reference" }
    ]);

    // Withdrawal requests
    renderRequests("withdrawal_requests", "withdrawals-table", withdrawalRows, [
      { key: "user_id", label: "Customer ID" },
      { key: "amount", label: "Amount" },
      { key: "currency", label: "Currency" },
      { key: "reference", label: "Reference" }
    ]);

    // Transfer requests
    renderRequests("transfer_requests", "transfers-table", transferRows, [
      { key: "sender_id", label: "Sender ID" },
      { key: "recipient_reference", label: "Recipient reference" },
      { key: "amount", label: "Amount" },
      { key: "currency", label: "Currency" }
    ]);

    // Support messages
    renderRequests("support_messages", "support-table", supportRows, [
      { key: "user_id", label: "Customer ID" },
      { key: "message", label: "Message" }
    ]);

    showDashboardMessage(
      "Dashboard updated successfully. Records shown are from your database."
    );

  } catch (error) {
    console.error("Dashboard loading error:", error);

    showDashboardMessage(
      "Unable to load records: " + error.message
    );
  }
}

// Handle request status updates
document.addEventListener("click", async event => {
  const button = event.target.closest("button[data-table]");

  if (!button) return;

  const table = button.dataset.table;
  const id = button.dataset.id;
  const status = button.dataset.status;

  if (!allowedStatuses[table]?.includes(status)) {
    showDashboardMessage("Invalid status action.");
    return;
  }

  const confirmation = confirm(
    `Change this record's status to "${status.replace("_", " ")}"? This will update its database record only; no money will move.`
  );

  if (!confirmation) return;

  button.disabled = true;
  showDashboardMessage("Updating request...");

  try {
    const { data, error } = await client
      .from(table)
      .update({ status })
      .eq("id", id)
      .select("id");

    if (error) throw error;

    if (!data || data.length === 0) {
      throw new Error("No record was updated. Check its permissions.");
    }

    showDashboardMessage("Request status updated.");
    await loadDashboard();

  } catch (error) {
    console.error("Request update error:", error);
    showDashboardMessage(
      "Update failed: " + error.message
    );
    button.disabled = false;
  }
});

// Check existing login when page opens
verifyOwner();
