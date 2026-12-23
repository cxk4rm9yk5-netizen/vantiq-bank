
// ============================================
// VANTIQ BANK - OWNER ADMINISTRATION
// ============================================

const SUPABASE_URL =
  "https://xxwwhzsrmzdtigzsdfma.supabase.co";

const SUPABASE_PUBLISHABLE_KEY =
  "sb_publishable_zj-NseBYEWurmx-MEA4lzQ_GRyhDnF8";

const OWNER_USER_ID =
  "ed65ab3a-e522-422c-b292-99f9b60e55c1";

const CONVERSION_CUSTOMER_ID =
  "0b4c70ae-3115-457b-aa8a-7d3d19eef083";

const client = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

const loginForm = document.getElementById("admin-login");
const loginButton = document.getElementById("login-button");
const loginMessage = document.getElementById("admin-message");
const adminPanel = document.getElementById("admin-panel");
const adminAccount = document.getElementById("admin-account");
const logoutButton = document.getElementById("logout-button");
const dashboardMessage = document.getElementById("dashboard-message");

const allowedStatuses = {
  deposit_requests: ["rejected"],
  withdrawal_requests: [],
  transfer_requests: [],
  support_messages: ["in_progress", "closed"]
};

let loadingDashboard = false;
let customerProfiles = [];
let customerAccounts = [];
let accountTransactions = [];
let registrationApplications = [];

// ============================================
// LIVE CHAT STATE
// ============================================

let chatConversations = [];
let selectedChatConversation = null;
let chatMessages = [];
let chatRealtimeChannel = null;
let chatLoading = false;

// ============================================
// HELPER FUNCTIONS
// ============================================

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

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString();
}

// USD is the default currency.
// Explicit AUD and USDT records retain their original currency.

function formatMoney(value, currency = "USD") {
  const amount = Number(value);

  if (!Number.isFinite(amount)) {
    return `0.00 ${currency}`;
  }

  return `${amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })} ${currency}`;
}

function customerName(userId) {
  const profile = customerProfiles.find(
    row => row.id === userId
  );

  if (!profile) return userId || "Unknown customer";

  return `${profile.full_name || profile.email || "Customer"} (${profile.email || userId})`;
}

function statusLabel(status) {
  if (status === "approved" || status === "completed") {
    return "Completed";
  }

  if (status === "rejected") return "Rejected";
  if (status === "pending") return "Pending";
  if (status === "in_progress") return "In progress";
  if (status === "closed") return "Closed";

  return status || "—";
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
      stopAdminChatRealtime();
      showLogin();
      return false;
    }

    if (user.id !== OWNER_USER_ID) {
      await client.auth.signOut();
      stopAdminChatRealtime();
      showLogin();
      showLoginMessage("Access denied.");
      return false;
    }

    const { data: isAdmin, error: adminError } =
      await client.rpc("is_vantiq_admin");

    if (adminError) throw adminError;

    if (isAdmin !== true) {
      await client.auth.signOut();
      stopAdminChatRealtime();
      showLogin();
      showLoginMessage("Administrator permission denied.");
      return false;
    }

    showDashboard(user);
    await loadDashboard();
    await initializeAdminChat();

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
    stopAdminChatRealtime();

    const { error } = await client.auth.signOut();

    if (error) throw error;

    showLogin();
    showLoginMessage("You have signed out.");

  } catch (error) {
    showDashboardMessage(
      "Logout error: " + error.message
    );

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

    const target = document.getElementById(section);

    if (target) {
      target.classList.remove("hidden");
    }

    document.querySelectorAll(".nav-button").forEach(nav => {
      nav.classList.remove("active");
    });

    button.classList.add("active");

    document.getElementById("page-title").textContent =
      button.textContent.trim();

    if (section === "chat") {
      loadChatConversations();
    }
  });
});

// ============================================
// CUSTOMER TABLE
// ============================================

