// Labneh Bros daily games. Everything is seeded by the date, so everyone gets the same puzzles each day.
{
const $ = s => document.querySelector(s);
const esc = v => String(v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ---------- day, randomness, storage ----------
const pad = n => String(n).padStart(2, "0");
const keyOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const now = new Date();
const TODAY = keyOf(now);
const YESTERDAY = keyOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
const DAY = Math.max(1, Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(2026, 11, 1)) / 864e5) + 1);
const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const shuffle = (a, r) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const store = {
  get(k, d) { try { const v = localStorage.getItem("lb_" + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem("lb_" + k, JSON.stringify(v)); } catch (e) {} }
};
document.querySelectorAll(".daynum").forEach(el => el.textContent = "#" + DAY);

// streaks: one result per game per day
function record(game, won, score) {
  const st = store.get("stats_" + game, { played: 0, wins: 0, streak: 0, maxStreak: 0, best: 0, last: "" });
  if (st.last !== TODAY) {
    st.played++;
    if (won) { st.wins++; st.streak = st.last === YESTERDAY && st.streak > 0 ? st.streak + 1 : 1; }
    else st.streak = 0;
    st.maxStreak = Math.max(st.maxStreak, st.streak);
    st.last = TODAY;
  }
  if (score != null) st.best = Math.max(st.best || 0, score);
  store.set("stats_" + game, st);
  showStats(game);
  markDone();
}
function showStats(game) {
  const st = store.get("stats_" + game, null);
  const el = document.getElementById(game + "-stats");
  if (!st || !el) return;
  const items = [["played", st.played], [game === "chips" ? "best ever" : game === "word" ? "win %" : "best", game === "word" ? Math.round(100 * st.wins / Math.max(1, st.played)) : st.best], ["streak", st.streak], ["max streak", st.maxStreak]];
  el.innerHTML = items.map(([l, v]) => `<div><b>${esc(v)}</b>${esc(l)}</div>`).join("");
}

// share result: copy text
function shareBtn(text) {
  const b = document.createElement("button");
  b.className = "btn"; b.type = "button"; b.textContent = "copy my result";
  b.addEventListener("click", () => {
    const done = t => { b.textContent = t; setTimeout(() => b.textContent = "copy my result", 1600); };
    try { navigator.clipboard.writeText(text + "\nlabnehbros.com/games.html").then(() => done("copied!"), () => done("couldn't copy")); }
    catch (e) { done("couldn't copy"); }
  });
  return b;
}

// countdown to the next puzzles
const nextIn = $("#next-in");
const tick = () => {
  const n = new Date(), m = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1);
  const s = Math.max(0, Math.floor((m - n) / 1000));
  nextIn.textContent = `Next ones in ${Math.floor(s / 3600)}h ${pad(Math.floor(s / 60) % 60)}m.`;
};
tick(); setInterval(tick, 30000);

// ---------- tabs ----------
const tabs = [...document.querySelectorAll(".gtab")];
let current = "word";
function show(g) {
  if (!document.getElementById(g)) g = "word";
  current = g;
  tabs.forEach(t => t.setAttribute("aria-selected", t.dataset.g === g));
  document.querySelectorAll(".game").forEach(p => p.classList.toggle("on", p.id === g));
  if (g === "chips") chipFight.resize();
}
tabs.forEach(t => t.addEventListener("click", () => { history.replaceState(null, "", "#" + t.dataset.g); show(t.dataset.g); }));
function markDone() {
  for (const t of tabs) {
    const st = store.get("stats_" + t.dataset.g, null);
    const b = t.querySelector("b");
    let tag = b.querySelector(".done");
    if (st && st.last === TODAY) { if (!tag) { tag = document.createElement("span"); tag.className = "done"; tag.textContent = "done"; b.appendChild(tag); } }
  }
}

