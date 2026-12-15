"use strict";

const get = (id) => document.getElementById(id);
const board = get("board");
const upgrade = get("upgrade");
const reset = get("reset");
const check = get("check");
const viewFlag = get("view-flag");
const sponsor = get("sponsor");
const status = get("status");
const slider = get("balance-slider");
const wheel = get("wheel-face");
const directionSelect = get("direction");
const feed = get("feed");
const feedStatus = get("feed-status");
const authForm = get("auth-form");
const priceFormat = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const rarityColors = { restricted: "purple", classified: "pink", covert: "red", rare: "gold" };
const sourceIds = new Set();
const SPIN_BRAKE = 0.45;
const WIN_EDGE_LEAD = 36;
const TICK_DEGREES = 10;
let state;
let roulette;
let needleAngle = 0;
let shownResultId;
let studioLoaded = false;
let targetId;
let balanceCents = 0;
let selectionChanged = false;
let shop = false;
let ascending = false;
let fast = false;
let sound = true;
let audio;
let busy = false;
let authMode = "login";
let authBusy = false;
let feedTimer;
let feedPending = false;
let feedSignature;
let latestWins = [];
let feedCards = new Map();
let purchaseAttempt;
let catalogPage = 1;
const CATALOG_PAGE_SIZE = 12;
let creatorApplication;

const amount = (cents) => priceFormat.format(cents / 100);
const itemName = (item) => item.name.split(" | ").at(-1);
const itemType = (item) => item.name.split(" | ")[0];
const imagePath = (item) => "/assets/" + (item.skin_id || item.id) + ".webp";
const rarityClass = (item) => "rarity-" + (rarityColors[item.rarity] || "blue");
const isFlag = (item) => (item.skin_id || item.id) === "flag";

function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

function icon(name) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  node.setAttribute("class", "icon");
  node.setAttribute("aria-hidden", "true");
  use.setAttribute("href", "#icon-" + name);
  node.append(use);
  return node;
}

function image(item) {
  const node = element("img");
  node.src = imagePath(item);
  node.alt = "";
  node.draggable = false;
  node.addEventListener("error", () => {
    if (node.dataset.fallback) return;
    node.dataset.fallback = "true";
    node.src = "/assets/unknown-item.svg";
  });
  return node;
}

async function request(path, options) {
  const response = await fetch(path, options);
  return { response, body: await response.json() };
}

function post(path, data = {}) {
  return request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}

function showError(message) {
  const notice = get("round-message");
  notice.classList.remove("success");
  notice.textContent = message || "";
  notice.hidden = !message;
}

function selectItems() {
  const sources = state.inventory.filter((item) => !isFlag(item) && sourceIds.has(item.id));
  const target = state.catalog.find((item) => item.id === targetId);
  const itemValue = sources.reduce((total, item) => total + item.price_cents, 0);
  return { sources, target, itemValue };
}

function maxBalance(sources, target, itemValue) {
  if (sources.length > 5) return 0;
  if (!target) return state.balance_cents;
  const { max_percent, multiplier } = state.odds;
  const maxStake = Math.ceil(target.price_cents * max_percent / 100 / multiplier) - 1;
  return Math.max(0, Math.min(state.balance_cents, maxStake - itemValue));
}

function validChance(value, target) {
  return value > 0 && value < state.odds.max_percent
    && (isFlag(target) || value > state.odds.min_percent);
}

function chanceFor(stake, target) {
  return stake * state.odds.multiplier * 100 / target.price_cents;
}

function renderSlot(name, items) {
  const container = get("selected-" + name);
  const balanceOnly = name === "source" && !items.length && balanceCents > 0;
  get(name + "-slot").classList.toggle("has-items", Boolean(items.length || balanceOnly));
  container.hidden = !items.length && !balanceOnly;
  container.style.setProperty("--columns", Math.min(items.length, 3));
  const cards = items.map((item) => {
    const node = element("button", "selected-item " + rarityClass(item));
    node.type = "button";
    node.disabled = Boolean(state.round) || busy;
    node.setAttribute("aria-label", "Remove " + item.name);
    node.append(image(item), element("strong", "", item.name), element("small", "", amount(item.price_cents)));
    node.addEventListener("click", () => {
      if (name === "source") sourceIds.delete(item.id);
      else targetId = undefined;
      updateSelection();
      const grid = get(name === "source" ? "inventory" : "catalog");
      const matchingCard = [...grid.querySelectorAll(".skin-card")].find((card) => card.dataset.item === item.id);
      matchingCard?.focus();
    });
    return node;
  });
  if (balanceOnly) {
    const credit = element("button", "selected-balance");
    credit.type = "button";
    credit.disabled = Boolean(state.round) || busy;
    credit.setAttribute("aria-label", "Remove balance stake");
    credit.append(icon("coin"), element("strong", "", amount(balanceCents)), element("span", "", "Balance"));
    credit.addEventListener("click", () => {
      balanceCents = 0;
      updateSelection();
    });
    cards.push(credit);
  }
  container.replaceChildren(...cards);
}