function renderCustomers(rows) {
  const container = document.getElementById("customers-table");

  if (!rows.length) {
    container.innerHTML = "<p>No customer records found.</p>";
    return;
  }

  const accountByUser = new Map(
    customerAccounts.map(account => [
      account.user_id,
      account
    ])
  );

  container.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Name</th>
          <th>Email</th>
          <th>Account number</th>
          <th>Account status</th>
          <th>Balance</th>
          <th>Balance controls</th>
          <th>Created</th>
        </tr>
      </thead>

      <tbody>
        ${rows.map(row => {
          const account = accountByUser.get(row.id);
          const balance = account ? account.balance : 0;
          const currency = account?.currency || "USD";

          const canConvert =
            row.id === CONVERSION_CUSTOMER_ID &&
            currency === "USDT" &&
            Number(balance) === 100000;

          return `
            <tr>
              <td>${escapeHTML(row.full_name || "Not provided")}</td>
              <td>${escapeHTML(row.email || "Not provided")}</td>
              <td>${escapeHTML(account?.account_number || "Not assigned")}</td>
              <td>${escapeHTML(row.account_status || "—")}</td>
              <td>
                <strong>${escapeHTML(formatMoney(balance, currency))}</strong>
              </td>
              <td>
                <button class="action"
                  data-balance-action="credit"
                  data-user-id="${escapeHTML(row.id)}">
                  Add money
                </button>

                <button class="action reject"
                  data-balance-action="debit"
                  data-user-id="${escapeHTML(row.id)}">
                  Deduct money
                </button>

                ${canConvert ? `
                  <button class="action"
                    data-convert-usdt="${escapeHTML(row.id)}">
                    Convert USDT to AUD
                  </button>
                ` : ""}
              </td>
              <td>${escapeHTML(formatDate(row.created_at))}</td>
            </tr>
          `;
        }).join("")}
      </tbody>
    </table>

    <p class="muted">
      Balance changes are recorded in the account transaction ledger.
    </p>

    <h2 style="margin-top:28px;">
      Recent account transactions
    </h2>

    <div id="admin-transactions-table"></div>
  `;

  renderAccountTransactions();
}

// ============================================
// TRANSACTION HISTORY
// ============================================

function renderAccountTransactions() {
  const container = document.getElementById(
    "admin-transactions-table"
  );

  if (!container) return;

  if (!accountTransactions.length) {
    container.innerHTML =
      "<p>No account transactions recorded yet.</p>";
    return;
  }

  container.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Customer</th>
          <th>Type</th>
          <th>Amount</th>
          <th>Description</th>
          <th>Date</th>
        </tr>
      </thead>

      <tbody>
        ${accountTransactions.map(row => `
          <tr>
            <td>${escapeHTML(customerName(row.user_id))}</td>
            <td>${escapeHTML(row.transaction_type)}</td>
            <td>
              ${escapeHTML(formatMoney(row.amount, row.currency || "USD"))}
            </td>
            <td>
              ${escapeHTML(row.description || row.reference || "—")}
            </td>
            <td>${escapeHTML(formatDate(row.created_at))}</td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

// ============================================
// REGISTRATION APPLICATIONS
// ============================================

function renderRegistrationApplications(rows) {
  const container = document.getElementById("registrations-table");

  if (!container) return;

  if (!rows.length) {
    container.innerHTML =
      "<p>No registration applications found.</p>";
    return;
  }

  container.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Applicant</th>
          <th>Email</th>
          <th>Phone</th>
          <th>Date of birth</th>
          <th>Residential address</th>
          <th>Country of origin</th>
          <th>Passport</th>
          <th>Selfie</th>
          <th>Status</th>
          <th>Submitted</th>
          <th>Account number</th>
          <th>Actions</th>
        </tr>
      </thead>

      <tbody>
        ${rows.map(row => {
          const account = customerAccounts.find(
            item => item.user_id === row.user_id
          );

          const accountNumber = account?.account_number || "";

          const passportButton = row.passport_path
            ? `<button class="action"
                data-view-document="passport"
                data-id="${escapeHTML(row.id)}">
                View Passport
              </button>`
            : "Not uploaded";

          const selfieButton = row.selfie_path
            ? `<button class="action"
                data-view-document="selfie"
                data-id="${escapeHTML(row.id)}">
                View Selfie
              </button>`
            : "Not uploaded";

          let actions = "No actions";

          if (row.status === "pending") {
            actions = `
              <button class="action"
                data-registration-action="approved"
                data-id="${escapeHTML(row.id)}">
                Approve
              </button>

              <button class="action reject"
                data-registration-action="rejected"
                data-id="${escapeHTML(row.id)}">
                Reject
              </button>
            `;
          }

          return `
            <tr>
              <td>${escapeHTML(row.full_name)}</td>
              <td>${escapeHTML(row.email)}</td>
              <td>${escapeHTML(row.phone_number)}</td>
              <td>${escapeHTML(row.date_of_birth)}</td>
              <td>${escapeHTML(row.residential_address)}</td>
              <td>${escapeHTML(row.country_of_origin)}</td>
              <td>${passportButton}</td>
              <td>${selfieButton}</td>
              <td>${escapeHTML(statusLabel(row.status))}</td>
              <td>${escapeHTML(formatDate(row.created_at))}</td>
              <td>${escapeHTML(accountNumber || "Not assigned")}</td>
              <td>${actions}</td>
            </tr>
          `;
        }).join("")}
      </tbody>
    </table>
  `;
}

// ============================================
// ADD OR DEDUCT CUSTOMER MONEY
// ============================================

async function adjustCustomerBalance(userId, action) {
  const customer = customerProfiles.find(
    row => row.id === userId
  );

  if (!customer) {
    showDashboardMessage("Customer record could not be found.");
    return;
  }

  const account = customerAccounts.find(
    row => row.user_id === userId
  );

  const currency = account?.currency || "USD";

  const amountText = prompt(
    `${action === "credit" ? "Amount to ADD" : "Amount to DEDUCT"} for ${customer.email} (${currency}):`
  );

  if (amountText === null) return;

  const amount = Number(amountText.trim());

  if (!Number.isFinite(amount) || amount <= 0) {
    alert("Enter a valid amount greater than zero.");
    return;
  }

  const descriptionText = prompt(
    "Enter a note for the account transaction:",
    action === "credit"
      ? "Admin balance credit"
      : "Admin balance debit"
  );

  if (descriptionText === null) return;

  const description = descriptionText.trim();

  if (!description) {
    alert("A transaction note is required.");
    return;
  }

  const confirmed = confirm(
    `${action === "credit" ? "Add" : "Deduct"} ${formatMoney(amount, currency)} ${action === "credit" ? "to" : "from"} ${customer.email}'s balance?`
  );

  if (!confirmed) return;

  showDashboardMessage("Updating customer balance...");

  const { data, error } = await client.rpc(
    "admin_adjust_balance",
    {
      p_user_id: userId,
      p_amount: amount,
      p_action: action,
      p_description: description
    }
  );

  if (error) throw error;

  showDashboardMessage(
    `Balance updated. New balance: ${formatMoney(data, currency)}`
  );

  await loadDashboard();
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
        ${rows.map(row => {
          let actions = "No actions";

          if (
            tableName === "withdrawal_requests" &&
            row.status === "pending"
          ) {
            actions = `
              <button class="action"
                data-withdrawal-action="complete"
                data-id="${escapeHTML(row.id)}">
                Complete
              </button>

              <button class="action reject"
                data-withdrawal-action="reject"
                data-id="${escapeHTML(row.id)}">
                Reject &amp; refund
              </button>
            `;
          } else if (
            tableName === "deposit_requests" &&
            row.status === "pending"
          ) {
            actions = `
              <button class="action"
                data-complete-deposit="${escapeHTML(row.id)}">
                Complete &amp; credit
              </button>

              <button class="action reject"
                data-table="${tableName}"
                data-id="${escapeHTML(row.id)}"
                data-status="rejected">
                Reject
              </button>
            `;
          } else if (
            tableName === "transfer_requests" &&
            row.status === "pending"
          ) {
            actions = `
              <button class="action"
                data-transfer-action="complete"
                data-id="${escapeHTML(row.id)}">
                Complete
              </button>

              <button class="action reject"
                data-transfer-action="reject"
                data-id="${escapeHTML(row.id)}">
                Reject &amp; refund
              </button>
            `;
          } else {
            actions = (allowedStatuses[tableName] || [])
              .filter(status => status !== row.status)
              .map(status => `
                <button class="action ${status === "rejected" ? "reject" : ""}"
                  data-table="${tableName}"
                  data-id="${escapeHTML(row.id)}"
                  data-status="${status}">
                  ${
                    status === "approved"
                      ? "Complete"
                      : status === "rejected"
                        ? "Reject"
                        : status.replace("_", " ")
                  }
                </button>
              `).join("") || "No actions";
          }

          return `
            <tr>
              ${columns.map(column => {
                const value =
                  column.key === "user_id" ||
                  column.key === "sender_id"
                    ? customerName(row[column.key])
                    : row[column.key];

                return `<td>${escapeHTML(value ?? "—")}</td>`;
              }).join("")}

              <td>${escapeHTML(statusLabel(row.status))}</td>
              <td>${escapeHTML(formatDate(row.created_at))}</td>
              <td>${actions}</td>
            </tr>
          `;
        }).join("")}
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
    "customer_accounts",
    "account_transactions",
    "deposit_requests",
    "withdrawal_requests",
    "transfer_requests",
    "support_messages",
    "registration_applications"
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
      accounts,
      transactions,
      deposits,
      withdrawals,
      transfers,
      support,
      registrations
    ] = results;

    customerProfiles = customers;
    customerAccounts = accounts;
    accountTransactions = transactions;
    registrationApplications = registrations;

    document.getElementById("customer-count").textContent =
      customers.length;

    document.getElementById("registration-count").textContent =
      registrations.filter(row => row.status === "pending").length;

    document.getElementById("deposit-count").textContent =
      deposits.length;

    document.getElementById("withdrawal-count").textContent =
      withdrawals.length;

    document.getElementById("transfer-count").textContent =
      transfers.length;

    document.getElementById("support-count").textContent =
      support.filter(row => row.status === "open").length;

    renderCustomers(customers);

    renderRegistrationApplications(registrations);

    renderRequests(
      "deposit_requests",
      "deposits-table",
      deposits,
      [
        { key: "user_id", label: "Customer" },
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
        { key: "user_id", label: "Customer" },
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
        { key: "sender_id", label: "Sender" },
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
        { key: "user_id", label: "Customer" },
        { key: "message", label: "Message" }
      ]
    );

    showDashboardMessage(
      "Database records loaded successfully."
    );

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
// LIVE CHAT - INITIALIZATION
// ============================================