// =====================================================================
// 1. STRAINER: guess the five-letter food word
// =====================================================================
const ANSWERS = shuffle(["OLIVE", "THYME", "HONEY", "BREAD", "GUAVA", "LEMON", "CREAM", "SUMAC", "TANGY", "SPOON", "PLATE", "SPICE", "WHEAT", "TOAST", "BAGEL", "CHIPS", "DATES", "MANGO", "BEETS", "BASIL", "CUMIN", "CHILI", "ONION", "APPLE", "BERRY", "MELON", "PEACH", "SCOOP", "SWIRL", "DOUGH", "FLOUR", "SUGAR", "CRUMB", "SALAD", "KNIFE", "TABLE", "FEAST", "LUNCH", "BROTH", "CREPE", "NUTTY", "CRISP", "FRESH", "SAUCE", "PASTE", "HERBS", "ROAST", "GRILL", "WRAPS", "PEARS", "WHISK", "JUICE", "LIMES", "GRAPE", "PLUMS", "CURDS", "DAIRY", "MINTY", "SALTY", "SWEET", "SNACK", "MEALS", "PITAS", "CHEFS", "OVENS"].filter(w => w.length === 5), rng(2026));
const ANSWER = ANSWERS[(DAY - 1) % ANSWERS.length];
const w = store.get("word_" + TODAY, { guesses: [], done: false, won: false });
let typing = "";
const grid = $("#w-grid"), kbd = $("#w-kbd"), wmsg = $("#w-msg"), wend = $("#w-end");

function score(guess) {
  const res = Array(5).fill("x"), left = {};
  for (let i = 0; i < 5; i++) { if (guess[i] === ANSWER[i]) res[i] = "g"; else left[ANSWER[i]] = (left[ANSWER[i]] || 0) + 1; }
  for (let i = 0; i < 5; i++) if (res[i] !== "g" && left[guess[i]]) { res[i] = "y"; left[guess[i]]--; }
  return res;
}
function drawGrid(revealRow) {
  let html = "";
  for (let r = 0; r < 6; r++) {
    const g = w.guesses[r], live = r === w.guesses.length && !w.done;
    const letters = g || (live ? typing.padEnd(5) : "     ");
    const res = g ? score(g) : null;
    html += `<div class="wrow" data-r="${r}">` + [...letters].map((ch, i) => {
      const cls = res ? res[i] : ch.trim() ? "f" : "";
      const lab = res ? `${ch}, ${{ g: "right spot", y: "wrong spot", x: "not in word" }[res[i]]}` : ch.trim();
      return `<div class="tile ${cls}" style="--i:${r === revealRow ? i : 0}" aria-label="${esc(lab)}">${esc(ch.trim())}</div>`;
    }).join("") + "</div>";
  }
  grid.innerHTML = html;
}
function drawKeys() {
  const best = {};
  const rank = { g: 3, y: 2, x: 1 };
  for (const g of w.guesses) score(g).forEach((s, i) => { if (!best[g[i]] || rank[s] > rank[best[g[i]]]) best[g[i]] = s; });
  const rows = ["QWERTYUIOP", "ASDFGHJKL", "+ZXCVBNM-"];
  kbd.innerHTML = rows.map(r => `<div class="krow">${[...r].map(k =>
    k === "+" ? `<button class="key wide" type="button" data-k="ENTER">enter</button>` :
    k === "-" ? `<button class="key wide" type="button" data-k="BACK" aria-label="delete">del</button>` :
    `<button class="key ${best[k] || ""}" type="button" data-k="${k}">${k}</button>`).join("")}</div>`).join("");
}
function wordEnd() {
  wend.innerHTML = "";
  if (!w.done) return;
  const p = document.createElement("p");
  p.className = "gmsg";
  p.textContent = w.won ? `Got it in ${w.guesses.length}!` : `The word was ${ANSWER}.`;
  const grid = w.guesses.map(g => score(g).map(s => ({ g: "🟩", y: "🟨", x: "⬜" }[s])).join("")).join("\n");
  wend.append(p, shareBtn(`Labneh Bros Strainer #${DAY} ${w.won ? w.guesses.length : "X"}/6\n${grid}`));
  kbd.hidden = true;
}
function say(t) { wmsg.textContent = t; clearTimeout(say.t); say.t = setTimeout(() => { if (!w.done) wmsg.textContent = ""; }, 1800); }
function press(k) {
  if (w.done) return;
  if (k === "BACK") typing = typing.slice(0, -1);
  else if (k === "ENTER") {
    if (typing.length < 5 || !/[AEIOUY]/.test(typing)) {
      say(typing.length < 5 ? "Not enough letters" : "That's not a word");
      const row = grid.querySelector(`[data-r="${w.guesses.length}"]`);
      row.classList.remove("shake"); void row.offsetWidth; row.classList.add("shake");
      return;
    }
    w.guesses.push(typing); typing = "";
    if (w.guesses[w.guesses.length - 1] === ANSWER) { w.done = true; w.won = true; }
    else if (w.guesses.length === 6) w.done = true;
    store.set("word_" + TODAY, w);
    drawGrid(w.guesses.length - 1); drawKeys();
    if (w.done) {
      wmsg.textContent = w.won ? ["Chef's kiss!", "Brilliant!", "Nicely strained!", "Tasty!", "Nice!", "Phew!"][w.guesses.length - 1] : "So close.";
      record("word", w.won);
      setTimeout(wordEnd, 700);
    }
    return;
  } else if (/^[A-Z]$/.test(k) && typing.length < 5) typing += k;
  drawGrid(-1);
}
kbd.addEventListener("click", e => { const b = e.target.closest(".key"); if (b) { b.blur(); press(b.dataset.k); } });
document.addEventListener("keydown", e => {
  if (current !== "word" || e.ctrlKey || e.metaKey || e.altKey) return;
  const tg = e.target instanceof Element ? e.target : document.body;
  if (tg.closest("input,textarea,select")) return;
  if (e.key === "Enter" && tg.closest("button,a")) return;
  const k = e.key === "Enter" ? "ENTER" : e.key === "Backspace" ? "BACK" : e.key.toUpperCase();
  if (k === "ENTER" || k === "BACK" || /^[A-Z]$/.test(k)) { e.preventDefault(); press(k); }
});
drawGrid(-1); drawKeys(); wordEnd();
if (w.done) wmsg.textContent = w.won ? "You got today's word." : "Better luck tomorrow.";