function card(item, buying = false) {
  const node = element("button", "skin-card " + rarityClass(item));
  node.type = "button";
  node.dataset.item = item.id;
  const reward = isFlag(item);
  node.classList.toggle("flag-card", reward);
  node.setAttribute("aria-label", (reward && buying ? "Upgrade only, " : buying ? "Buy " : "") + item.name + ", " + amount(item.price_cents));
  const price = element("span", "price", amount(item.price_cents));
  price.append(icon("coin"));
  node.append(price, image(item), element("span", "skin-label", reward ? "Special item" : itemType(item) + " · " + item.condition),
    element("strong", "", itemName(item)));
  if (buying) {
    node.classList.add("shop-card");
    node.append(element("span", "buy-label", reward ? "Upgrade only" : "Buy"));
  }
  return node;
}

function renderGrid(container, items, emptyMessage) {
  const cards = items.map((item) => card(item, container.id === "inventory" && shop));
  if (!cards.length) {
    cards.push(element("p", "grid-message", emptyMessage));
  } else if (container.id === "inventory" && !shop) {
    for (let i = cards.length; i < 10; i++) {
      const placeholder = element("div", "skin-placeholder");
      placeholder.setAttribute("aria-hidden", "true");
      cards.push(placeholder);
    }
  }
  container.replaceChildren(...cards);
}

function renderGrids() {
  if (!state) return;
  const text = get("skin-search").value.trim().toLowerCase();
  const min = get("min-price").value ? Number(get("min-price").value) * 100 : 0;
  const max = get("max-price").value ? Number(get("max-price").value) * 100 : Infinity;
  const catalog = state.catalog.filter((item) => item.name.toLowerCase().includes(text)
    && item.price_cents >= min && item.price_cents <= max)
    .sort((a, b) => ascending ? a.price_cents - b.price_cents : b.price_cents - a.price_cents);
  renderGrid(get("inventory"), shop ? state.catalog : state.inventory, "No skins in your inventory");
  if (!shop && !state.inventory.length) renderEmptyInventory();
  const pages = Math.max(1, Math.ceil(catalog.length / CATALOG_PAGE_SIZE));
  catalogPage = Math.min(catalogPage, pages);
  renderGrid(get("catalog"), catalog.slice((catalogPage - 1) * CATALOG_PAGE_SIZE, catalogPage * CATALOG_PAGE_SIZE), "No matching items");
  renderCatalogPages(pages);
  updateSellButton();
  markCards();
}

function renderCatalogPages(pages) {
  const nav = get("catalog-pagination");
  if (pages <= 1) return nav.replaceChildren();
  const buttons = [];
  for (let page = 1; page <= pages; page++) {
    const button = element("button", "catalog-page", String(page));
    button.type = "button";
    button.setAttribute("aria-current", page === catalogPage ? "page" : "false");
    button.addEventListener("click", () => { catalogPage = page; renderGrids(); });
    buttons.push(button);
  }
  nav.replaceChildren(...buttons);
}

function updateSellButton() {
  const sell = get("sell-selected");
  sell.hidden = shop || !state.authenticated;
  sell.disabled = Boolean(state.round) || busy || !sourceIds.size;
  sell.textContent = sourceIds.size ? "Sell selected (" + sourceIds.size + ")" : "Sell selected";
}

function renderEmptyInventory() {
  const empty = element("div", "inventory-empty");
  empty.append(element("p", "", state.authenticated ? "No skins in your inventory" : "Sign in to see your inventory"));
  if (state.authenticated) {
    empty.append(element("small", "", state.balance_cents > 0
      ? "Use your balance to upgrade an item" : "Your items and credits have been used"));
  } else {
    const signIn = element("button", "primary", "Sign in");
    signIn.type = "button";
    signIn.addEventListener("click", () => openDialog("auth-dialog"));
    const register = element("button", "text-button", "Register and get 500.00 credits");
    register.type = "button";
    register.addEventListener("click", () => {
      setAuthMode("register");
      openDialog("auth-dialog");
    });
    empty.append(signIn, register);
  }
  get("inventory").replaceChildren(empty);
}

function markCards() {
  const locked = Boolean(state.round) || busy;
  for (const card of get("inventory").querySelectorAll(".skin-card")) {
    const item = (shop ? state.catalog : state.inventory).find((skin) => skin.id === card.dataset.item);
    if (shop) card.removeAttribute("aria-pressed");
    else card.setAttribute("aria-pressed", String(sourceIds.has(card.dataset.item)));
    if (!shop && isFlag(item)) {
      card.removeAttribute("aria-pressed");
      card.setAttribute("aria-label", "View flag");
    }
    card.disabled = shop ? locked || isFlag(item) : isFlag(item) ? false : locked;
  }
  for (const card of get("catalog").querySelectorAll(".skin-card")) {
    card.setAttribute("aria-pressed", String(card.dataset.item === targetId));
    card.disabled = locked;
  }
}