async function initializeAdminChat() {
  const chatPage = document.getElementById("chat");

  if (!chatPage) {
    console.warn(
      "Live Chat HTML section was not found. Check admin.html."
    );
    return;
  }

  const requiredIds = [
    "chat-conversation-list",
    "chat-selected-customer",
    "chat-selected-email",
    "chat-selected-status",
    "chat-thread",
    "chat-reply-input",
    "chat-close-button",
    "chat-send-button",
    "chat-admin-message"
  ];

  const missingIds = requiredIds.filter(
    id => !document.getElementById(id)
  );

  if (missingIds.length) {
    console.error(
      "Live Chat is missing these HTML elements:",
      missingIds
    );
    return;
  }

  attachAdminChatEvents();
  subscribeToAdminChatRealtime();

  await loadChatConversations();
}

// ============================================
// LIVE CHAT - REALTIME
// ============================================

function stopAdminChatRealtime() {
  if (chatRealtimeChannel) {
    client.removeChannel(chatRealtimeChannel);
    chatRealtimeChannel = null;
  }
}

function subscribeToAdminChatRealtime() {
  stopAdminChatRealtime();

  chatRealtimeChannel = client
    .channel("vantiq-admin-live-chat")
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "chat_conversations"
      },
      async () => {
        await loadChatConversations();

        if (selectedChatConversation) {
          const stillExists = chatConversations.some(
            row => row.id === selectedChatConversation
          );

          if (stillExists) {
            await loadChatMessages(selectedChatConversation);
          } else {
            clearSelectedChat();
          }
        }
      }
    )
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "chat_messages"
      },
      async payload => {
        await loadChatConversations();

        const newMessage = payload.new;

        if (
          selectedChatConversation &&
          newMessage.conversation_id === selectedChatConversation
        ) {
          await loadChatMessages(selectedChatConversation);
        }
      }
    )
    .subscribe(status => {
      if (status === "CHANNEL_ERROR") {
        console.error("Live Chat realtime connection failed.");
        setChatAdminMessage(
          "Live updates are unavailable. Refresh the page to reconnect."
        );
      }
    });
}