// =====================================================================
// 2. TRIVIA
// =====================================================================
const QUESTIONS = [
  { q: "Labneh is made by straining what?", a: "Yogurt", w: ["Cream", "Milk", "Butter"], why: "Labneh is yogurt strained until most of the liquid drains out, which leaves it thick and spreadable." },
  { q: "What's the liquid that drains out of yogurt as it becomes labneh?", a: "Whey", w: ["Curd", "Brine", "Casein"], why: "Whey is the watery part of milk. Strain it out and the yogurt gets thicker and tangier." },
  { q: "Which of these is a classic za'atar ingredient?", a: "Sumac", w: ["Cinnamon", "Nutmeg", "Saffron"], why: "Za'atar blends usually combine dried thyme or oregano, sumac, toasted sesame seeds and salt." },
  { q: "What does sumac taste like?", a: "Tart and lemony", w: ["Sweet like honey", "Smoky", "Bitter like coffee"], why: "Ground sumac berries are bright and sour, which is why they're so good on rich labneh." },
  { q: "What's the classic thing to pour over a plate of labneh?", a: "Olive oil", w: ["Maple syrup", "Soy sauce", "Vinegar"], why: "A pool of good olive oil and a sprinkle of za'atar is how labneh is served all over the Levant." },
  { q: "Labneh rolled into balls is traditionally kept in what?", a: "Olive oil", w: ["Honey", "Vinegar", "Salt water"], why: "Firm labneh balls stored in olive oil are a Levantine pantry staple. There's a recipe on our How to eat it page." },
  { q: "What tree is on the flag of Lebanon?", a: "A cedar", w: ["A palm", "An olive tree", "An oak"], why: "The Lebanon cedar sits in the middle of the flag, between two red stripes." },
  { q: "What is the capital of Syria?", a: "Damascus", w: ["Aleppo", "Beirut", "Amman"], why: "Damascus is often called one of the oldest continuously inhabited cities in the world." },
  { q: "What is the capital of Lebanon?", a: "Beirut", w: ["Tripoli", "Byblos", "Damascus"], why: "Beirut sits on Lebanon's Mediterranean coast." },
  { q: "The flatbread topped with za'atar and olive oil, a Lebanese breakfast favorite, is called:", a: "Man'oushe", w: ["Naan", "Focaccia", "Arepa"], why: "Man'oushe (plural manakish) is often eaten for breakfast, and often with labneh." },
  { q: "The word labneh comes from the Arabic 'laban'. What does laban mean?", a: "Milk or yogurt", w: ["Cheese", "Bread", "Breakfast"], why: "Depending on the region, laban means milk or yogurt. Labneh is the strained version." },
  { q: "Which of these countries is NOT part of the Levant?", a: "Morocco", w: ["Lebanon", "Syria", "Jordan"], why: "Morocco is in North Africa. The Levant is the eastern Mediterranean, including Lebanon, Syria and Jordan." },
  { q: "Hummus is mostly made from what?", a: "Chickpeas", w: ["Lentils", "Fava beans", "White beans"], why: "Chickpeas, blended with tahini, lemon and garlic." },
  { q: "Tahini is a paste made from what?", a: "Sesame seeds", w: ["Peanuts", "Almonds", "Sunflower seeds"], why: "Ground sesame seeds. It's in hummus, baba ghanoush and plenty of desserts." },
  { q: "Cream cheese is made mainly from what?", a: "Milk and cream", w: ["Strained yogurt", "Coconut milk", "Butter"], why: "Cream cheese starts with milk and cream, which is why it tends to be higher in fat than labneh." },
  { q: "Why does labneh taste tangier than cream cheese?", a: "It's made from cultured yogurt", w: ["It has added vinegar", "It's aged for months", "It's made with lemon juice"], why: "The cultures that turn milk into yogurt make it tangy, and straining concentrates that flavor." },
  { q: "In Colombia, sweet guava paste is often called:", a: "Bocadillo", w: ["Sancocho", "Bandeja", "Arepa"], why: "Bocadillo is a beloved Colombian guava sweet, often eaten with fresh cheese." },
  { q: "What is the capital of Puerto Rico?", a: "San Juan", w: ["Ponce", "Mayagüez", "Bayamón"], why: "Lenny and Luiz went to school together in Puerto Rico, where Luiz's mom's labneh first won over a lunch table." },
  { q: "Cali, Colombia, where Nico grew up, calls itself the world capital of what?", a: "Salsa dancing", w: ["Coffee", "Emeralds", "Cycling"], why: "Cali is known as la capital mundial de la salsa." },
  { q: "What is Georgia Tech's mascot?", a: "Buzz the Yellow Jacket", w: ["Uga the bulldog", "Aubie the tiger", "Big Al the elephant"], why: "Buzz! Labneh Bros was started by three Yellow Jackets." },
  { q: "Truffles are a kind of what?", a: "Fungus", w: ["Root vegetable", "Nut", "Seaweed"], why: "Truffles are fungi that grow underground near tree roots. Our Honey Truffle flavor pairs them with honey." },
  { q: "Which Labneh Bros flavor was retired because its main ingredient got too expensive?", a: "Beetroot Lemon", w: ["Honey Truffle", "Guava", "Original"], why: "Beet prices went up and Beetroot Lemon had to go. Gone, but not forgotten." },
  { q: "Which Georgia Tech program is Labneh Bros using as its launchpad?", a: "The Food and Beverage Accelerator", w: ["The Midnight Snack Lab", "The Dorm Kitchen Program", "The Space Food Institute"], why: "GT.FBA, Georgia Tech's award-winning Food and Beverage Accelerator." },
  { q: "Luiz's family moved from the Levant to Brazil. What's Brazil's main language?", a: "Portuguese", w: ["Spanish", "French", "Italian"], why: "Luiz speaks Portuguese, Spanish, French and English." }
];
const TR = rng(DAY * 7919 + 17);
const TODAYQ = shuffle(QUESTIONS, TR).slice(0, 5).map(q => ({ ...q, opts: shuffle([q.a, ...q.w], TR) }));
const t = store.get("trivia_" + TODAY, { picks: [] });
const tbody = $("#t-body"), tdots = $("#t-dots");
function drawTrivia() {
  const i = t.picks.length;
  tdots.innerHTML = TODAYQ.map((q, k) => `<i class="${k < i ? (t.picks[k] === q.a ? "r" : "w") : ""}"></i>`).join("");
  if (i >= 5) {
    const right = TODAYQ.filter((q, k) => t.picks[k] === q.a).length;
    tbody.innerHTML = `<p class="qtext" style="text-align:center">You got ${right} of 5.</p><p class="gmsg">${["Time to study up.", "A start.", "Not bad.", "Solid!", "So close to perfect.", "Perfect. Honorary bro."][right]}</p><div class="gend"></div>`;
    tbody.querySelector(".gend").append(shareBtn(`Labneh Bros Trivia #${DAY} ${right}/5\n${TODAYQ.map((q, k) => t.picks[k] === q.a ? "🟩" : "🟥").join("")}`));
    return;
  }
  const q = TODAYQ[i];
  tbody.innerHTML = `<p class="qnum">Question ${i + 1} of 5</p><p class="qtext">${esc(q.q)}</p><div class="answers">${q.opts.map(o => `<button class="ans" type="button">${esc(o)}</button>`).join("")}</div><div id="t-after"></div>`;
  tbody.querySelectorAll(".ans").forEach(b => b.addEventListener("click", () => {
    const pick = b.textContent;
    tbody.querySelectorAll(".ans").forEach(x => { x.disabled = true; if (x.textContent === q.a) x.classList.add("right"); });
    if (pick !== q.a) b.classList.add("wrong");
    t.picks.push(pick); store.set("trivia_" + TODAY, t);
    if (t.picks.length === 5) record("trivia", true, TODAYQ.filter((q, k) => t.picks[k] === q.a).length);
    tdots.innerHTML = TODAYQ.map((q, k) => `<i class="${k < t.picks.length ? (t.picks[k] === q.a ? "r" : "w") : ""}"></i>`).join("");
    const after = $("#t-after");
    after.innerHTML = `<div class="why tape"><b>${pick === q.a ? "Right!" : "Not quite."}</b> ${esc(q.why)}</div><div class="gend"><button class="btn ink" type="button">${t.picks.length === 5 ? "see my score" : "next question"}</button></div>`;
    const nb = after.querySelector("button"); nb.addEventListener("click", drawTrivia); nb.focus();
  }));
}
drawTrivia();

