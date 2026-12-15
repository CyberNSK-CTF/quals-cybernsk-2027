const $ = (selector) => document.querySelector(selector);
const views = [...document.querySelectorAll(".view")];
let toastTimer;
let pollTimer;

async function api(path, options = {}) {
  const response = await fetch(path, {
    credentials: "same-origin",
    ...options,
    headers: { ...(options.body ? { "Content-Type": "application/json" } : {}), ...options.headers },
  });
  if (!response.ok) {
    let payload = {};
    try { payload = await response.json(); } catch {}
    const error = new Error(payload.error || "Request failed");
    error.status = response.status;
    error.code = payload.error;
    throw error;
  }
  return response.headers.get("content-type")?.includes("application/json") ? response.json() : response;
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 2600);
}

function formatTime(value) {
  if (!value) return "-";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })
    .format(new Date(Number(value) * 1000)) + " UTC";
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;",
  }[char]));
}

function statusTag(value) {
  const name = String(value).toLowerCase();
  return `<span class="status status-${escapeHTML(name)}">${escapeHTML(name)}</span>`;
}

function tableRow(cells) {
  return `<tr>${cells.map((cell) => `<td>${cell}</td>`).join("")}</tr>`;
}

async function loadStatus() {
  const data = await api("/api/status");
  $("#job-count").textContent = data.job_count;
  $("#checkpoint-count").textContent = data.checkpoint_count;
  $("#key-epoch").textContent = data.key_epoch;
  $("#account-name").textContent = data.username;
}

async function loadJobs() {
  const { jobs } = await api("/api/jobs");
  $("#jobs-table").innerHTML = jobs.map((job) => tableRow([
    escapeHTML(job.label),
    statusTag(job.status),
    `${Number(job.payload_bytes).toLocaleString()} B`,
    formatTime(job.created_at),
    job.status === "completed"
      ? `<a class="download-link" href="/api/jobs/${job.id}/archive" download>Download</a>${job.owner === "player" ? `<span class="muted"> · </span><a class="download-link" href="/api/jobs/${job.id}/report" target="_blank" rel="noreferrer">Report</a>` : ""}`
      : "-",
  ])).join("");
  $("#empty-jobs").hidden = jobs.length > 0;
  await loadStatus();
}

async function loadAnalytics(sort = $("#sort-expression").value) {
  const query = new URLSearchParams({ sort });
  const { rows } = await api(`/api/analytics?${query}`);
  $("#analytics-table").innerHTML = rows.map((row) => tableRow([
    escapeHTML(row.label), statusTag(row.status), `${Number(row.payload_bytes).toLocaleString()} B`, formatTime(row.created_at),
  ])).join("");
}

async function loadCheckpoints() {
  const { checkpoints } = await api("/api/checkpoints");
  $("#checkpoints-table").innerHTML = checkpoints.map((checkpoint) => tableRow([
    `${escapeHTML(checkpoint.label)} <span class="muted">${escapeHTML(checkpoint.id)}</span>`,
    `<span class="status ${checkpoint.owner === "system" ? "owner-system" : "status-completed"}">${escapeHTML(checkpoint.owner)}</span>`,
    escapeHTML(checkpoint.epoch), formatTime(checkpoint.created_at),
  ])).join("");
  await loadStatus();
}

async function loadEvents() {
  const { events } = await api("/api/events");
  $("#events-table").innerHTML = events.map((event) => tableRow([
    escapeHTML(event.kind), event.job_id ?? "-", escapeHTML(event.checkpoint_id || "-"),
    escapeHTML(event.epoch), formatTime(event.created_at),
  ])).join("");
}

function schedulePoll() {
  clearTimeout(pollTimer);
  if (!$("#workspace").hidden) pollTimer = setTimeout(poll, 10000);
}

function showWorkspace(authenticated) {
  $("#login-panel").hidden = authenticated;
  $("#workspace").hidden = !authenticated;
  $("#view-nav").hidden = !authenticated;
  $("#logout").hidden = !authenticated;
  if (authenticated) {
    loadJobs().catch(showError);
    loadAnalytics().catch(showError);
    loadCheckpoints().catch(showError);
    loadEvents().catch(showError);
    schedulePoll();
  } else {
    clearTimeout(pollTimer);
    pollTimer = undefined;
  }
}

function showError(error) { showToast(error.message || "Request failed"); }