function renderFeed(wins) {
  const unique = new Map();
  for (const win of wins) {
    if (win.id && (!roulette || (win.round_id || win.id) !== roulette.id)) unique.set(win.id, win);
  }
  const entries = [...unique.values()];
  const signature = JSON.stringify(entries);
  if (signature === feedSignature) return;
  feedSignature = signature;
  const nextCards = new Map();
  const cards = entries.map((win) => {
    let entry = feedCards.get(win.id);
    if (!entry) {
      entry = element("div", "feed-card " + rarityClass(win));
      entry.dataset.winId = win.id;
      const rate = element("span", "feed-chance");
      rate.append(icon("chevron"), Number(win.chance_percent).toFixed(2) + "%");
      entry.append(image(win), rate, element("strong", "", itemName(win)), element("small", "feed-winner", win.username));
      entry.title = win.username + " won " + win.name + " · " + amount(win.price_cents);
    }
    nextCards.set(win.id, entry);
    return entry;
  });
  feedCards = nextCards;
  feed.replaceChildren(...cards);
}

async function pollFeed() {
  if (feedPending) return;
  clearTimeout(feedTimer);
  feedPending = true;
  try {
    const { response, body } = await request("/api/feed", { signal: AbortSignal.timeout(6000) });
    if (!response.ok || !Array.isArray(body.wins)) throw new Error("Feed unavailable");
    latestWins = body.wins;
    renderFeed(latestWins);
    get("upgrade-total").textContent = new Intl.NumberFormat("en-US").format(body.total_upgrades);
    get("feed-connection").textContent = "Live";
    feedStatus.textContent = "Wins will appear here as players upgrade";
    feedStatus.hidden = Boolean(latestWins.length);
  } catch {
    get("feed-connection").textContent = "Reconnecting";
    feedStatus.textContent = "Reconnecting to live drops…";
    feedStatus.hidden = false;
  } finally {
    feedPending = false;
    feedTimer = setTimeout(pollFeed, 2000);
  }
}

function renderGame() {
  const { sources, target, itemValue } = selectItems();
  const active = state.round;
  const result = selectionChanged ? null : state.last_upgrade;
  const ceiling = maxBalance(sources, target, itemValue);
  balanceCents = Math.min(balanceCents, ceiling);
  const proposedChance = (sources.length || balanceCents > 0) && target ? chanceFor(itemValue + balanceCents, target) : null;
  const chance = active?.chance_percent ?? result?.chance_percent ?? proposedChance;
  const locked = Boolean(active) || busy;
  const flagChance = (active?.target_id || result?.target_id || target?.id) === "flag";
  const arc = Math.max(flagChance && chance !== null ? 0.35 : 0, Math.min(100, chance ?? 50));
  wheel.style.setProperty("--chance", arc + "%");
  wheel.style.setProperty("--arc-start", (180 - arc * 1.8) + "deg");
  board.classList.toggle("rolling", Boolean(active));
  board.classList.remove("sponsored");
  board.classList.toggle("has-chance", chance !== null);
  board.classList.toggle("lost", !active && result?.won === false);
  board.classList.toggle("chance-low", chance !== null && chance < 30);
  const tinyChance = chance !== null && chance < 0.01 && (chance > 0 || flagChance);
  get("chance").textContent = tinyChance ? "<0.01%" : (chance ?? 50).toFixed(2) + "%";
  get("chance-label").textContent = arc < 30 ? "low chance" : arc > 65 ? "high chance" : "medium chance";
  slider.max = ceiling;
  slider.value = balanceCents;
  slider.disabled = locked || ceiling === 0;
  get("balance-max").textContent = "(max " + amount(ceiling) + ")";
  get("stake").textContent = amount(balanceCents);
  get("wallet").textContent = amount(state.balance_cents);
  renderSlot("source", sources);
  renderSlot("target", target ? [target] : []);
  markCards();
  updateSellButton();

  const flagWon = Boolean(state.flag_image_url);
  const showFlag = !active && !selectionChanged && result?.won && result.target_id === "flag" && flagWon;
  get("profile-flag").hidden = !flagWon;
  viewFlag.hidden = !showFlag;
  reset.hidden = !result || Boolean(active || showFlag);
  upgrade.hidden = Boolean(showFlag || !reset.hidden);
  upgrade.disabled = locked || Boolean(state.authenticated && (proposedChance === null || !validChance(proposedChance, target)));
  upgrade.setAttribute("aria-label", state.authenticated ? "Upgrade" : "Sign in to upgrade");
  upgrade.title = proposedChance !== null && !validChance(proposedChance, target)
    ? "Choose another target or adjust the stake." : "";
  get("upgrade-label").textContent = active ? "Improving…" : state.authenticated ? "Improve" : "Sign in";
  for (const button of document.querySelectorAll(".presets [data-multiple], .presets [data-chance]")) {
    button.disabled = locked || itemValue + balanceCents === 0;
  }
  get("fast").disabled = locked;
  directionSelect.disabled = locked;
  get("logout").disabled = locked || authBusy;
  status.textContent = active
    ? "The wheel is spinning."
    : showFlag ? "flag received." : result ? (result.won ? "Upgrade successful." : "Upgrade failed.") : "";

  if (!active && result && !showFlag) {
    const notice = get("round-message");
    notice.textContent = result.won ? "Upgrade successful. Your item is in your inventory." : "Upgrade failed. Your stake was lost.";
    notice.hidden = false;
    notice.classList.toggle("success", result.won);
  } else if (active || showFlag) {
    showError("");
  }
}