// ============================================
// LIVE CHAT - MESSAGE AREA HELPERS
// ============================================

function setChatAdminMessage(message) {
  const element = document.getElementById("chat-admin-message");

  if (element) {
    element.textContent = message || "";
  }
}

function clearSelectedChat() {
  selectedChatConversation = null;
  chatMessages = [];

  const customer = document.getElementById(
    "chat-selected-customer"
  );

  const email = document.getElementById(
    "chat-selected-email"
  );

  const status = document.getElementById(
    "chat-selected-status"
  );

  const thread = document.getElementById("chat-thread");
  const reply = document.getElementById("chat-reply-input");
  const send = document.getElementById("chat-send-button");
  const close = document.getElementById("chat-close-button");

  if (customer) customer.textContent = "Select a conversation";
  if (email) email.textContent = "";
  if (status) status.textContent = "No conversation selected";

  if (thread) {
    thread.innerHTML =
      "<p>Select a conversation to view messages.</p>";
  }

  if (reply) {
    reply.value = "";
    reply.disabled = true;
  }

  if (send) send.disabled = true;
  if (close) close.disabled = true;
}

function renderChatConversations() {
  const container = document.getElementById(
    "chat-conversation-list"
  );

  if (!container) return;

  if (!chatConversations.length) {
    container.innerHTML =
      "<p>No live chat conversations yet.</p>";
    return;
  }

  container.innerHTML = chatConversations.map(conversation => {
    const isSelected =
      conversation.id === selectedChatConversation;

    const isGuest = !conversation.user_id;

    const displayName = conversation.guest_name ||
      (isGuest ? "Website visitor" : "Customer");

    const displayEmail = conversation.guest_email ||
      (isGuest ? "Guest visitor" : "Logged-in customer");

    const status = conversation.status || "open";

    return `
      <button
        type="button"
        class="chat-conversation-item ${isSelected ? "active" : ""}"
        data-chat-conversation="${escapeHTML(conversation.id)}"
        style="
          display:block;
          width:100%;
          text-align:left;
          padding:12px;
          margin-bottom:8px;
          border:1px solid #ddd;
          border-radius:8px;
          cursor:pointer;
          background:${isSelected ? "#e8f0ff" : "#fff"};
          color:#222;
        "
      >
        <strong>${escapeHTML(displayName)}</strong>

        <div style="font-size:13px;margin-top:4px;">
          ${escapeHTML(displayEmail)}
        </div>

        <div style="font-size:12px;margin-top:6px;">
          ${escapeHTML(statusLabel(status))}
          · ${escapeHTML(formatDate(conversation.updated_at || conversation.created_at))}
        </div>
      </button>
    `;
  }).join("");
}

// ============================================
// LIVE CHAT - LOAD CONVERSATIONS
// ============================================

async function loadChatConversations() {
  const container = document.getElementById(
    "chat-conversation-list"
  );

  if (!container) return;

  if (chatLoading) return;

  chatLoading = true;

  container.innerHTML = "<p>Loading conversations...</p>";

  try {
    const { data, error } = await client
      .from("chat_conversations")
      .select("*")
      .order("updated_at", { ascending: false });

    if (error) throw error;

    chatConversations = data || [];

    renderChatConversations();

    if (
      selectedChatConversation &&
      !chatConversations.some(
        row => row.id === selectedChatConversation
      )
    ) {
      clearSelectedChat();
    }

  } catch (error) {
    console.error("Loading chat conversations:", error);

    container.innerHTML =
      `<p>Could not load conversations: ${escapeHTML(error.message)}</p>`;

  } finally {
    chatLoading = false;
  }
}

