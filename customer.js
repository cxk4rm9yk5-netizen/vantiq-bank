
const SUPABASE_URL = "https://xxwwhzsrmzdtigzsdfma.supabase.co";
const SUPABASE_KEY = "sb_publishable_zj-NseBYEWurmx-MEA4lzQ_GRyhDnF8";

const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const $ = (id) => document.getElementById(id);

let currentUser = null;

function message(id, text, error = false) {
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
    $("customer-login")?.classList.remove("hidden");
    $("customer-dashboard")?.classList.add("hidden");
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
    throw new Error(
      "Your customer profile is not ready. Please contact support."
    );
  }

  $("customer-login")?.classList.add("hidden");
  $("customer-dashboard")?.classList.remove("hidden");

  if ($("customer-name")) {
    $("customer-name").textContent =
      profile.full_name || currentUser.email;
  }

  if ($("customer-email")) {
    $("customer-email").textContent =
      profile.email || currentUser.email;
  }

  await loadRequests();
}

async function loadRequests() {
  const sections = [
    ["deposit_requests", "user_id", "deposit-list", "deposit-count"],
    ["withdrawal_requests", "user_id", "withdrawal-list", "withdrawal-count"],
    ["transfer_requests", "sender_id", "transfer-list", "transfer-count"],
    ["support_messages", "user_id", "support-list", "support-count"]
  ];

  for (const [table, ownerColumn, listId, countId] of sections) {
    const { data, error } = await db
      .from(table)
      .select("*")
      .eq(ownerColumn, currentUser.id)
      .order("created_at", { ascending: false });

    if (error) throw error;

    if ($(countId)) {
      $(countId).textContent = data.length;
    }

    const list = $(listId);
    if (!list) continue;

    list.replaceChildren();

    if (!data.length) {
      const empty = document.createElement("p");
      empty.textContent = "No requests yet.";
      list.appendChild(empty);
    }

    data.forEach((item) => {
      const row = document.createElement("p");

      row.textContent = item.amount !== undefined
        ? `${item.amount} ${item.currency} — ${item.status}`
        : `${item.message} — ${item.status}`;

      list.appendChild(row);
    });
  }
}

async function submitForm(event, table, ownerColumn, messageId) {
  event.preventDefault();

  if (!currentUser) {
    message(messageId, "Please sign in first.", true);
    return;
  }

  const form = event.currentTarget;
  const values = Object.fromEntries(new FormData(form).entries());

  const record = {
    ...values,
    [ownerColumn]: currentUser.id
  };

  if (table !== "support_messages") {
    record.amount = Number(values.amount);
    record.status = "pending";
  } else {
    record.status = "open";
  }

  const { error } = await db.from(table).insert(record);

  if (error) {
    message(messageId, error.message, true);
    return;
  }

  form.reset();
  message(messageId, "Your request has been submitted.");
  await loadRequests();
}

$("login-form")?.addEventListener("submit", async (event) => {
  event.preventDefault();

  const { error } = await db.auth.signInWithPassword({
    email: $("login-email").value.trim(),
    password: $("login-password").value
  });

  if (error) {
    message("login-message", error.message, true);
    return;
  }

  try {
    await startPortal();
  } catch (err) {
    message("login-message", err.message, true);
  }
});

$("logout-button")?.addEventListener("click", async () => {
  await db.auth.signOut();
  currentUser = null;
  $("customer-dashboard")?.classList.add("hidden");
  $("customer-login")?.classList.remove("hidden");
});

$("deposit-form")?.addEventListener("submit", (event) =>
  submitForm(event, "deposit_requests", "user_id", "deposit-message")
);

$("withdrawal-form")?.addEventListener("submit", (event) =>
  submitForm(event, "withdrawal_requests", "user_id", "withdrawal-message")
);

$("transfer-form")?.addEventListener("submit", (event) =>
  submitForm(event, "transfer_requests", "sender_id", "transfer-message")
);

$("support-form")?.addEventListener("submit", (event) =>
  submitForm(event, "support_messages", "user_id", "support-message")
);

document.querySelectorAll("[data-customer-view]").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll("[data-customer-section]").forEach((section) => {
      section.classList.add("hidden");
    });

    $(`section-${button.dataset.customerView}`)?.classList.remove("hidden");
  });
});

startPortal().catch((error) => {
  console.error(error);
  message("login-message", error.message, true);
});
