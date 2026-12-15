"use strict";

const list = document.getElementById("leaderboard-list");
const status = document.getElementById("leaderboard-status");
const format = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function amount(cents) { return format.format(cents / 100); }
function node(tag, className, text) {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (text !== undefined) item.textContent = text;
  return item;
}

async function load() {
  status.textContent = "Updating…";
  list.replaceChildren(node("li", "leaderboard-empty", "Loading…"));
  try {
    const response = await fetch("/api/leaderboard", { cache: "no-store" });
    const body = await response.json();
    if (!response.ok || !Array.isArray(body.players)) throw new Error("Leaderboard unavailable.");
    const rows = body.players.length ? body.players.map((player) => {
      const row = node("li", "leaderboard-row");
      row.append(node("span", "leaderboard-rank", "#" + player.rank), node("strong", "", player.username), node("span", "leaderboard-total", amount(player.total_won_cents)));
      return row;
    }) : [node("li", "leaderboard-empty", "No successful upgrades yet.")];
    list.replaceChildren(...rows);
    status.textContent = body.players.length + " players ranked";
  } catch (error) {
    list.replaceChildren(node("li", "leaderboard-empty", error.message));
    status.textContent = "Unavailable";
  }
}

document.getElementById("refresh-leaderboard").addEventListener("click", load);
load();