// =====================================================================
// 3. SCRAMBLE
// =====================================================================
const WORDS = ["ZAATAR", "TAHINI", "HUMMUS", "OLIVE", "SUMAC", "PITA", "BAGEL", "GUAVA", "TRUFFLE", "HONEY", "YOGURT", "LEMON", "CUCUMBER", "PARSLEY", "TOMATO", "MINT", "WHEY", "CREAM", "GARLIC", "SESAME", "CHICKPEA", "FALAFEL", "LENTIL", "PISTACHIO", "SAFFRON", "CARDAMOM", "OREGANO", "THYME", "BEETROOT", "SPREAD", "CRACKER", "STRAIN", "BREAKFAST", "SCHMEAR", "ALMOND", "WALNUT", "DILL", "FIGS", "POMEGRANATE", "CINNAMON", "MANGO", "RADISH"];
const SR = rng(DAY * 104729 + 3);
const SWORDS = shuffle(WORDS, SR).slice(0, 5).sort((a, b) => a.length - b.length).map(word => {
  let s = word;
  for (let k = 0; k < 20 && s === word; k++) s = shuffle([...word], SR).join("");
  return { word, mixed: s };
});
const sc = store.get("scramble_" + TODAY, { i: 0, hints: 0, res: [], start: 0, end: 0 });
const sbody = $("#s-body");
const fmt = ms => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${pad(s % 60)}`; };
const total = () => sc.res.reduce((a, r) => a + r.pts, 0);
let stimer = 0;
function drawScramble() {
  clearInterval(stimer);
  if (!sc.start) {
    sbody.innerHTML = `<p class="qtext" style="text-align:center">Five words. Fastest time wins bragging rights.</p><p class="small" style="text-align:center">3 points each, minus 1 for every hint. The clock starts when you do.</p><div class="gend"><button class="btn ink" type="button" id="s-go">start</button></div>`;
    $("#s-go").addEventListener("click", () => { sc.start = Date.now(); store.set("scramble_" + TODAY, sc); drawScramble(); });
    return;
  }
  if (sc.i >= 5) {
    const time = fmt(sc.end - sc.start);
    sbody.innerHTML = `<p class="qtext" style="text-align:center">${total()} of 15 points in ${time}</p><p class="small" style="text-align:center">${SWORDS.map((s, k) => `${esc(s.word)} (${sc.res[k].pts})`).join(" · ")}</p><div class="gend"></div>`;
    sbody.querySelector(".gend").append(shareBtn(`Labneh Bros Scramble #${DAY} ${total()}/15 in ${time}\n${sc.res.map(r => ["🟥", "🟧", "🟨", "🟩"][r.pts]).join("")}`));
    return;
  }
  const cur = SWORDS[sc.i];
  const shown = cur.word.slice(0, sc.hints);
  sbody.innerHTML = `
    <div class="sbar"><span>word ${sc.i + 1} of 5 · ${cur.word.length} letters</span><span>score ${total()} · <span id="s-clock">${fmt(Date.now() - sc.start)}</span></span></div>
    <p class="scr" aria-label="Scrambled letters: ${esc([...cur.mixed].join(" "))}">${[...cur.mixed].map((c, k) => `<span style="--i:${k}">${esc(c)}</span>`).join("")}</p>
    <p class="hintline">${sc.hints ? `starts with <b>${esc(shown)}</b>` : ""}</p>
    <form class="sform" id="s-form" autocomplete="off">
      <input type="text" id="s-in" aria-label="Your answer" maxlength="${cur.word.length + 2}" autocapitalize="characters" spellcheck="false">
      <button class="btn ink" type="submit">check</button>
      <button class="btn" type="button" id="s-hint" ${sc.hints >= 2 ? "disabled" : ""}>hint</button>
      <button class="btn" type="button" id="s-skip">skip</button>
    </form>
    <p class="gmsg" id="s-msg" aria-live="polite"></p>`;
  const input = $("#s-in");
  input.focus({ preventScroll: true });
  stimer = setInterval(() => { const c = $("#s-clock"); if (c) c.textContent = fmt(Date.now() - sc.start); }, 1000);
  const next = pts => {
    sc.res.push({ pts }); sc.i++; sc.hints = 0;
    if (sc.i >= 5) { sc.end = Date.now(); record("scramble", true, total()); }
    store.set("scramble_" + TODAY, sc); drawScramble();
  };
  $("#s-form").addEventListener("submit", e => {
    e.preventDefault();
    const guess = input.value.toUpperCase().replace(/[^A-Z]/g, "");
    if (guess === cur.word) next(Math.max(1, 3 - sc.hints));
    else { $("#s-msg").textContent = "Not quite. Try again."; input.select(); }
  });
  $("#s-hint").addEventListener("click", () => { sc.hints = Math.min(2, sc.hints + 1); store.set("scramble_" + TODAY, sc); drawScramble(); });
  $("#s-skip").addEventListener("click", () => { $("#s-msg").textContent = cur.word; setTimeout(() => next(0), 900); });
}
drawScramble();