async function poll() {
  if ($("#workspace").hidden) { pollTimer = undefined; return; }
  const active = document.querySelector(".tab.active")?.dataset.view;
  try {
    if (active === "jobs-view") await loadJobs();
    if (active === "analytics-view") await loadAnalytics();
    if (active === "recovery-view") await loadCheckpoints();
    if (active === "events-view") await loadEvents();
  } catch {}
  schedulePoll();
}

function bytesToBase64(bytes) {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  return btoa(binary);
}

$("#login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  $("#login-error").textContent = "";
  const data = Object.fromEntries(new FormData(event.currentTarget));
  try {
    await api("/api/login", { method: "POST", body: JSON.stringify(data) });
    showWorkspace(true);
    showToast("Signed in");
  } catch (error) { $("#login-error").textContent = error.message; }
});

$("#logout").addEventListener("click", async () => {
  await api("/api/logout", { method: "POST", body: "{}" });
  showWorkspace(false);
});

document.querySelectorAll(".tab").forEach((button) => button.addEventListener("click", () => {
  document.querySelectorAll(".tab").forEach((tab) => tab.classList.toggle("active", tab === button));
  views.forEach((view) => view.classList.toggle("active-view", view.id === button.dataset.view));
  const titles = {
    "jobs-view": "Backup overview", "analytics-view": "Job analytics", "archive-view": "Archive intake",
    "recovery-view": "Recovery points", "events-view": "Worker activity",
  };
  $("#page-title").textContent = titles[button.dataset.view];
  const loaders = {
    "jobs-view": loadJobs, "analytics-view": loadAnalytics,
    "recovery-view": loadCheckpoints, "events-view": loadEvents,
  };
  loaders[button.dataset.view]?.().catch(showError);
}));

$("#new-backup-top").addEventListener("click", () => {
  $(".tab[data-view='jobs-view']").click();
  $("#job-form [name='label']").focus();
});
$("#refresh-jobs").addEventListener("click", () => loadJobs().catch(showError));
$("#refresh-recovery").addEventListener("click", () => loadCheckpoints().catch(showError));
$("#refresh-events").addEventListener("click", () => loadEvents().catch(showError));

$("#create-checkpoint").addEventListener("click", async () => {
  try {
    const checkpoint = await api("/api/checkpoints", { method: "POST", body: JSON.stringify({ label: "manual-checkpoint" }) });
    const output = $("#created-checkpoint");
    output.innerHTML = `<strong>Recovery point saved.</strong> ID <code>${escapeHTML(checkpoint.id)}</code> &middot; recovery token <code>${escapeHTML(checkpoint.recovery_token)}</code>`;
    output.hidden = false;
    showToast("Recovery point saved");
    await loadCheckpoints();
  } catch (error) { showToast(error.message); }
});

$("#analytics-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  $("#analytics-error").textContent = "";
  try { await loadAnalytics(); } catch (error) { $("#analytics-error").textContent = error.message; }
});

$("#job-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  $("#job-error").textContent = "";
  const data = new FormData(event.currentTarget);
  const bytes = new TextEncoder().encode(data.get("content"));
  try {
    await api("/api/jobs", { method: "POST", body: JSON.stringify({ label: data.get("label"), content_b64: bytesToBase64(bytes) }) });
    showToast("Backup job queued");
    await loadJobs();
  } catch (error) { $("#job-error").textContent = error.message; }
});

$("#archive-import-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const output = $("#archive-import-result");
  output.textContent = "";
  output.classList.add("form-error");
  const file = $("#archive-file").files[0];
  if (!file) return;
  if (file.size > 32768) { output.textContent = "Archive exceeds the 32 KB limit."; return; }
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = await api("/api/archive-imports", {
      method: "POST", body: JSON.stringify({ archive_b64: bytesToBase64(bytes) }),
    });
    output.classList.remove("form-error");
    output.textContent = `Preview accepted · import ${result.id}`;
  } catch (error) {
    output.classList.add("form-error");
    output.textContent = error.message;
  }
});

$("#restore-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  $("#restore-error").textContent = "";
  const data = Object.fromEntries(new FormData(event.currentTarget));
  try {
    await api("/api/restore", { method: "POST", body: JSON.stringify(data) });
    showToast("Worker checkpoint restored");
    await loadStatus();
  } catch (error) { $("#restore-error").textContent = error.message; }
});

api("/api/session").then((data) => showWorkspace(data.authenticated)).catch(() => showWorkspace(false));