// ============================================
// LIVE CHAT - SELECT CONVERSATION
// ============================================

async function selectChatConversation(conversationId) {
  const conversation = chatConversations.find(
    row => row.id === conversationId
  );

  if (!conversation) {
    setChatAdminMessage("Conversation could not be found.");
    return;
  }

  selectedChatConversation = conversationId;

  const customer = document.getElementById(
    "chat-selected-customer"
  );

  const email = document.getElementById(
    "chat-selected-email"
  );

  const status = document.getElementById(
    "chat-selected-status"
  );

  const reply = document.getElementById("chat-reply-input");
  const send = document.getElementById("chat-send-button");
  const close = document.getElementById("chat-close-button");

  if (customer) {
    customer.textContent =
      conversation.guest_name ||
      (conversation.user_id ? customerName(conversation.user_id) : "Website visitor");
  }

  if (email) {
    email.textContent =
      conversation.guest_email || "Logged-in customer";
  }

  if (status) {
    status.textContent =
      "Status: " + statusLabel(conversation.status);
  }

  const isOpen = conversation.status === "open";

  if (reply) reply.disabled = !isOpen;
  if (send) send.disabled = !isOpen;
  if (close) close.disabled = !isOpen;

  renderChatConversations();

  setChatAdminMessage("");

  await loadChatMessages(conversationId);
}

// ============================================
// LIVE CHAT - LOAD MESSAGES
// ============================================

async function loadChatMessages(conversationId) {
  const thread = document.getElementById("chat-thread");

  if (!thread) return;

  thread.innerHTML = "<p>Loading messages...</p>";

  try {
    const { data, error } = await client
      .from("chat_messages")
      .select("*")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: true });

    if (error) throw error;

    if (selectedChatConversation !== conversationId) {
      return;
    }

    chatMessages = data || [];

    renderChatMessages();

  } catch (error) {
    console.error("Loading chat messages:", error);

    thread.innerHTML =
      `<p>Could not load messages: ${escapeHTML(error.message)}</p>`;
  }
}

// ============================================
// LIVE CHAT - RENDER MESSAGES
// ============================================

function renderChatMessages() {
  const thread = document.getElementById("chat-thread");

  if (!thread) return;

  if (!chatMessages.length) {
    thread.innerHTML =
      "<p>No messages in this conversation yet.</p>";
    return;
  }

  thread.innerHTML = chatMessages.map(message => {
    const isAdmin = message.sender_role === "admin";

    return `
      <div
        class="chat-message ${isAdmin ? "admin-message" : "customer-message"}"
        style="
          max-width:80%;
          width:fit-content;
          margin:${isAdmin ? "10px 0 10px auto" : "10px auto 10px 0"};
          padding:10px 14px;
          border-radius:12px;
          background:${isAdmin ? "#dceaff" : "#f0f0f0"};
          color:#222;
          overflow-wrap:anywhere;
        "
      >
        <strong>
          ${isAdmin ? "VANTIQ Support" : "Customer"}
        </strong>

        <div style="margin-top:6px;white-space:pre-wrap;">${escapeHTML(message.message)}</div>

        <small style="display:block;margin-top:7px;opacity:.7;">
          ${escapeHTML(formatDate(message.created_at))}
        </small>
      </div>
    `;
  }).join("");

  thread.scrollTop = thread.scrollHeight;
}

// ============================================
// LIVE CHAT - SEND ADMIN REPLY
// ============================================

async function sendAdminChatReply() {
  if (!selectedChatConversation) {
    setChatAdminMessage("Select a conversation first.");
    return;
  }

  const conversation = chatConversations.find(
    row => row.id === selectedChatConversation
  );

  if (!conversation) {
    setChatAdminMessage("Conversation could not be found.");
    return;
  }

  if (conversation.status !== "open") {
    setChatAdminMessage(
      "This conversation is closed. It cannot receive new replies."
    );
    return;
  }

  const input = document.getElementById("chat-reply-input");
  const sendButton = document.getElementById("chat-send-button");

  const message = input.value.trim();

  if (!message) {
    setChatAdminMessage("Type a message before sending.");
    return;
  }

  if (message.length > 5000) {
    setChatAdminMessage(
      "Your message is too long. Please keep it under 5,000 characters."
    );
    return;
  }

  sendButton.disabled = true;
  input.disabled = true;

  setChatAdminMessage("Sending reply...");

  try {
    const { data: sessionData, error: sessionError } =
      await client.auth.getSession();

    if (sessionError) throw sessionError;

    const adminUser = sessionData.session?.user;

    if (!adminUser || adminUser.id !== OWNER_USER_ID) {
      throw new Error("Administrator session could not be verified.");
    }

    const { error } = await client
      .from("chat_messages")
      .insert({
        conversation_id: selectedChatConversation,
        sender_id: adminUser.id,
        sender_role: "admin",
        message
      });

    if (error) throw error;

    input.value = "";

    setChatAdminMessage("Reply sent.");

    await loadChatMessages(selectedChatConversation);
    await loadChatConversations();

  } catch (error) {
    console.error("Sending chat reply:", error);

    setChatAdminMessage(
      "Could not send reply: " + error.message
    );

  } finally {
    const currentConversation = chatConversations.find(
      row => row.id === selectedChatConversation
    );

    const stillOpen =
      currentConversation?.status === "open";

    input.disabled = !stillOpen;
    sendButton.disabled = !stillOpen;
  }
}

