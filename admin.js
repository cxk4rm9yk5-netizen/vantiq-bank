
const SUPABASE_URL = "https://xxwwhzsrmzdtigzsdfma.supabase.co";

const SUPABASE_PUBLISHABLE_KEY =
  "sb_publishable_zj-NseBYEWurmx-MEA4lzQ_GRyhDnF8";

const OWNER_USER_ID =
  "ed65ab3a-e522-422c-b292-99f9b60e55c1";

const client = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

const form = document.getElementById("admin-login");
const message = document.getElementById("admin-message");
const loginButton = document.getElementById("login-button");
const panel = document.getElementById("admin-panel");
const account = document.getElementById("admin-account");
const logoutButton = document.getElementById("logout-button");

function showMessage(text) {
  message.textContent = text;
}

function showLogin() {
  form.style.display = "block";
  panel.style.display = "none";
}

async function verifyOwner() {
  const { data: sessionData, error: sessionError } =
    await client.auth.getSession();

  const user = sessionData?.session?.user;

  if (sessionError || !user) {
    showLogin();
    return false;
  }

  if (user.id !== OWNER_USER_ID) {
    await client.auth.signOut();
    showLogin();
    showMessage("Access denied. This account is not authorised.");
    return false;
  }

  const { data, error } = await client.rpc("is_vantiq_admin");

  if (error || data !== true) {
    await client.auth.signOut();
    showLogin();
    showMessage("Administrator permission could not be verified.");
    return false;
  }

  form.style.display = "none";
  panel.style.display = "block";
  account.textContent = user.email || "Owner account";
  showMessage("Owner access verified.");

  return true;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  loginButton.disabled = true;
  showMessage("Verifying your login...");

  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;

  try {
    const { error } = await client.auth.signInWithPassword({
      email,
      password
    });

    if (error) {
      showMessage("Sign-in failed. Check your login details.");
      return;
    }

    const verified = await verifyOwner();

    if (!verified) {
      showMessage("Your account does not have owner access.");
    }
  } catch (error) {
    showMessage("Unable to connect. Please try again.");
  } finally {
    loginButton.disabled = false;
  }
});

logoutButton.addEventListener("click", async () => {
  await client.auth.signOut();
  showLogin();
  showMessage("You have signed out.");
});

client.auth.onAuthStateChange((event, session) => {
  if (event === "SIGNED_OUT") {
    showLogin();
  }
});

verifyOwner().catch(() => {
  showLogin();
  showMessage("Unable to verify your administrator account.");
});
