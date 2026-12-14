
const dashboard = document.getElementById("dashboard");
const title = document.getElementById("dash-title");
const greeting = document.getElementById("dash-greeting");
const balance = document.getElementById("dash-balance");
const statOne = document.getElementById("stat-one");
const statTwo = document.getElementById("stat-two");
const activityTitle = document.getElementById("activity-title");

document.querySelectorAll('[data-view="customer"]').forEach((button) => {
  button.addEventListener("click", () => {
    if (!dashboard) return;

    greeting.textContent = "CUSTOMER OVERVIEW";
    title.textContent = "Good afternoon, Jordan";
    balance.textContent = "A$ 12,480.50";
    statOne.textContent = "4 entries";
    statTwo.textContent = "Example account";
    activityTitle.textContent = "Recent activity";

    dashboard.classList.remove("admin-preview");
    button.setAttribute("aria-pressed", "true");
  });
});