function updateSelection() {
  selectionChanged = true;
  showError("");
  renderGame();
}

function syncRoundSelection() {
  if (!state.round) {
    for (const id of sourceIds) {
      if (!state.inventory.some((item) => item.id === id)) sourceIds.delete(id);
    }
    return;
  }
  sourceIds.clear();
  state.round.source_ids.forEach((id) => sourceIds.add(id));
  targetId = state.round.target_id;
  balanceCents = state.round.balance_cents;
}

function render(next) {
  state = next;
  syncRoundSelection();
  get("role").textContent = next.role;
  renderAccount();
  check.disabled = !next.authenticated;
  sponsor.hidden = !next.sponsor_card;
  if (next.sponsor_card) sponsor.href = next.sponsor_card;
  renderGrids();
  renderGame();

  if (!studioLoaded && next.role === "youtuber" && next.round) {
    studioLoaded = true;
    const script = document.createElement("script");
    script.src = "/studio.js";
    script.addEventListener("error", () => {
      script.remove();
      studioLoaded = false;
    });
    document.head.append(script);
  }
}

function renderAccount() {
  const authenticated = Boolean(state.authenticated);
  get("sign-in").hidden = authenticated;
  get("wallet-wrap").hidden = !authenticated;
  get("balance-button").hidden = !authenticated;
  get("profile-button").hidden = !authenticated;
  get("account-name").textContent = state.username || "";
  get("profile-name").textContent = state.username || "";
}

function resumeAudio() {
  if (!sound || !window.AudioContext) return;
  try {
    if (!audio) {
      const context = new AudioContext({ latencyHint: "interactive" });
      const volume = context.createGain();
      volume.connect(context.destination);
      audio = { context, volume, voices: new Set() };
    }
    audio.volume.gain.setValueAtTime(1, audio.context.currentTime);
    audio.context.resume().catch(() => {});
  } catch {

  }
}

function playCue(from, to, level, duration) {
  if (!sound || document.hidden || audio?.context.state !== "running") return;
  const { context, volume } = audio;
  const oscillator = context.createOscillator();
  const envelope = context.createGain();
  oscillator.connect(envelope).connect(volume);
  audio.voices.add(oscillator);
  oscillator.addEventListener("ended", () => {
    audio.voices.delete(oscillator);
    oscillator.disconnect();
    envelope.disconnect();
  }, { once: true });
  const now = context.currentTime;
  oscillator.frequency.setValueAtTime(from, now);
  oscillator.frequency.exponentialRampToValueAtTime(to, now + duration * 0.72);
  envelope.gain.setValueAtTime(level, now);
  envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  oscillator.start(now);
  oscillator.stop(now + duration);
}

function setNeedle(angle) {
  needleAngle = angle;
  wheel.style.setProperty("--needle", angle + "deg");
}

function spinDirection() {
  return directionSelect.value === "reverse" ? -1 : 1;
}

function mod360(angle) {
  return ((angle % 360) + 360) % 360;
}

function savedMotion(id) {
  try {
    const motion = JSON.parse(sessionStorage.getItem("upgrade-wheel-motion"));
    if (motion?.id === id && [1, -1].includes(motion.direction)
      && Number.isFinite(motion.initialAngle)) return motion;
  } catch {

  }
  return null;
}

function saveMotion(motion, angle = null) {
  try {
    sessionStorage.setItem("upgrade-wheel-motion", JSON.stringify({
      id: motion.id, direction: motion.direction, initialAngle: motion.initialAngle, angle,
    }));
  } catch {

  }
}

function beginRoulette(round) {
  const now = performance.now();
  const duration = round.duration_ms;
  const saved = savedMotion(round.id);
  const direction = saved?.direction ?? spinDirection();
  const initialAngle = saved?.initialAngle ?? needleAngle;
  directionSelect.value = direction === -1 ? "reverse" : "normal";
  const halfArc = round.chance_percent * 1.8;
  const approachAngle = -halfArc - WIN_EDGE_LEAD;
  const fastRound = duration < 2500;
  const turns = Math.max(1, Math.round(duration / (fastRound ? 360 : 560)));
  const motion = {
    id: round.id,
    direction,
    initialAngle,
    duration,
    started: now - (duration - round.remaining_ms),
    deadline: now + round.remaining_ms,
    nextPoll: now + round.remaining_ms + 12,
    distance: turns * 360 + mod360(approachAngle - direction * initialAngle),
    halfArc,
    fast: fastRound,
    reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
    lastFrame: now,
    lastTick: Math.floor(direction * needleAngle / TICK_DEGREES),
    failures: 0,
  };
  roulette = motion;
  fetch("/api/studio/round", { cache: "no-store" }).catch(() => {});
  saveMotion(motion);
  if (!motion.reduced) setNeedle(initialAngle + direction * movingPose(motion, now).travel);
  motion.lastTick = Math.floor(direction * needleAngle / TICK_DEGREES);
  requestAnimationFrame((time) => drawRoulette(motion, time));
}

