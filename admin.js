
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
const form = document.getElementById("admin-login");
const message = document.getElementById("admin-message");
const loginButton = document.getElementById("login-button");
const panel = document.getElementById("admin-panel");
const account = document.getElementById("admin-account");
const logoutButton = document.getElementById("logout-button");

// Display messages
function showMessage(text) {
  if (message) {
    message.textContent = text;
  }
}

// Show login screen
function showLogin() {
  if (form) form.style.display = "block";
  if (panel) panel.style.display = "none";
}

// Show owner dashboard
function showOwnerPanel(user) {
  if (form) form.style.display = "none";
  if (panel) panel.style.display = "block";

  if (account) {
    account.textContent = user.email || "Owner account";
  }

  showMessage("Owner access verified.");
}

// Verify authorised owner
async function verifyOwner() {
  try {
    const {
      data: sessionData,
      error: sessionError
    } = await client.auth.getSession();

    if (sessionError) {
      throw sessionError;
    }

    const user = sessionData?.session?.user;

    if (!user) {
      showLogin();
      return false;
    }

    // Check owner account ID
    if (user.id !== OWNER_USER_ID) {
      await client.auth.signOut();
      showLogin();
      showMessage(
        "Access denied. This account is not authorised."
      );
      return false;
    }

    // Check administrator permission in the database
    const {
      data,
      error
    } = await client.rpc("is_vantiq_admin");

    if (error) {
      throw error;
    }

    if (data !== true) {
      await client.auth.signOut();
      showLogin();
      showMessage(
        "Administrator permission could not be verified."
      );
      return false;
    }

    showOwnerPanel(user);
    return true;

  } catch (error) {
    console.error("VANTIQ owner verification error:", error);

    showLogin();

    showMessage(
      "Verification error: " +
      (error.message || "Unknown error")
    );

    return false;
  }
}

// Owner login
if (form) {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (loginButton) {
      loginButton.disabled = true;
    }

    showMessage("Connecting to VANTIQ security services...");

    const email =
      document.getElementById("email").value.trim();

    const password =
      document.getElementById("password").value;

    try {
      const {
        data,
        error
      } = await client.auth.signInWithPassword({
        email,
        password
      });

      if (error) {
        throw error;
      }

      if (!data.user) {
        throw new Error("No user account was returned.");
      }

      const verified = await verifyOwner();

      if (!verified) {
        return;
      }

    } catch (error) {
      console.error("VANTIQ login error:", error);

      showLogin();

      showMessage(
        "Login error: " +
        (error.message || "Unknown error")
      );

    } finally {
      if (loginButton) {
        loginButton.disabled = false;
      }
    }
  });
}

// Owner logout
if (logoutButton) {
  logoutButton.addEventListener("click", async () => {
    logoutButton.disabled = true;

    try {
      const { error } = await client.auth.signOut();

      if (error) {
        throw error;
      }

      showLogin();
      showMessage("You have signed out.");

    } catch (error) {
      console.error("VANTIQ logout error:", error);

      showMessage(
        "Logout error: " +
        (error.message || "Unknown error")
      );

    } finally {
      logoutButton.disabled = false;
    }
  });
}

// Watch authentication changes
client.auth.onAuthStateChange((event) => {
  if (event === "SIGNED_OUT") {
    showLogin();
  }
});

// Check existing session when page opens
verifyOwner();
