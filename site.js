// Shared behaviour for every Labneh Bros page.
{
// Only used if the Google Sheet can't be reached: the visitor gets a pre-filled email to this address instead.
const FORM_TO = "lenny@labnehbros.com";

const yr = document.getElementById("yr");
if (yr) yr.textContent = new Date().getFullYear();

// copy-to-clipboard buttons
document.addEventListener("click", e => {
  const btn = e.target.closest(".copy");
  if (!btn) return;
  const orig = btn.dataset.label || (btn.dataset.label = btn.textContent);
  const done = t => { btn.textContent = t; setTimeout(() => btn.textContent = orig, 1400); };
  try { navigator.clipboard.writeText(btn.dataset.copy).then(() => done("copied!"), () => done("select it")); }
  catch (err) { done("select it"); }
});

// phone menu: one "menu" tape that opens the nav links
const navEl = document.querySelector("nav");
const navList = navEl && navEl.querySelector("ul");
if (navList) {
  navList.id = navList.id || "navlinks";
  const tog = document.createElement("button");
  tog.type = "button"; tog.className = "navtoggle tape";
  tog.setAttribute("aria-controls", navList.id); tog.setAttribute("aria-expanded", "false");
  tog.innerHTML = '<svg viewBox="0 0 22 16" aria-hidden="true"><path d="M2 2.5 Q11 1 20 2.8 M2 8 Q11 9.3 20 7.6 M2 13.6 Q11 12.4 20 14"/></svg>menu';
  navEl.insertBefore(tog, navList);
  const setOpen = on => { navEl.classList.toggle("open", on); tog.setAttribute("aria-expanded", String(on)); };
  tog.addEventListener("click", () => setOpen(!navEl.classList.contains("open")));
  navList.addEventListener("click", e => { if (e.target.closest("a")) setOpen(false); });
  document.addEventListener("click", e => { if (!navEl.contains(e.target)) setOpen(false); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && navEl.classList.contains("open")) { setOpen(false); tog.focus(); } });
}

// tape headings slap on, doodles draw themselves, as they scroll into view
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
if (!reduce && "IntersectionObserver" in window) {
  const io = new IntersectionObserver(es => {
    for (const en of es) {
      if (!en.isIntersecting) continue;
      const el = en.target;
      el.classList.add(el.classList.contains("tapehead") ? "slap" : "ink");
      io.unobserve(el);
    }
  }, { threshold: .35 });
  document.querySelectorAll(".tapehead,.steps,.route,.drawme,.ideas").forEach(el => io.observe(el));
}

// forms:
//   <form class="lb" data-sheet="Waitlist|Feedback"> saves a new row in the Labneh Bros Google Sheet
//     (one tab per form). SHEET_URL is the Apps Script web app URL (see labneh-bros-src/forms-to-sheet.gs).
//   <form class="lb" data-to="email"> (Contact) is emailed to FORM_TO: through Web3Forms if
//     WEB3FORMS_KEY is set (free key at web3forms.com), with FormSubmit as the backup.
const SHEET_URL = "https://script.google.com/macros/s/AKfycbwLTR58EsIoixz8xzJuysXN2qzqlfezoFit6v6K2WuQS1vNBG1Uz9tGk8Bt68xxIyoR/exec";
const WEB3FORMS_KEY = "";
const toSheet = async data => {
  // text/plain keeps this a "simple" request, so the browser doesn't need a CORS preflight
  const r = await fetch(SHEET_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(data) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(j.error || "Sheet " + r.status);
};
const byWeb3Forms = async data => {
  const { _subject, _form, ...rest } = data;
  const r = await fetch("https://api.web3forms.com/submit", {
    method: "POST", headers: { "Content-Type": "application/json", "Accept": "application/json" },
    body: JSON.stringify({ access_key: WEB3FORMS_KEY, subject: _subject, from_name: "labnehbros.com", ...rest })
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.success) throw new Error(j.message || "Web3Forms " + r.status);
};
const byFormSubmit = async data => {
  const { _form, ...rest } = data;
  const r = await fetch("https://formsubmit.co/ajax/" + FORM_TO, {
    method: "POST", headers: { "Content-Type": "application/json", "Accept": "application/json" },
    body: JSON.stringify({ ...rest, _template: "table", ...(data.email ? { _replyto: data.email } : {}) })
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || String(j.success) !== "true") throw new Error(j.message || "FormSubmit " + r.status);
};
// Substack's own no-JavaScript sign-up endpoint; the reply is hidden from us (no-cors), Substack emails them to confirm
const toSubstack = form => async data => {
  await fetch(form.dataset.substack + "/api/v1/free?nojs=true", { method: "POST", mode: "no-cors", body: new URLSearchParams({ email: data.email, first_url: location.href }) });
};
// each destination is tried with its services in order; the form succeeds if ANY destination worked
const routesFor = form => [
  form.dataset.sheet && SHEET_URL ? [toSheet] : null,                                      // record it in the sheet
  form.dataset.substack ? [toSubstack(form)] : null,                                       // subscribe them on Substack
  form.dataset.to === "email" ? [WEB3FORMS_KEY && byWeb3Forms, byFormSubmit].filter(Boolean) : null // and/or email it
].filter(Boolean);
const tryInOrder = async (senders, data) => {
  for (const send of senders) { try { await withTimeout(send(data), 12000); return true; } catch (err) { /* next */ } }
  throw new Error("all failed");
};
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("timed out")), ms))]);

