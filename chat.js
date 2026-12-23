
// VANTIQ BANK - CUSTOMER LIVE CHAT

(() => {
  "use strict";

  const SUPABASE_URL = "https://xxwwhzsrmzdtigzsdfma.supabase.co";
  const SUPABASE_KEY = "sb_publishable_zj-NseBYEWurmx-MEA4lzQ_GRyhDnF8";

  let chatClient = window.vantiqChatClient || null;

  if (!chatClient) {
    if (!window.supabase) {
      console.error("Live Chat: Supabase library was not loaded.");
      return;
    }

    chatClient = window.supabase.createClient(
      SUPABASE_URL,
      SUPABASE_KEY,
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true
        }
      }
    );
  }

  let currentSession = null;
  let currentConversation = null;
  let realtimeChannel = null;
  let sendingMessage = false;
  let chatStarted = false;

  const chatState = {
    name: "",
    email: "",
    isGuest: false
  };

  function escapeChatHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[character]);
  }

  function addChatStyles() {
    if (document.getElementById("vantiq-chat-styles")) return;

    const style = document.createElement("style");
    style.id = "vantiq-chat-styles";

    style.textContent = `
      #vantiq-chat-button {
        position:fixed;
        right:22px;
        bottom:22px;
        z-index:99990;
        border:0;
        border-radius:50px;
        padding:15px 23px;
        background:#14213d;
        color:#fff;
        font-size:15px;
        font-weight:750;
        box-shadow:0 8px 28px rgba(0,0,0,.25);
        cursor:pointer;
      }

      #vantiq-chat-button:hover {
        background:#1c9b78;
      }

      #vantiq-chat-window {
        position:fixed;
        right:22px;
        bottom:85px;
        z-index:99991;
        width:min(380px,calc(100vw - 28px));
        height:min(540px,calc(100vh - 115px));
        background:#fff;
        border-radius:17px;
        box-shadow:0 12px 45px rgba(0,0,0,.24);
        display:none;
        flex-direction:column;
        overflow:hidden;
        font-family:Arial,sans-serif;
        color:#263247;
      }

      #vantiq-chat-window.vantiq-chat-visible {
        display:flex;
      }

      .vantiq-chat-header {
        background:#14213d;
        color:#fff;
        padding:17px;
        display:flex;
        justify-content:space-between;
        align-items:center;
      }

      .vantiq-chat-header h3 {
        margin:0;
        font-size:17px;
      }

      .vantiq-chat-header p {
        margin:5px 0 0;
        font-size:12px;
        opacity:.8;
      }

      #vantiq-chat-minimize {
        border:0;
        background:transparent;
        color:#fff;
        font-size:25px;
        cursor:pointer;
      }

      #vantiq-chat-content {
        display:flex;
        flex:1;
        min-height:0;
        flex-direction:column;
      }

      #vantiq-chat-messages {
        flex:1;
        overflow-y:auto;
        padding:15px;
        background:#f5f7fa;
      }

      .vantiq-chat-message {
        max-width:85%;
        padding:10px 12px;
        border-radius:13px;
        margin:8px 0;
        font-size:14px;
        line-height:1.45;
        overflow-wrap:anywhere;
        white-space:pre-wrap;
      }

      .vantiq-chat-message.customer {
        margin-left:auto;
        background:#dff5ed;
        color:#183b32;
      }

      .vantiq-chat-message.admin {
        margin-right:auto;
        background:#fff;
        color:#263247;
        border:1px solid #e5e9ef;
      }

      .vantiq-chat-time {
        display:block;
        margin-top:5px;
        font-size:10px;
        opacity:.65;
      }

      #vantiq-chat-form {
        display:flex;
        gap:8px;
        padding:12px;
        border-top:1px solid #e8ebef;
        background:#fff;
      }

      #vantiq-chat-input {
        flex:1;
        min-width:0;
        border:1px solid #d8dee8;
        border-radius:22px;
        padding:11px 14px;
        outline:none;
        font-size:14px;
      }

      #vantiq-chat-input:focus {
        border-color:#159b76;
      }

      #vantiq-chat-send {
        border:0;
        border-radius:22px;
        padding:0 17px;
        background:#159b76;
        color:#fff;
        font-weight:700;
        cursor:pointer;
      }

      #vantiq-chat-send:disabled {
        opacity:.55;
        cursor:not-allowed;
      }

      #vantiq-chat-start {
        padding:20px;
      }

      #vantiq-chat-start h4 {
        margin:0 0 8px;
        font-size:17px;
      }

      #vantiq-chat-start p {
        color:#667085;
        font-size:13px;
        line-height:1.5;
      }

      #vantiq-chat-start input {
        box-sizing:border-box;
        display:block;
        width:100%;
        margin:12px 0;
        padding:12px;
        border:1px solid #d8dee8;
        border-radius:8px;
        font-size:14px;
      }

      #vantiq-chat-start button {
        width:100%;
        border:0;
        border-radius:8px;
        padding:13px;
        background:#159b76;
        color:#fff;
        font-weight:700;
        cursor:pointer;
      }

      #vantiq-chat-status {
        padding:7px 12px;
        font-size:12px;
        color:#667085;
        background:#fff;
      }

      #vantiq-chat-error {
        color:#c23b47;
        font-size:12px;
        margin-top:10px;
      }

      @media(max-width:480px) {
        #vantiq-chat-button {
          right:14px;
          bottom:14px;
        }

        #vantiq-chat-window {
          right:10px;
          bottom:75px;
          width:calc(100vw - 20px);
          height:min(540px,calc(100vh - 95px));
        }
      }
    `;

    document.head.appendChild(style);
  }

  function createChatInterface() {
    if (document.getElementById("vantiq-chat-window")) return;

    addChatStyles();

    const button = document.createElement("button");
    button.id = "vantiq-chat-button";
    button.type = "button";
    button.textContent = "💬 Live Chat";

    const windowElement = document.createElement("section");
    windowElement.id = "vantiq-chat-window";
    windowElement.setAttribute("aria-label", "VANTIQ Bank Live Chat");

    windowElement.innerHTML = `
      <div class="vantiq-chat-header">
        <div>
          <h3>VANTIQ Bank Support</h3>
          <p>Send us a message. Our team will reply here.</p>
        </div>
        <button id="vantiq-chat-minimize" type="button"
          aria-label="Minimize chat">&times;</button>
      </div>

      <div id="vantiq-chat-content">
        <div id="vantiq-chat-status">Connecting...</div>
        <div id="vantiq-chat-messages"></div>
      </div>
    `;

    document.body.appendChild(button);
    document.body.appendChild(windowElement);

    button.addEventListener("click", async () => {
      windowElement.classList.toggle("vantiq-chat-visible");

      if (windowElement.classList.contains("vantiq-chat-visible")) {
        await initializeChat();
      }
    });

    document.getElementById("vantiq-chat-minimize")
      .addEventListener("click", () => {
        windowElement.classList.remove("vantiq-chat-visible");
      });
  }

  function setChatStatus(message) {
    const element = document.getElementById("vantiq-chat-status");
    if (element) element.textContent = message;
  }

  function showChatError(message) {
    const element = document.getElementById("vantiq-chat-error");
    if (element) element.textContent = message;
  }

  function showGuestForm() {
    const content = document.getElementById("vantiq-chat-content");

    content.innerHTML = `
      <div id="vantiq-chat-start">
        <h4>Start a conversation</h4>
        <p>Please enter your name and email address before contacting our support team.</p>

        <form id="vantiq-chat-guest-form">
          <input id="vantiq-chat-guest-name"
            type="text" placeholder="Your full name"
            maxlength="100" required>

          <input id="vantiq-chat-guest-email"
            type="email" placeholder="Your email address"
            maxlength="254" required>

          <button type="submit">Start Live Chat</button>
          <div id="vantiq-chat-error"></div>
        </form>
      </div>
    `;

    document.getElementById("vantiq-chat-guest-form")
      .addEventListener("submit", startGuestChat);
  }

  function showConversationInterface() {
    const content = document.getElementById("vantiq-chat-content");

    content.innerHTML = `
      <div id="vantiq-chat-status">Connected to support</div>
      <div id="vantiq-chat-messages"></div>

      <form id="vantiq-chat-form">
        <input id="vantiq-chat-input"
          type="text" maxlength="3000"
          placeholder="Type your message..."
          autocomplete="off" required>

        <button id="vantiq-chat-send" type="submit">Send</button>
      </form>
    `;

    document.getElementById("vantiq-chat-form")
      .addEventListener("submit", sendChatMessage);
  }

  async function getSession() {
    const { data, error } = await chatClient.auth.getSession();
    if (error) throw error;

    currentSession = data.session;
    return currentSession;
  }

  async function getCustomerDetails(user) {
    let name = user.user_metadata?.full_name ||
      user.user_metadata?.name || "";

    let email = user.email || "";

    try {
      const { data } = await chatClient
        .from("customer_profiles")
        .select("full_name,email")
        .eq("id", user.id)
        .maybeSingle();

      if (data) {
        name = data.full_name || name;
        email = data.email || email;
      }
    } catch (error) {
      console.warn("Could not load customer profile for chat:", error);
    }

    return {
      name: name || "Customer",
      email
    };
  }

  async function loadExistingConversation(userId) {
    const { data, error } = await chatClient
      .from("chat_conversations")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(1);

    if (error) throw error;

    const conversations = data || [];

    if (conversations.length) {
      const latest = conversations[0];

      if (latest.status === "open") {
        currentConversation = latest;
        return latest;
      }
    }

    return null;
  }

  async function createConversation(userId, name, email) {
    const { data, error } = await chatClient
      .from("chat_conversations")
      .insert({
        user_id: userId,
        guest_name: name,
        guest_email: email,
        status: "open"
      })
      .select("*")
      .single();

    if (error) throw error;

    currentConversation = data;
    return data;
  }

  async function startGuestChat(event) {
    event.preventDefault();

    const name = document.getElementById("vantiq-chat-guest-name")
      .value.trim();

    const email = document.getElementById("vantiq-chat-guest-email")
      .value.trim();

    if (!name || !email) {
      showChatError("Please enter your name and email address.");
      return;
    }

    const submitButton = event.submitter;
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = "Starting...";
    }

    try {
      currentSession = await getSession();

      if (!currentSession) {
        const { data, error } = await chatClient.auth.signInAnonymously();
        if (error) throw error;
        currentSession = data.session;
      }

      if (!currentSession?.user) {
        throw new Error("Could not establish a chat session. Please try again.");
      }

      chatState.name = name;
      chatState.email = email;
      chatState.isGuest = true;

      const existing = await loadExistingConversation(
        currentSession.user.id
      );

      if (!existing) {
        await createConversation(
          currentSession.user.id,
          name,
          email
        );
      }

      await openConversation();

    } catch (error) {
      console.error("Could not start guest chat:", error);
      showChatError(error.message || "Could not start chat. Please try again.");

      if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = "Start Live Chat";
      }
    }
  }

  async function initializeChat() {
    if (chatStarted && currentConversation) {
      await loadMessages();
      return;
    }

    try {
      currentSession = await getSession();

      if (!currentSession?.user) {
        showGuestForm();
        return;
      }

      const user = currentSession.user;
      const isAnonymous = user.is_anonymous === true;

      if (isAnonymous) {
        const existing = await loadExistingConversation(user.id);

        if (existing) {
          chatState.name = existing.guest_name || "Visitor";
          chatState.email = existing.guest_email || "";
          chatState.isGuest = true;
          await openConversation();
        } else {
          showGuestForm();
        }

        return;
      }

      const details = await getCustomerDetails(user);

      chatState.name = details.name;
      chatState.email = details.email;
      chatState.isGuest = false;

      const existing = await loadExistingConversation(user.id);

      if (!existing) {
        currentConversation = await createConversation(
          user.id,
          details.name,
          details.email
        );
      }

      await openConversation();

    } catch (error) {
      console.error("Live Chat initialization error:", error);
      setChatStatus("Unable to connect to chat. Please try again.");
    }
  }

  async function openConversation() {
    if (!currentSession?.user || !currentConversation) {
      throw new Error("Chat conversation is not available.");
    }

    showConversationInterface();
    chatStarted = true;

    await loadMessages();
    subscribeToMessages();

    setChatStatus("Connected to VANTIQ Bank Support");
  }

  async function loadMessages() {
    if (!currentConversation) return;

    const { data, error } = await chatClient
      .from("chat_messages")
      .select("id, sender_id, sender_role, message, created_at")
      .eq("conversation_id", currentConversation.id)
      .order("created_at", { ascending: true });

    if (error) throw error;

    renderMessages(data || []);
  }

  function renderMessages(messages) {
    const container = document.getElementById("vantiq-chat-messages");
    if (!container) return;

    container.innerHTML = "";

    if (!messages.length) {
      const empty = document.createElement("p");
      empty.textContent = "Welcome! Send a message to speak with our support team.";
      empty.style.cssText = "color:#667085;font-size:13px;text-align:center;padding:20px;";
      container.appendChild(empty);
      return;
    }

    messages.forEach(item => {
      const message = document.createElement("div");
      message.className =
        "vantiq-chat-message " +
        (item.sender_role === "admin" ? "admin" : "customer");

      const text = document.createElement("span");
      text.textContent = item.message || "";

      const time = document.createElement("small");
      time.className = "vantiq-chat-time";
      time.textContent = item.created_at
        ? new Date(item.created_at).toLocaleString()
        : "";

      message.appendChild(text);
      message.appendChild(time);
      container.appendChild(message);
    });

    container.scrollTop = container.scrollHeight;
  }

  function subscribeToMessages() {
    if (!currentConversation) return;

    if (realtimeChannel) {
      chatClient.removeChannel(realtimeChannel);
      realtimeChannel = null;
    }

    realtimeChannel = chatClient
      .channel("vantiq-customer-chat-" + currentConversation.id)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "chat_messages",
          filter: "conversation_id=eq." + currentConversation.id
        },
        () => {
          loadMessages().catch(error => {
            console.error("Could not refresh chat messages:", error);
          });
        }
      )
      .subscribe(status => {
        if (status === "SUBSCRIBED") {
          setChatStatus("Connected to VANTIQ Bank Support");
        }
      });
  }

  async function sendChatMessage(event) {
    event.preventDefault();

    if (sendingMessage || !currentConversation || !currentSession?.user) {
      return;
    }

    const input = document.getElementById("vantiq-chat-input");
    const button = document.getElementById("vantiq-chat-send");

    const message = input.value.trim();

    if (!message) return;

    sendingMessage = true;
    button.disabled = true;
    button.textContent = "Sending...";

    try {
      const { data: authData, error: authError } =
        await chatClient.auth.getUser();

      if (authError) throw authError;

      if (!authData?.user ||
          authData.user.id !== currentSession.user.id) {
        throw new Error("Your chat session has changed. Please reopen chat.");
      }

      const { error } = await chatClient
        .from("chat_messages")
        .insert({
          conversation_id: currentConversation.id,
          sender_id: authData.user.id,
          sender_role: "customer",
          message
        });

      if (error) throw error;

      input.value = "";
      await loadMessages();

    } catch (error) {
      console.error("Chat message error:", error);
      setChatStatus(error.message || "Message could not be sent.");
    } finally {
      sendingMessage = false;

      const sendButton = document.getElementById("vantiq-chat-send");
      if (sendButton) {
        sendButton.disabled = false;
        sendButton.textContent = "Send";
      }
    }
  }

  async function handleAuthChange() {
    try {
      const session = await getSession();

      if (!session?.user) {
        currentConversation = null;
        currentSession = null;
        chatStarted = false;

        if (realtimeChannel) {
          await chatClient.removeChannel(realtimeChannel);
          realtimeChannel = null;
        }

        const chatWindow = document.getElementById("vantiq-chat-window");
        if (chatWindow?.classList.contains("vantiq-chat-visible")) {
          showGuestForm();
        }

        return;
      }

      if (currentSession?.user?.id !== session.user.id) {
        currentConversation = null;
        chatStarted = false;

        if (realtimeChannel) {
          await chatClient.removeChannel(realtimeChannel);
          realtimeChannel = null;
        }

        const chatWindow = document.getElementById("vantiq-chat-window");
        if (chatWindow?.classList.contains("vantiq-chat-visible")) {
          await initializeChat();
        }
      }
    } catch (error) {
      console.error("Live Chat authentication update:", error);
    }
  }

  function initializeFloatingChat() {
    createChatInterface();

    chatClient.auth.onAuthStateChange(() => {
      window.setTimeout(handleAuthChange, 0);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializeFloatingChat);
  } else {
    initializeFloatingChat();
  }

})();