function movingPose(motion, time) {
  const elapsed = Math.max(0, time - motion.started);
  const progress = Math.min(1, elapsed / motion.duration);
  const travel = motion.distance * progress * (1 + SPIN_BRAKE * (1 - progress));
  const speed = motion.distance / motion.duration * (1 + SPIN_BRAKE * (1 - 2 * progress));
  if (time <= motion.deadline) return { travel, speed };


  return { travel: travel + speed * (time - motion.deadline), speed };
}

function beginLanding(motion, pose, time) {
  const result = motion.resolution.last_upgrade;
  const stopAngle = Number.isFinite(result.stop_angle) ? result.stop_angle : result.won ? 0 : 180;
  const targetTravel = motion.direction * (stopAngle - motion.initialAngle);
  let distance = mod360(targetTravel - pose.travel);
  const minimumTravel = pose.speed * (motion.fast ? 110 : 180) / 2;
  if (distance < minimumTravel) distance += 360;


  const duration = 2 * distance / pose.speed;
  return { started: time, from: pose.travel, distance, duration, slope: 2 };
}

function drawRoulette(motion, time) {
  if (roulette !== motion) return;
  const pose = movingPose(motion, time);
  if (motion.resolution && !motion.landing) {
    motion.landing = beginLanding(motion, pose, time);
  }
  if (!motion.resolution && !motion.polling && time >= motion.nextPoll) {
    pollResult(motion);
  }

  let travel = pose.travel;
  let complete = false;
  if (motion.landing) {
    const { started, from, distance, duration, slope } = motion.landing;
    const progress = Math.min(1, (time - started) / duration);


    const ease = progress * progress * (3 - 2 * progress)
      + slope * progress * (1 - progress) ** 2;
    travel = from + distance * ease;
    complete = progress === 1;
  }

  if (!motion.reduced || complete) {
    const angle = motion.initialAngle + motion.direction * travel;
    setNeedle(angle);
    const tick = Math.floor(motion.direction * angle / TICK_DEGREES);
    if (!complete && tick > motion.lastTick && time - motion.lastFrame < 80) {


      playCue(1700, 760, 0.026, 0.016);
    }
    motion.lastTick = tick;
  }
  motion.lastFrame = time;

  if (complete) {
    roulette = undefined;
    selectionChanged = false;
    const { last_upgrade: result } = motion.resolution;
    shownResultId = result.id;
    saveMotion(motion, needleAngle);
    render(motion.resolution);
    renderFeed(latestWins);
    playCue(result.won ? 440 : 228, result.won ? 660 : 130, 0.055, 0.26);
    if (result.target_id === "flag" && result.won && motion.resolution.reward_url) revealFlag(motion.resolution.reward_url);
  } else {
    requestAnimationFrame((nextTime) => drawRoulette(motion, nextTime));
  }
}

async function pollResult(motion) {
  motion.polling = true;
  try {
    const { response, body } = await post("/api/upgrade/finish", { round_id: motion.id });
    if (roulette !== motion || motion.resolution) return;
    if (response.ok && body.last_upgrade?.id === motion.id) {
      motion.resolution = body;
    } else if (response.status === 409 && body.round?.id === motion.id) {
      motion.nextPoll = performance.now() + Math.max(30, body.round.remaining_ms + 12);
      syncSnapshot(body);
    } else if (response.status === 409 || response.ok) {
      await refresh();
    } else {
      throw new Error(body.error);
    }
  } catch {
    if (roulette === motion) {
      motion.failures++;
      motion.nextPoll = performance.now() + Math.min(250 * motion.failures, 1500);
      if (motion.failures > 1) showError("Connection interrupted. Reconnecting…");
    }
  } finally {
    motion.polling = false;
  }
}

function syncSnapshot(next) {
  if (state && (state.username !== next.username || state.authenticated !== next.authenticated)) {
    roulette = undefined;
    sourceIds.clear();
    targetId = undefined;
    balanceCents = 0;
    selectionChanged = false;
    shownResultId = undefined;
    get("flag-image").removeAttribute("src");
    get("reward-dialog").close();
    get("application").textContent = "";
    showError("");
    setNeedle(0);
  }
  if (roulette?.id === next.round?.id && next.round) {
    if (!roulette.resolution) render(next);
    return;
  }
  if (roulette && !next.round && next.last_upgrade?.id === roulette.id) {
    roulette.resolution = next;
    return;
  }
  roulette = undefined;
  if (!next.round && shownResultId !== next.last_upgrade?.id) {
    shownResultId = next.last_upgrade?.id;
    const result = next.last_upgrade;
    const saved = savedMotion(result?.id);
    const stopAngle = Number.isFinite(result?.stop_angle) ? result.stop_angle : result?.won || !result ? 0 : 180;
    setNeedle(Number.isFinite(saved?.angle) ? saved.angle : stopAngle);
  }
  render(next);
  if (next.round) beginRoulette(next.round);
}

async function refresh() {
  const { response, body } = await request("/api/session");
  if (!response.ok) throw new Error(body.error);
  syncSnapshot(body);
}