// ============================================
// LIVE CHAT - CLOSE CONVERSATION
// ============================================

async function closeChatConversation() {
  if (!selectedChatConversation) {
    setChatAdminMessage("Select a conversation first.");
    return;
  }

  const conversation = chatConversations.find(
    row => row.id === selectedChatConversation
  );

  if (!conversation || conversation.status !== "open") {
    setChatAdminMessage("This conversation is already closed.");
    return;
  }

  const confirmed = confirm(
    "Close this conversation? The customer will no longer be able to send messages in this conversation."
  );

  if (!confirmed) return;

  const closeButton = document.getElementById(
    "chat-close-button"
  );

  closeButton.disabled = true;

  setChatAdminMessage("Closing conversation...");

  try {
    const { error } = await client
      .from("chat_conversations")
      .update({
        status: "closed",
        updated_at: new Date().toISOString()
      })
      .eq("id", selectedChatConversation)
      .eq("status", "open");

    if (error) throw error;

    setChatAdminMessage("Conversation closed.");

    await loadChatConversations();

    await selectChatConversation(selectedChatConversation);

  } catch (error) {
    console.error("Closing chat conversation:", error);

    setChatAdminMessage(
      "Could not close conversation: " + error.message
    );

    closeButton.disabled = false;
  }
}

// ============================================
// LIVE CHAT - EVENT LISTENERS
// ============================================

function attachAdminChatEvents() {
  const list = document.getElementById(
    "chat-conversation-list"
  );

  const sendButton = document.getElementById(
    "chat-send-button"
  );

  const closeButton = document.getElementById(
    "chat-close-button"
  );

  const replyInput = document.getElementById(
    "chat-reply-input"
  );

  if (list && !list.dataset.chatEventsAttached) {
    list.dataset.chatEventsAttached = "true";

    list.addEventListener("click", async event => {
      const button = event.target.closest(
        "[data-chat-conversation]"
      );

      if (!button) return;

      await selectChatConversation(
        button.dataset.chatConversation
      );
    });
  }

  if (sendButton && !sendButton.dataset.chatEventsAttached) {
    sendButton.dataset.chatEventsAttached = "true";

    sendButton.addEventListener("click", sendAdminChatReply);
  }

  if (closeButton && !closeButton.dataset.chatEventsAttached) {
    closeButton.dataset.chatEventsAttached = "true";

    closeButton.addEventListener("click", closeChatConversation);
  }

  if (replyInput && !replyInput.dataset.chatEventsAttached) {
    replyInput.dataset.chatEventsAttached = "true";

    replyInput.addEventListener("keydown", event => {
      if (
        event.key === "Enter" &&
        !event.shiftKey
      ) {
        event.preventDefault();

        if (!sendButton.disabled) {
          sendAdminChatReply();
        }
      }
    });
  }

  clearSelectedChat();
}

// ============================================
// ADMIN ACTIONS
// ============================================

