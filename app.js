const dashboard = document.getElementById("dashboard");
const title = document.getElementById("dash-title");
const greeting = document.getElementById("dash-greeting");
const balance = document.getElementById("dash-balance");
const statOne = document.getElementById("stat-one");
const statTwo = document.getElementById("stat-two");
const activityTitle = document.getElementById("activity-title");

document.querySelectorAll("[data-view]").forEach((button) => {
  button.addEventListener("click", () => {
    const admin = button.dataset.view === "admin";
    greeting.textContent = admin ? "ADMINISTRATOR OVERVIEW" : "CUSTOMER OVERVIEW";
    title.textContent = admin ? "Welcome, Admin" : "Good afternoon, Jordan";
    balance.textContent = admin ? "4 sample accounts" : "A$ 12,480.50";
    statOne.textContent = admin ? "2 pending reviews" : "4 entries";
    statTwo.textContent = admin ? "Preview controls" : "Preview only";
    activityTitle.textContent = admin ? "Items requiring review" : "Recent activity";
    button.setAttribute("aria-pressed", "true");
    document.querySelectorAll("[data-view]").forEach((other) => {
      if (other !== button) other.setAttribute("aria-pressed", "false");
    });
    dashboard.classList.toggle("admin-preview", admin);
  });
});