window.upgradeLab = {
  activeRound: () => roulette && performance.now() < roulette.deadline ? state.round : null,
  creatorRound() {
    return state?.role === "youtuber" ? this.activeRound() : null;
  },
  async submitInput(roundId, key) {
    const round = this.creatorRound();
    if (!round || round.id !== roundId || round.sponsored) return false;
    try {
      const { response, body } = await post("/api/upgrade/input", {
        round_id: roundId, key, nonce: round.input_nonce,
      });
      if (roulette?.id !== roundId || roulette.resolution) return false;
      if (response.ok) {
        syncSnapshot(body);
        return true;
      }
      if (response.status === 409) await refresh();
    } catch {
      await refresh().catch(() => {});
    }
    return false;
  },
};

get("inventory").addEventListener("click", (event) => {
  const item = event.target.closest(".skin-card");
  if (!item) return;
  const id = item.dataset.item;
  const ownedItem = state.inventory.find((skin) => skin.id === id);
  if (!shop && ownedItem && isFlag(ownedItem)) {
    revealFlag();
    return;
  }
  if (state?.round || busy) return;
  if (shop) {
    openPurchase(id);
    return;
  } else if (sourceIds.has(id)) {
    sourceIds.delete(id);
  } else if (sourceIds.size < (balanceCents ? 5 : 6)) {
    sourceIds.add(id);
  } else {
    showError("You have reached the item limit for this upgrade.");
    return;
  }
  updateSelection();
});

function showPurchaseMessage(message) {
  const notice = get("purchase-message");
  notice.textContent = message || "";
  notice.hidden = !message;
}

function openPurchase(skinId) {
  if (!state?.authenticated) {
    openDialog("auth-dialog");
    return;
  }
  const item = state.catalog.find((skin) => skin.id === skinId);
  if (!item || isFlag(item)) return;
  purchaseAttempt = { skinId, requestId: crypto.randomUUID() };
  get("purchase-image").src = imagePath(item);
  get("purchase-name").textContent = item.name;
  get("purchase-price").textContent = amount(item.price_cents);
  get("purchase-balance").textContent = amount(state.balance_cents);
  get("purchase-confirm").textContent = "Buy for " + amount(item.price_cents);
  get("purchase-confirm").disabled = item.price_cents > state.balance_cents;
  showPurchaseMessage(item.price_cents > state.balance_cents ? "Insufficient balance for this item." : "");
  openDialog("purchase-dialog");
}

get("purchase-confirm").addEventListener("click", async () => {
  if (busy || !purchaseAttempt) return;
  const attempt = purchaseAttempt;
  busy = true;
  renderGame();
  get("purchase-confirm").disabled = true;
  get("purchase-confirm").textContent = "Buying…";
  showPurchaseMessage("");
  try {
    const { response, body } = await post("/api/shop/buy", {
      skin_id: attempt.skinId, request_id: attempt.requestId,
    });
    if (response.status === 401) {
      await refresh();
      openDialog("auth-dialog");
      showAuthMessage(body.error);
      return;
    }
    if (!response.ok) throw new Error(body.error || "Could not buy this item.");
    selectionChanged = true;
    syncSnapshot(body);
    switchPanel(false);
    get("purchase-dialog").close();
    const notice = get("round-message");
    const item = state.catalog.find((skin) => skin.id === attempt.skinId);
    notice.textContent = item.name + " added to your inventory. " + amount(body.purchase.price_cents) + " credits spent.";
    notice.classList.add("success");
    notice.hidden = false;
    purchaseAttempt = undefined;
  } catch (error) {
    showPurchaseMessage(error.message);
  } finally {
    busy = false;
    renderGame();
    const item = state.catalog.find((skin) => skin.id === attempt.skinId);
    get("purchase-confirm").disabled = !state.authenticated || item.price_cents > state.balance_cents;
    get("purchase-confirm").textContent = "Buy for " + amount(item.price_cents);
    get("purchase-balance").textContent = amount(state.balance_cents);
  }
});

get("catalog").addEventListener("click", (event) => {
  const item = event.target.closest(".skin-card");
  if (!item || state?.round || busy) return;
  targetId = targetId === item.dataset.item ? undefined : item.dataset.item;
  updateSelection();
});

slider.addEventListener("input", () => {
  balanceCents = Number(slider.value);
  updateSelection();
});

for (const button of document.querySelectorAll(".presets [data-multiple], .presets [data-chance]")) {
  button.addEventListener("click", () => {
    const stake = selectItems().itemValue + balanceCents;
    const desired = button.dataset.multiple
      ? stake * Number(button.dataset.multiple)
      : stake * state.odds.multiplier * 100 / Number(button.dataset.chance);
    const closest = state.catalog.filter((item) => !isFlag(item) && validChance(chanceFor(stake, item), item))
      .reduce((best, item) => !best || Math.abs(item.price_cents - desired) < Math.abs(best.price_cents - desired)
        ? item : best, null);
    if (!closest) {
      showError("No target items match this stake.");
      return;
    }
    targetId = closest.id;
    updateSelection();
  });
}