for (const form of document.querySelectorAll("form.lb")) {
  const status = form.querySelector(".status");
  const btn = form.querySelector("button[type=submit]");
  const say = (t, err) => { status.textContent = t; status.classList.toggle("err", !!err); };
  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    const data = Object.fromEntries(new FormData(form).entries());
    if (data._honey) return; // bots fill the hidden field
    delete data._honey;
    data._form = form.dataset.sheet || "Other";
    data._subject = form.dataset.subject || "Message from labnehbros.com";
    data.page = location.pathname;
    btn.disabled = true;
    const label = btn.textContent;
    btn.textContent = "sending...";
    say("");
    const results = await Promise.allSettled(routesFor(form).map(r => tryInOrder(r, data)));
    if (results.some(r => r.status === "fulfilled")) {
      const ok = form.dataset.thanks || "Thanks! We got it.";
      form.innerHTML = '<div class="sent"><h2></h2><p></p><button class="btn" type="button">send another</button></div>';
      form.querySelector("h2").textContent = ok;
      form.querySelector("p").textContent = form.dataset.sent || (form.dataset.to === "email" ? "We'll get back to you soon." : "We'll take it from here.");
      form.querySelector("button").addEventListener("click", () => location.reload());
      return;
    }
    // every service is down: hand the visitor a ready-to-send email instead
    const body = Object.entries(data).filter(([k, v]) => k[0] !== "_" && String(v).trim()).map(([k, v]) => k + ": " + v).join(String.fromCharCode(10));
    const mail = "mailto:" + FORM_TO + "?subject=" + encodeURIComponent(data._subject) + "&body=" + encodeURIComponent(body);
    status.classList.add("err");
    status.innerHTML = 'Our sign-up form is having a moment. <a class="btn ink mailfb" href="">send it by email instead</a>';
    status.querySelector("a").href = mail;
    btn.disabled = false;
    btn.textContent = label;
  });
}

// ---------------------------------------------------------------
// Easter eggs. Shh.
//  1. konami   : up up down down left right left right B A, anywhere
//  2. labneh   : type the word "labneh" anywhere
//  3. chatty   : click the big logo on the home page 5 times fast
//  4. sleepy   : leave the home page alone for 25 seconds, then come back
//  5. flip     : click the "THIS SIDE UP" stamp in The bros section
//  6. rip      : click the retired Beetroot Lemon tub
//  7. peek     : click the empty shelf on the Find us page
// ---------------------------------------------------------------
{
const EGGS = ["konami", "labneh", "chatty", "sleepy", "flip", "rip", "peek"];
const get = () => { try { return JSON.parse(localStorage.getItem("lb_eggs") || "[]"); } catch (e) { return []; } };
const put = v => { try { localStorage.setItem("lb_eggs", JSON.stringify(v)); } catch (e) {} };
const reduceMo = matchMedia("(prefers-reduced-motion: reduce)").matches;
let toastEl = null;
const toast = msg => {
  if (toastEl) toastEl.remove();
  toastEl = document.createElement("div");
  toastEl.className = "toast tape"; toastEl.setAttribute("role", "status"); toastEl.textContent = msg;
  document.body.appendChild(toastEl);
  const me = toastEl; setTimeout(() => me.remove(), 3400);
};
const footer = document.querySelector("footer");
let tracker = null;
if (footer) {
  tracker = document.createElement("div");
  tracker.className = "eggs";
  footer.appendChild(tracker);
}
const drawTracker = () => {
  if (!tracker) return;
  const got = get();
  tracker.innerHTML = '<span>easter eggs</span>' + EGGS.map(e => `<i class="egg${got.includes(e) ? " f" : ""}"></i>`).join("");
  tracker.title = `${got.length} of ${EGGS.length} found`;
};
drawTracker();
const found = (id, msg) => {
  const got = get();
  if (!got.includes(id)) {
    got.push(id); put(got); drawTracker();
    toast(`${msg} Easter egg ${got.length} of ${EGGS.length}!` + (got.length === EGGS.length ? " You found them all. Tell us at lenny@labnehbros.com." : ""));
  } else toast(msg);
};
const typingInField = e => { const t = e.target; return t instanceof Element && t.closest("input,textarea,select,[contenteditable]"); };

// 1. konami: it rains labneh
const KONAMI = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];
let kpos = 0;
const TUB = '<svg viewBox="0 0 40 40"><path d="M6 12 L9 36 Q20 39 31 36 L34 12Z" fill="#fff" stroke="#151515" stroke-width="2.5" stroke-linejoin="round"/><path d="M4 12 Q20 5 36 12 Q20 18 4 12Z" fill="#fbf8f0" stroke="#151515" stroke-width="2.5"/><path d="M12 12 Q20 8 28 12" fill="none" stroke="#c99a1c" stroke-width="3" stroke-linecap="round"/></svg>';
const CHIP = '<svg viewBox="0 0 40 40"><path d="M20 4 Q24 20 36 32 Q20 38 4 32 Q16 20 20 4Z" fill="#e8c983" stroke="#151515" stroke-width="2.5" stroke-linejoin="round"/></svg>';
const rain = () => {
  if (reduceMo) return;
  const box = document.createElement("div"); box.className = "rain"; box.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 38; i++) {
    const it = document.createElement("i");
    it.innerHTML = i % 3 ? CHIP : TUB;
    it.style.left = (Math.random() * 100) + "vw";
    it.style.animationDuration = (2.2 + Math.random() * 1.8) + "s";
    it.style.animationDelay = (Math.random() * 1.4) + "s";
    it.style.setProperty("--spin", (Math.random() * 720 - 360) + "deg");
    box.appendChild(it);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 6000);
};

