
async function loadTransactions() {
  const body = $("transaction-list");

  if (!body) return;

  try {
    // Load account transactions.
    const { data: transactions, error: transactionError } = await db
      .from("account_transactions")
      .select("transaction_type, amount, currency, description, reference, created_at")
      .eq("user_id", currentUser.id)
      .order("created_at", { ascending: false })
      .limit(50);

    if (transactionError) throw transactionError;

    // Load transfer requests separately.
    const { data: transfers, error: transferError } = await db
      .from("transfer_requests")
      .select("id, amount, currency, status, created_at")
      .eq("sender_id", currentUser.id)
      .order("created_at", { ascending: false })
      .limit(50);

    if (transferError) throw transferError;

    const transactionRows = (transactions || []).map((item) => {
      let description =
        item.description || item.reference || "Account transaction";

      if (description === "Withdrawal reserved") {
        description = "Pending";
      }

      return {
        date: item.created_at,
        type: item.transaction_type || "Transaction",
        description,
        amount: item.amount,
        currency: item.currency
      };
    });

    const transferRows = (transfers || []).map((item) => ({
      date: item.created_at,
      type: "Bank transfer",
      description: String(item.status || "pending").toLowerCase() === "pending"
        ? "Pending"
        : String(item.status).charAt(0).toUpperCase() +
          String(item.status).slice(1).toLowerCase(),
      amount: item.amount,
      currency: item.currency
    }));

    const allRows = [...transactionRows, ...transferRows]
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 50);

    if (!allRows.length) {
      body.innerHTML =
        `<tr><td colspan="4">No transactions yet.</td></tr>`;
      return;
    }

    body.innerHTML = allRows.map((item) => `
      <tr>
        <td>${escapeHtml(formatDate(item.date))}</td>
        <td>${escapeHtml(item.type)}</td>
        <td>${escapeHtml(item.description)}</td>
        <td>${escapeHtml(formatAmount(item.amount, item.currency))}</td>
      </tr>
    `).join("");

  } catch (error) {
    console.error("Transaction history error:", error);

    body.innerHTML =
      `<tr><td colspan="4">Could not load transaction history.</td></tr>`;
  }
}