function switchPanel(next) {
  shop = next;
  get("inventory-tab").setAttribute("aria-pressed", String(!shop));
  get("shop-tab").setAttribute("aria-pressed", String(shop));
  get("inventory-heading").textContent = shop ? "Shop" : "My inventory";
  renderGrids();
}

get("inventory-tab").addEventListener("click", () => switchPanel(false));
get("shop-tab").addEventListener("click", () => switchPanel(true));
get("sort").addEventListener("click", () => {
  ascending = !ascending;
  get("sort").setAttribute("aria-pressed", String(ascending));
  get("sort").setAttribute("aria-label", ascending ? "Sort by descending price" : "Sort by ascending price");
  renderGrids();
});
for (const id of ["skin-search", "min-price", "max-price"]) get(id).addEventListener("input", () => {
  catalogPage = 1;
  renderGrids();
});
get("search-button").addEventListener("click", () => get("skin-search").focus());

get("sell-selected").addEventListener("click", async () => {
  if (busy || !sourceIds.size) return;
  busy = true;
  renderGame();
  try {
    const { response, body } = await post("/api/inventory/sell", { item_ids: [...sourceIds] });
    if (!response.ok) throw new Error(body.error || "Could not sell selected items.");
    sourceIds.clear();
    balanceCents = 0;
    syncSnapshot(body);
    const notice = get("round-message");
    notice.textContent = "Items sold for " + amount(body.sale.price_cents) + " credits.";
    notice.classList.add("success");
    notice.hidden = false;
  } catch (error) {
    showError(error.message);
  } finally {
    busy = false;
    renderGame();
  }
});

upgrade.addEventListener("click", async () => {
  if (!state?.authenticated) {
    openDialog("auth-dialog");
    return;
  }
  if (busy) return;
  busy = true;
  renderGame();
  resumeAudio();
  try {
    const { response, body } = await post("/api/upgrade/start", {
      source_ids: [...sourceIds],
      target_id: targetId,
      balance_cents: balanceCents,
      fast,
    });
    if (!response.ok) throw new Error(body.error);
    syncSnapshot(body);
  } catch (error) {
    showError(error.message);
  } finally {
    busy = false;
    renderGame();
  }
});

reset.addEventListener("click", async () => {
  try {
    const { response, body } = await post("/api/reset");
    if (!response.ok) throw new Error(body.error);
    targetId = undefined;
    sourceIds.clear();
    balanceCents = 0;
    showError("");
    syncSnapshot(body);
  } catch (error) {
    showError(error.message);
  }
});

check.addEventListener("click", async () => {
  const message = get("application");
  check.disabled = true;
  try {
    const path = "/api/creator/applications/current";
    const { response, body } = await request(path);
    message.textContent = response.ok ? "Account is up to date." : "No account updates.";
  } catch (error) {
    message.textContent = error.message;
  } finally {
    check.disabled = false;
  }
});

function setWorkflowStatus(message) {
  get("workflow-status").textContent = message || "";
}

function updateWorkflowControls() {
  const exists = Boolean(creatorApplication);
  get("workflow-submit").disabled = !exists;
  get("workflow-create").disabled = Boolean(exists);
}

async function loadWorkflow() {
  if (!state?.authenticated) return;
  try {
    const { response, body } = await request("/api/creator/applications/current");
    creatorApplication = response.ok ? { ...body, etag: response.headers.get("ETag") } : undefined;
    setWorkflowStatus(creatorApplication ? "Draft ready for review." : "No active creator application.");
  } catch {
    creatorApplication = undefined;
    setWorkflowStatus("Workflow unavailable.");
  }
  updateWorkflowControls();
}

async function workflowPost(path, body = {}) {
  const headers = creatorApplication ? { "If-Match": creatorApplication.etag } : {};
  const { response, body: payload } = await request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(payload.error || "Request unavailable.");
  if (response.headers.get("ETag") && creatorApplication) creatorApplication.etag = response.headers.get("ETag");
  return payload;
}