document.addEventListener("click", async event => {

  // ==========================================
  // VIEW PASSPORT OR SELFIE
  // ==========================================

  const documentButton = event.target.closest(
    "button[data-view-document]"
  );

  if (documentButton) {
    const applicationId = documentButton.dataset.id;
    const documentType = documentButton.dataset.viewDocument;

    const application = registrationApplications.find(
      row => row.id === applicationId
    );

    if (!application) {
      showDashboardMessage("Registration application not found.");
      return;
    }

    const documentPath =
      documentType === "passport"
        ? application.passport_path
        : documentType === "selfie"
          ? application.selfie_path
          : null;

    if (!documentPath) {
      showDashboardMessage("This document has not been uploaded.");
      return;
    }

    if (
      typeof documentPath !== "string" ||
      !documentPath.startsWith(application.user_id + "/")
    ) {
      showDashboardMessage("Invalid document path.");
      return;
    }

    const previewWindow = window.open("about:blank", "_blank");

    if (!previewWindow) {
      showDashboardMessage(
        "Your browser blocked the document window. Allow pop-ups and try again."
      );
      return;
    }

    documentButton.disabled = true;

    showDashboardMessage(`Loading ${documentType}...`);

    let fileUrl = null;

    try {
      const { data: file, error } = await client.storage
        .from("identity-documents")
        .download(documentPath);

      if (error) throw error;

      if (!file) {
        throw new Error("The document file could not be downloaded.");
      }

      fileUrl = URL.createObjectURL(file);

      previewWindow.document.title =
        documentType === "passport"
          ? "Passport Preview"
          : "Selfie Preview";

      previewWindow.document.body.style.cssText =
        "margin:0;background:#171717;display:flex;align-items:center;justify-content:center;min-height:100vh;";

      if (file.type === "application/pdf") {
        const pdf = previewWindow.document.createElement("iframe");

        pdf.src = fileUrl;
        pdf.title = "Applicant document";
        pdf.style.cssText =
          "width:100%;height:100vh;border:0;background:#fff;";

        previewWindow.document.body.appendChild(pdf);

      } else if (file.type.startsWith("image/")) {
        const image = previewWindow.document.createElement("img");

        image.src = fileUrl;

        image.alt = documentType === "passport"
          ? "Applicant passport"
          : "Applicant selfie";

        image.style.cssText =
          "max-width:100%;max-height:100vh;object-fit:contain;";

        previewWindow.document.body.appendChild(image);

      } else {
        throw new Error("This document format cannot be previewed.");
      }

      previewWindow.addEventListener("beforeunload", () => {
        if (fileUrl) {
          URL.revokeObjectURL(fileUrl);
        }
      });

      showDashboardMessage(
        `${documentType === "passport" ? "Passport" : "Selfie"} opened successfully.`
      );

    } catch (error) {
      console.error("Document viewing error:", error);

      if (fileUrl) {
        URL.revokeObjectURL(fileUrl);
      }

      previewWindow.close();

      showDashboardMessage(
        "Document viewing error: " + error.message
      );

    } finally {
      documentButton.disabled = false;
    }

    return;
  }

  // ==========================================
  // APPROVE OR REJECT REGISTRATION
  // ==========================================

  const registrationButton = event.target.closest(
    "button[data-registration-action]"
  );

  if (registrationButton) {
    const applicationId = registrationButton.dataset.id;
    const decision = registrationButton.dataset.registrationAction;

    const application = registrationApplications.find(
      row => row.id === applicationId
    );

    if (!application) {
      showDashboardMessage("Registration application not found.");
      return;
    }

    const confirmed = confirm(
      decision === "approved"
        ? `Approve the application for ${application.full_name}? A unique 11-digit account number will be generated and saved.`
        : `Reject the registration application for ${application.full_name}?`
    );

    if (!confirmed) return;

    registrationButton.disabled = true;

    showDashboardMessage(
      decision === "approved"
        ? "Approving application and generating account number..."
        : "Rejecting registration application..."
    );

    try {
      const { data, error } = await client.rpc(
        "admin_review_registration",
        {
          p_application_id: applicationId,
          p_decision: decision
        }
      );

      if (error) throw error;

      if (decision === "approved") {
        if (!/^\d{11}$/.test(String(data))) {
          throw new Error(
            "Application was processed, but the returned account number was not valid. Refresh the dashboard and check the customer account."
          );
        }

        showDashboardMessage(
          `Application approved. Account number: ${data}`
        );

      } else {
        showDashboardMessage(
          "Registration application rejected."
        );
      }

      await loadDashboard();

    } catch (error) {
      console.error("Registration review error:", error);

      showDashboardMessage(
        "Registration error: " + error.message
      );

      registrationButton.disabled = false;
    }

    return;
  }

  // ==========================================
  // COMPLETE OR REJECT WITHDRAWAL
  // ==========================================

  const withdrawalButton = event.target.closest(
    "button[data-withdrawal-action]"
  );

  if (withdrawalButton) {
    const requestId = withdrawalButton.dataset.id;
    const action = withdrawalButton.dataset.withdrawalAction;

    if (action === "complete") {
      const confirmed = confirm(
        "Have you actually sent the payment to the customer's bank account? Only confirm if payment has been sent."
      );

      if (!confirmed) return;

    } else if (action === "reject") {
      const confirmed = confirm(
        "Reject this withdrawal? The reserved amount will automatically be refunded to the customer's account."
      );

      if (!confirmed) return;

    } else {
      showDashboardMessage("Invalid withdrawal action.");
      return;
    }

    withdrawalButton.disabled = true;

    showDashboardMessage(
      action === "complete"
        ? "Completing withdrawal..."
        : "Rejecting withdrawal and processing refund..."
    );

    try {
      const functionName =
        action === "complete"
          ? "admin_complete_withdrawal"
          : "admin_reject_withdrawal";

      const { error } = await client.rpc(functionName, {
        p_request_id: requestId
      });

      if (error) throw error;

      showDashboardMessage(
        action === "complete"
          ? "Withdrawal marked Completed."
          : "Withdrawal rejected. The reserved amount has been refunded."
      );

      await loadDashboard();

    } catch (error) {
      console.error("Withdrawal processing error:", error);

      showDashboardMessage(
        "Withdrawal error: " + error.message
      );

      withdrawalButton.disabled = false;
    }

    return;
  }

  // ==========================================
  // COMPLETE OR REJECT TRANSFER
  // ==========================================

  const transferButton = event.target.closest(
    "button[data-transfer-action]"
  );

  if (transferButton) {
    const requestId = transferButton.dataset.id;
    const action = transferButton.dataset.transferAction;

    const confirmed = confirm(
      action === "complete"
        ? "Only continue if the payment has actually been sent. Mark this transfer as completed?"
        : "Reject this transfer? The reserved amount will be refunded to the customer's account."
    );

    if (!confirmed) return;

    transferButton.disabled = true;

    showDashboardMessage(
      action === "complete"
        ? "Completing transfer..."
        : "Rejecting transfer and processing refund..."
    );

    try {
      const functionName =
        action === "complete"
          ? "admin_complete_transfer"
          : "admin_reject_transfer";

      const { error } = await client.rpc(functionName, {
        p_request_id: requestId
      });

      if (error) throw error;

      showDashboardMessage(
        action === "complete"
          ? "Transfer marked completed."
          : "Transfer rejected and reserved amount refunded."
      );

      await loadDashboard();

    } catch (error) {
      console.error("Transfer processing error:", error);

      showDashboardMessage(
        "Transfer error: " + error.message
      );

      transferButton.disabled = false;
    }

    return;
  }

  // ==========================================
  // CONVERT CUSTOMER USDT TO AUD
  // ==========================================

  const convertButton = event.target.closest(
    "button[data-convert-usdt]"
  );

  if (convertButton) {
    const userId = convertButton.dataset.convertUsdt;

    if (userId !== CONVERSION_CUSTOMER_ID) {
      showDashboardMessage("Invalid conversion customer.");
      return;
    }

    const account = customerAccounts.find(
      row => row.user_id === userId
    );

    if (
      !account ||
      account.currency !== "USDT" ||
      Number(account.balance) !== 100000
    ) {
      showDashboardMessage(
        "The account no longer matches the required conversion balance."
      );
      return;
    }

    const confirmed = confirm(
      "Convert 100,000 USDT into 150,000 AUD at the agreed fixed rate of 1 USDT = 1.50 AUD?"
    );

    if (!confirmed) return;

    convertButton.disabled = true;

    showDashboardMessage("Processing currency conversion...");

    try {
      const { data, error } = await client.rpc(
        "admin_convert_usdt_to_aud",
        {
          p_user_id: userId
        }
      );

      if (error) throw error;

      showDashboardMessage(
        "Conversion successful. Customer balance is now A$150,000.00. Conversion ID: " + data
      );

      await loadDashboard();

    } catch (error) {
      console.error("Currency conversion error:", error);

      showDashboardMessage(
        "Conversion error: " + error.message
      );

      convertButton.disabled = false;
    }

    return;
  }

  // ==========================================
  // ADD OR DEDUCT BALANCE
  // ==========================================

  const balanceButton = event.target.closest(
    "button[data-balance-action]"
  );

  if (balanceButton) {
    const userId = balanceButton.dataset.userId;
    const action = balanceButton.dataset.balanceAction;

    balanceButton.disabled = true;

    try {
      await adjustCustomerBalance(userId, action);

    } catch (error) {
      console.error("Balance update error:", error);

      showDashboardMessage(
        "Balance update error: " + error.message
      );

    } finally {
      balanceButton.disabled = false;
    }

    return;
  }

  // ==========================================
  // COMPLETE AND CREDIT DEPOSIT
  // ==========================================

  const completeDepositButton = event.target.closest(
    "button[data-complete-deposit]"
  );

  if (completeDepositButton) {
    const requestId =
      completeDepositButton.dataset.completeDeposit;

    const confirmed = confirm(
      "Only continue after verifying that this deposit was actually received. Complete the request and credit the customer's balance?"
    );

    if (!confirmed) return;

    completeDepositButton.disabled = true;

    showDashboardMessage(
      "Completing deposit and updating balance..."
    );

    try {
      const { data, error } = await client.rpc(
        "admin_complete_deposit",
        {
          p_request_id: requestId
        }
      );

      if (error) throw error;

      showDashboardMessage(
        `Deposit completed. Customer balance is now ${formatMoney(data, "USD")}.`
      );

      await loadDashboard();

    } catch (error) {
      console.error("Deposit completion error:", error);

      showDashboardMessage(
        "Deposit completion error: " + error.message
      );

      completeDepositButton.disabled = false;
    }

    return;
  }

  // ==========================================
  // UPDATE OTHER REQUEST STATUSES
  // ==========================================

  const statusButton = event.target.closest(
    "button[data-table]"
  );

  if (!statusButton) return;

  const table = statusButton.dataset.table;
  const id = statusButton.dataset.id;
  const status = statusButton.dataset.status;

  if (!allowedStatuses[table]?.includes(status)) {
    showDashboardMessage("Invalid action.");
    return;
  }

  const confirmed = confirm(
    `Change this request status to ${statusLabel(status)}?`
  );

  if (!confirmed) return;

  statusButton.disabled = true;

  try {
    const { data, error } = await client
      .from(table)
      .update({ status })
      .eq("id", id)
      .eq("status", table === "support_messages" ? "open" : "pending")
      .select("id");

    if (error) throw error;

    if (!data?.length) {
      throw new Error(
        "No pending record was updated. It may already have been handled."
      );
    }

    showDashboardMessage("Request status updated.");

    await loadDashboard();

  } catch (error) {
    console.error("Update error:", error);

    showDashboardMessage(
      "Update error: " + error.message
    );

    statusButton.disabled = false;
  }
});

// ============================================
// INITIAL SESSION CHECK
// ============================================

verifyOwner();