// =====================================================================
// 4. CHIP FIGHT
// =====================================================================
const chipFight = (() => {
  const cv = $("#c-canvas"), ctx = cv.getContext("2d"), arena = $("#arena");
  const over = $("#c-over"), playBtn = $("#c-play");
  const INK = "#151515", RED = "#c2272d", CHIP = "#e8c983", OIL = "#c99a1c";
  const day = store.get("chips_" + TODAY, { best: 0, tries: 0 });
  let W = 0, H = 0, R = 0, cx = 0, cy = 0, dpr = 1;
  let state = "idle", hands = [], chips = [], score = 0, clock = 0, nextSpawn = 0, spawned = 0, r = null, last = 0, raf = 0;

  function resize() {
    const b = arena.getBoundingClientRect();
    if (!b.width) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = b.width; H = b.height; cx = W / 2; cy = H / 2; R = Math.min(W, H) / 2;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }
  const ro = new ResizeObserver(resize); ro.observe(arena);

  const edge = a => Math.min(Math.abs((W / 2) / (Math.cos(a) || 1e-6)), Math.abs((H / 2) / (Math.sin(a) || 1e-6))) / R;
  const resetChips = () => { chips = Array.from({ length: 8 }, (_, i) => i * Math.PI / 4 + Math.PI / 8); };
  resetChips();

  function hud() {
    $("#c-chips").textContent = "chips: " + chips.length;
    $("#c-score").textContent = "swatted: " + score;
    $("#c-best").textContent = "today's best: " + day.best;
  }
  function start() {
    r = rng(DAY * 31337 + 11);
    hands = []; resetChips(); score = 0; clock = 0; spawned = 0; nextSpawn = .2;
    state = "play"; over.hidden = true; hud();
    last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(step);
  }
  function end() {
    state = "over";
    day.tries++; day.best = Math.max(day.best, score); store.set("chips_" + TODAY, day);
    record("chips", true, score);
    hud();
    $("#c-title").textContent = score >= day.best && score > 0 ? `New best: ${score}!` : "They got all the chips!";
    $("#c-text").textContent = `You swatted ${score} hand${score === 1 ? "" : "s"}. Today's best: ${day.best}. Same hands for everyone today, so challenge your friends.`;
    playBtn.textContent = "play again";
    const sh = $("#c-share"); sh.innerHTML = ""; sh.append(shareBtn(`Labneh Bros Chip Fight #${DAY}: I swatted ${day.best} hands 🖐️`));
    over.hidden = false;
  }
  function step(t) {
    const dt = Math.min(.05, (t - last) / 1000); last = t;
    if (state !== "play") return;
    clock += dt;
    if (clock >= nextSpawn) {
      spawned++;
      const a = r() * Math.PI * 2;
      hands.push({ a, d: edge(a) + .08, v: Math.min(.95, .4 + spawned * .013) * (.85 + r() * .3), out: false, carry: false, pow: 0 });
      nextSpawn = clock + Math.max(.42, 1.35 * Math.pow(.962, spawned)) * (.75 + r() * .5);
    }
    for (const h of hands) {
      h.pow = Math.max(0, h.pow - dt);
      if (!h.out) {
        h.d -= h.v * dt;
        if (h.d <= .5 && chips.length) {
          let k = 0, bestDiff = 9;
          chips.forEach((c, i) => { const diff = Math.abs(Math.atan2(Math.sin(c - h.a), Math.cos(c - h.a))); if (diff < bestDiff) { bestDiff = diff; k = i; } });
          chips.splice(k, 1); h.out = true; h.carry = true; hud();
        }
      } else h.d += 1.5 * dt;
    }
    hands = hands.filter(h => !(h.out && h.d > edge(h.a) + .5));
    draw();
    if (!chips.length) { setTimeout(end, 500); state = "ending"; draw(); return; }
    raf = requestAnimationFrame(step);
  }
  function hit(e) {
    if (state !== "play") return;
    e.preventDefault();
    const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    const rad = Math.max(R * .16, 30);
    let target = null, bd = 1e9;
    for (const h of hands) {
      if (h.out) continue;
      const hx = cx + Math.cos(h.a) * h.d * R, hy = cy + Math.sin(h.a) * h.d * R;
      const dd = Math.hypot(hx - x, hy - y);
      if (dd < rad && dd < bd) { bd = dd; target = h; }
    }
    if (target) { target.out = true; target.pow = .3; score++; hud(); }
  }
  cv.addEventListener("pointerdown", hit);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && state === "play") {
      state = "paused"; $("#c-title").textContent = "Paused"; $("#c-text").textContent = "The hands are waiting."; playBtn.textContent = "resume"; $("#c-share").innerHTML = ""; over.hidden = false;
    }
  });
  playBtn.addEventListener("click", () => {
    if (state === "paused") { state = "play"; over.hidden = true; last = performance.now(); raf = requestAnimationFrame(step); }
    else start();
  });

  // ---- drawing ----
  function chip(x, y, s, rot) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.beginPath(); ctx.moveTo(0, -s); ctx.quadraticCurveTo(s * .2, -s * .1, s * .9, s * .6); ctx.quadraticCurveTo(0, s * .8, -s * .9, s * .6); ctx.quadraticCurveTo(-s * .2, -s * .1, 0, -s); ctx.closePath();
    ctx.fillStyle = CHIP; ctx.fill(); ctx.lineWidth = Math.max(2, R * .012); ctx.strokeStyle = INK; ctx.stroke();
    ctx.restore();
  }
  function hand(h) {
    const x = cx + Math.cos(h.a) * h.d * R, y = cy + Math.sin(h.a) * h.d * R, u = R;
    ctx.save(); ctx.translate(x, y); ctx.rotate(h.a);
    ctx.lineJoin = "round"; ctx.lineCap = "round"; ctx.strokeStyle = INK; ctx.lineWidth = Math.max(2.5, u * .014);
    // arm (sleeve) running outward
    ctx.beginPath(); ctx.moveTo(u * .05, -u * .055); ctx.lineTo(u * 2.5, -u * .07); ctx.lineTo(u * 2.5, u * .07); ctx.lineTo(u * .05, u * .055); ctx.closePath();
    ctx.fillStyle = "#fff"; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(u * .16, -u * .06); ctx.lineTo(u * .16, u * .06); ctx.stroke();
    // fingers reaching toward the bowl
    const ol = Math.max(2.5, u * .014), fw = Math.max(10, u * .046);
    for (const fy of [-.05, -.017, .017, .05]) {
      ctx.beginPath(); ctx.moveTo(0, u * fy); ctx.lineTo(-u * .08, u * fy * 1.15);
      ctx.lineWidth = fw; ctx.strokeStyle = INK; ctx.stroke();
      ctx.lineWidth = fw - 2 * ol; ctx.strokeStyle = "#fff"; ctx.stroke();
    }
    // palm
    ctx.beginPath(); ctx.ellipse(u * .02, 0, u * .065, u * .075, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#fff"; ctx.fill(); ctx.lineWidth = Math.max(2.5, u * .014); ctx.strokeStyle = INK; ctx.stroke();
    // thumb
    ctx.beginPath(); ctx.moveTo(u * .02, u * .07); ctx.quadraticCurveTo(-u * .02, u * .11, -u * .05, u * .085); ctx.stroke();
    ctx.restore();
    if (h.carry) chip(cx + Math.cos(h.a) * (h.d - .06) * R, cy + Math.sin(h.a) * (h.d - .06) * R, R * .06, h.a);
    if (h.pow > 0) {
      ctx.save(); ctx.translate(x, y); ctx.strokeStyle = RED; ctx.lineWidth = Math.max(3, R * .018); ctx.lineCap = "round";
      for (let k = 0; k < 7; k++) { const a = k * Math.PI * 2 / 7; ctx.beginPath(); ctx.moveTo(Math.cos(a) * R * .1, Math.sin(a) * R * .1); ctx.lineTo(Math.cos(a) * R * .17, Math.sin(a) * R * .17); ctx.stroke(); }
      ctx.restore();
    }
  }
  function draw() {
    if (!W) return;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "rgba(0,0,0,.035)";
    for (let x = 11; x < W; x += 22) for (let y = 11; y < H; y += 22) ctx.fillRect(x, y, 1.6, 1.6);
    // bowl
    const br = R * .32;
    ctx.beginPath(); ctx.ellipse(cx + R * .02, cy + R * .03, br, br, 0, 0, Math.PI * 2); ctx.fillStyle = "rgba(0,0,0,.08)"; ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy, br, 0, Math.PI * 2); ctx.fillStyle = "#fff"; ctx.fill(); ctx.lineWidth = Math.max(3, R * .016); ctx.strokeStyle = INK; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, br * .78, 0, Math.PI * 2); ctx.fillStyle = "#f7f3ea"; ctx.fill(); ctx.lineWidth = Math.max(2, R * .01); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, br * .5, .3, 5.6); ctx.arc(cx, cy, br * .28, 5.6, .6, true); ctx.strokeStyle = OIL; ctx.lineWidth = Math.max(3, R * .02); ctx.lineCap = "round"; ctx.stroke();
    ctx.fillStyle = "#5d6b2a";
    for (let k = 0; k < 14; k++) { const a = k * 2.4, d = br * (.15 + (k % 5) * .12); ctx.beginPath(); ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, Math.max(1.5, R * .008), 0, Math.PI * 2); ctx.fill(); }
    // chips
    for (const c of chips) chip(cx + Math.cos(c) * R * .44, cy + Math.sin(c) * R * .44, R * .075, c + Math.PI / 2);
    // hands
    if (state === "idle") {
      for (const a of [-.5, 2.5]) hand({ a, d: .72, pow: 0, carry: false });
    } else for (const h of hands) hand(h);
  }
  hud();
  if (day.best) { $("#c-text").textContent = `Today's best so far: ${day.best}. Same hands for everyone today. Beat it.`; }
  return { resize };
})();

// ---------- boot ----------
["word", "trivia", "scramble", "chips"].forEach(showStats);
markDone();
show(location.hash.slice(1) || "word");
addEventListener("hashchange", () => show(location.hash.slice(1)));
}
