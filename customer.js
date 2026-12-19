// TRANSACTION HISTORY - REMOVE DUPLICATE PENDING TRANSFER ROW

async function loadTransactions() {
  const body = $("transaction-list");

  if (!body || !currentUser) return;

  setupTransactionHistoryClicks();

  if (!isApprovedCustomer()) {
    body.innerHTML =
      `<tr><td colspan="4">Transactions will be available after your account is approved.</td></tr>`;

    if ($("full-transaction-list")) {
      $("full-transaction-list").innerHTML =
        `<tr><td colspan="4">Transactions will be available after approval.</td></tr>`;
    }

    customerHistoryRows = [];
    return;
  }

  try {
    const [transactionResult, transferResult] = await Promise.all([
      db.from("account_transactions")
        .select("id, source_request_id, transaction_type, amount, currency, description, reference, created_at")
        .eq("user_id", currentUser.id)
        .order("created_at", { ascending: false })
        .limit(50),

      db.from("transfer_requests")
        .select("id, amount, currency, status, created_at, recipient_name, recipient_country, bank_name, bank_country, account_number, iban, swift_bic, payment_description, recipient_reference")
        .eq("sender_id", currentUser.id)
        .order("created_at", { ascending: false })
        .limit(50)
    ]);

    if (transactionResult.error) throw transactionResult.error;
    if (transferResult.error) throw transferResult.error;

    const transfers = transferResult.data || [];

    // Identify transfer request IDs so their matching debit rows
    // are not displayed separately.
    const transferIds = new Set(
      transfers.map((item) => String(item.id))
    );

    // ACCOUNT TRANSACTIONS
    const transactionRows = (transactionResult.data || [])
      .filter((item) => {
        const rawDescription = [
          item.description || "",
          item.reference || ""
        ].join(" ").trim();

        const isTransferReservation =
          /bank transfer reserved/i.test(rawDescription);

        const belongsToTransfer =
          item.source_request_id &&
          transferIds.has(String(item.source_request_id));

        // Hide the duplicate pending debit for a bank transfer.
        return !isTransferReservation && !belongsToTransfer;
      })
      .map((item) => {
        const type = String(item.transaction_type || "Transaction")
          .trim()
          .toLowerCase();

        const rawDescription = [
          item.description || "",
          item.reference || ""
        ].join(" ").trim();

        let description = "Transaction";
        let status = "completed";

        if (/reserved/i.test(rawDescription)) {
          description = "Pending";
          status = "pending";
        } else if (type === "debit") {
          description = "Withdrawal";
        } else if (type === "credit") {
          description = "Deposit";
        }

        return {
          date: item.created_at,
          type: type === "debit"
            ? "Debit"
            : type === "credit"
              ? "Credit"
              : "Transaction",
          description,
          amount: item.amount,
          status,
          transactionId: item.id || "",
          paymentDescription: rawDescription && !/SAMPLE-AUD-/i.test(rawDescription)
            ? rawDescription
            : ""
        };
      });

    // BANK TRANSFERS - SHOW THE ACTUAL REQUEST STATUS
    const transferRows = transfers.map((item) => {
      const rawStatus = String(item.status || "pending")
        .trim()
        .toLowerCase();

      let status = "pending";

      if (["approved", "completed", "success", "successful"].includes(rawStatus)) {
        status = "completed";
      } else if (["rejected", "failed", "cancelled", "canceled"].includes(rawStatus)) {
        status = "rejected";
      }

      return {
        date: item.created_at,
        type: "Bank transfer",
        description: status === "completed"
          ? "Completed"
          : status === "rejected"
            ? "Rejected"
            : "Pending",
        amount: item.amount,
        status,
        transactionId: item.id,
        recipientName: item.recipient_name,
        recipientCountry: item.recipient_country,
        bankName: item.bank_name,
        bankCountry: item.bank_country,
        accountNumber: item.account_number,
        iban: item.iban,
        swiftBic: item.swift_bic,
        paymentDescription: item.payment_description,
        recipientReference: item.recipient_reference
      };
    });

    // COMBINE AND SORT NEWEST FIRST
    customerHistoryRows = [...transactionRows, ...transferRows]
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 50);

    const html = customerHistoryRows.length
      ? customerHistoryRows.map((item, index) => `
          <tr class="history-clickable-row"
              data-history-index="${index}"
              tabindex="0"
              role="button"
              aria-label="Open ${escapeHtml(item.type)} receipt">

            <td>${escapeHtml(formatDate(item.date))}</td>
            <td>${escapeHtml(item.type)}</td>
            <td>${escapeHtml(item.description)}</td>
            <td>${escapeHtml(formatAmount(item.amount))}</td>

          </tr>
        `).join("")
      : `<tr><td colspan="4">No transactions yet.</td></tr>`;

    body.innerHTML = html;

    if ($("full-transaction-list")) {
      $("full-transaction-list").innerHTML = html;
    }

  } catch (error) {
    console.error("Transaction history error:", error);

    body.innerHTML =
      `<tr><td colspan="4">Could not load transaction history.</td></tr>`;

    if ($("full-transaction-list")) {
      $("full-transaction-list").innerHTML =
        `<tr><td colspan="4">Could not load transaction history.</td></tr>`;
    }
  }
}