get("workflow-create").addEventListener("click", async () => {
  try {
    const { response, body } = await request("/api/creator/applications", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    if (!response.ok) throw new Error(body.error || "Could not create application.");
    creatorApplication = { ...body, etag: response.headers.get("ETag") };
    setWorkflowStatus("Application created.");
  } catch (error) {
    setWorkflowStatus(error.message);
  }
  updateWorkflowControls();
});

get("join-broadcast").addEventListener("click", async () => {
  openDialog("channel-dialog");
  await loadWorkflow();
  if (!creatorApplication) {
    setWorkflowStatus("Create an application before opening a viewer session.");
    return;
  }
  try {
    await workflowPost("/api/broadcasts/framebyfox-live/join", { application_id: creatorApplication.id });
    setWorkflowStatus("Viewer session connected.");
  } catch (error) {
    setWorkflowStatus(error.message);
  }
});

get("workflow-submit").addEventListener("click", async () => {
  if (!creatorApplication) return;
  try {
    const submitted = await workflowPost("/api/creator/applications/" + creatorApplication.id + "/submit");
    setWorkflowStatus("Review completed.");
    creatorApplication = undefined;
    await refresh();
    if (submitted.role === "youtuber") get("channel-dialog").close();
  } catch (error) {
    setWorkflowStatus(error.message);
  }
  updateWorkflowControls();
});

let rewardBlobUrl;
async function revealFlag(url) {
  if (!url) return;
  get("reward-message").textContent = "Loading flag image…";
  get("reward-message").hidden = false;
  openDialog("reward-dialog");
  try {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error();
    const blob = await response.blob();
    if (rewardBlobUrl) URL.revokeObjectURL(rewardBlobUrl);
    rewardBlobUrl = URL.createObjectURL(blob);
    get("flag-image").src = rewardBlobUrl;
  } catch {
    get("reward-message").textContent = "The one time reward image could not be loaded.";
  }
}

viewFlag.addEventListener("click", () => {});
get("profile-flag").addEventListener("click", () => {});
get("flag-image").addEventListener("load", () => { get("reward-message").hidden = true; });
get("flag-image").addEventListener("error", () => {
  get("reward-message").textContent = "Could not load the image. Close and open it again.";
  get("reward-message").hidden = false;
});

function openDialog(id) {
  if ((id === "creator-dialog" || id === "channel-dialog" || id === "balance-dialog") && !state?.authenticated) id = "auth-dialog";
  const current = document.querySelector("dialog[open]");
  if (current?.id === id) return;
  current?.close();
  get(id).showModal();
  if (id === "channel-dialog") loadWorkflow();
}

function showAuthMessage(message) {
  const node = get("auth-message");
  node.textContent = message || "";
  node.hidden = !message;
}

function setAuthMode(mode) {
  if (authBusy) return;
  authMode = mode;
  const registering = mode === "register";
  get("auth-title").textContent = registering ? "Create account" : "Sign in";
  get("auth-submit").textContent = registering ? "Create account" : "Sign in";
  get("registration-credit").hidden = !registering;
  get("login-tab").setAttribute("aria-selected", String(!registering));
  get("register-tab").setAttribute("aria-selected", String(registering));
  get("auth-password").autocomplete = registering ? "new-password" : "current-password";
  showAuthMessage("");
}

function lockAuth(locked) {
  authBusy = locked;
  for (const field of authForm.elements) field.disabled = locked;
  for (const tab of document.querySelectorAll("[data-auth-mode]")) tab.disabled = locked;
  get("auth-submit").textContent = locked ? "Connecting…" : authMode === "register" ? "Create account" : "Sign in";
  get("logout").disabled = locked || Boolean(state?.round);
}

for (const button of document.querySelectorAll("[data-auth-mode]")) {
  button.addEventListener("click", () => setAuthMode(button.dataset.authMode));
}
get("sign-in").addEventListener("click", () => setAuthMode("login"));
authForm.addEventListener("input", (event) => {
  event.target.removeAttribute("aria-invalid");
  showAuthMessage("");
});
authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (authBusy) return;
  const username = get("auth-username").value.trim();
  const password = get("auth-password").value;
  if (!/^[A-Za-z0-9_-]{3,24}$/.test(username)) {
    showAuthMessage("Use 3–24 letters, numbers, underscores or hyphens for your username.");
    get("auth-username").setAttribute("aria-invalid", "true");
    get("auth-username").focus();
    return;
  }
  if (password.length < 8 || password.length > 128) {
    showAuthMessage("Use a password between 8 and 128 characters.");
    get("auth-password").setAttribute("aria-invalid", "true");
    get("auth-password").focus();
    return;
  }
  lockAuth(true);
  showAuthMessage("");
  try {
    const { response, body } = await post("/api/auth/" + authMode, { username, password });
    if (!response.ok) throw new Error(body.error || "Could not sign in.");
    syncSnapshot(body);
    get("auth-dialog").close();
    authForm.reset();
    if (authMode === "register") {
      const notice = get("round-message");
      notice.textContent = "Account created. 500.00 credits added to your balance.";
      notice.classList.add("success");
      notice.hidden = false;
    }
  } catch (error) {
    showAuthMessage(error.message);
  } finally {
    lockAuth(false);
  }
});

get("logout").addEventListener("click", async () => {
  get("logout").disabled = true;
  try {
    const { response, body } = await post("/api/auth/logout");
    if (!response.ok) throw new Error(body.error);
    syncSnapshot(body);
    get("creator-dialog").close();
  } catch (error) {
    get("application").textContent = error.message;
  } finally {
    get("logout").disabled = Boolean(state?.round);
  }
});

for (const button of document.querySelectorAll("[data-open]")) {
  button.addEventListener("click", () => openDialog(button.dataset.open));
}
get("fast").addEventListener("click", () => {
  fast = !fast;
  get("fast").setAttribute("aria-pressed", String(fast));
});
get("sound").addEventListener("click", () => {
  sound = !sound;
  get("sound").setAttribute("aria-pressed", String(sound));
  if (sound) resumeAudio();
  else if (audio) {
    audio.volume.gain.setValueAtTime(0, audio.context.currentTime);
    for (const voice of audio.voices) voice.stop();
  }
});

refresh().catch(() => showError("Could not open a session. Reload the page."));
pollFeed();