// 2. typing "labneh": an olive oil swirl
let buf = "";
const swirl = () => {
  if (reduceMo) return;
  const d = document.createElement("div");
  d.innerHTML = '<svg class="swirl" viewBox="0 0 200 200" aria-hidden="true"><path pathLength="1" d="M100 100 m0 -8 a8 8 0 1 1 -8 8 a16 16 0 1 1 16 16 a28 28 0 1 1 -28 -28 a44 44 0 1 1 44 44 a62 62 0 1 1 -62 -62 a82 82 0 1 1 82 82"/></svg>';
  const el = d.firstChild; document.body.appendChild(el);
  setTimeout(() => el.remove(), 2400);
};

document.addEventListener("keydown", e => {
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  kpos = k === KONAMI[kpos] ? kpos + 1 : (k === KONAMI[0] ? 1 : 0);
  if (kpos === KONAMI.length) { kpos = 0; rain(); found("konami", "It's raining labneh!"); }
  if (typingInField(e) || e.key.length !== 1) return;
  buf = (buf + e.key.toLowerCase()).slice(-6);
  if (buf === "labneh") { buf = ""; swirl(); found("labneh", "Olive oil on everything."); }
});

// 3. chatty logo (home)
const logo = document.getElementById("logo");
if (logo) {
  const LINES = ["Who ate all the labneh?!", "It's Narima's recipe. Hands off.", "Ok ok, we'll make more.", "Save us a chip!", "Go Jackets!"];
  let clicks = [], bubble = null;
  logo.addEventListener("click", () => {
    const t = Date.now(); clicks = clicks.filter(x => t - x < 2000); clicks.push(t);
    if (clicks.length < 5) return;
    clicks = [];
    if (bubble) bubble.remove();
    bubble = document.createElement("div"); bubble.className = "bubble";
    bubble.textContent = LINES[Math.floor(Math.random() * LINES.length)];
    logo.appendChild(bubble);
    const me = bubble; setTimeout(() => me.remove(), 2800);
    found("chatty", "The bros have something to say.");
  });

  // 4. sleepy bros (home): idle 25s and they nod off
  let idle = 0, asleep = false, zzz = null;
  const wake = () => {
    clearTimeout(idle);
    if (asleep) {
      asleep = false; if (zzz) zzz.remove();
      found("sleepy", "You woke up the bros.");
    }
    idle = setTimeout(() => {
      if (document.hidden) return;
      asleep = true;
      zzz = document.createElement("div"); zzz.className = "zzz"; zzz.setAttribute("aria-hidden", "true");
      zzz.innerHTML = "<span>z</span><span>z</span><span>z</span>";
      logo.appendChild(zzz);
    }, 25000);
  };
  ["pointermove", "pointerdown", "keydown", "scroll", "touchstart"].forEach(ev => addEventListener(ev, wake, { passive: true }));
  wake();
}

// 5. THIS SIDE UP (home)
const stamp = document.querySelector(".kraft .stamp");
if (stamp) stamp.addEventListener("click", () => {
  const sec = document.getElementById("bros");
  sec.classList.remove("flip"); void sec.offsetWidth;
  if (!reduceMo) sec.classList.add("flip");
  found("flip", "Hey! This side up!");
});

// 6. RIP Beetroot Lemon (home)
const beet = document.querySelector(".flavor.retired");
if (beet) beet.addEventListener("click", () => {
  beet.classList.toggle("rip");
  if (beet.classList.contains("rip")) found("rip", "Pour one out for Beetroot Lemon.");
});

// 7. peek at the empty shelf (find us)
const shelf = document.querySelector(".shelf");
if (shelf) shelf.addEventListener("click", () => {
  shelf.classList.remove("peek"); void shelf.offsetWidth; shelf.classList.add("peek");
  found("peek", "Soon. Very soon.");
});

// for the curious
console.log("%cLabneh Bros", "font:28px 'Gochi Hand',cursive;color:#4f7a1c", "\nYou found the console. There are 7 easter eggs hidden on this site. Say hi at lenny@labnehbros.com");
}
}
