// Shared behaviour for every Labneh Bros page.
{
// Where every form on the site is delivered. FormSubmit forwards it as an email.
// The first message ever sent triggers an activation email to this address: click the link in it once.
const FORM_TO = "lenny@labnehbros.com";

const yr = document.getElementById("yr");
if (yr) yr.textContent = new Date().getFullYear();

// copy-to-clipboard buttons
document.addEventListener("click", e => {
  const btn = e.target.closest(".copy");
  if (!btn) return;
  const done = t => { btn.textContent = t; setTimeout(() => btn.textContent = "copy", 1400); };
  try { navigator.clipboard.writeText(btn.dataset.copy).then(() => done("copied!"), () => done("select it")); }
  catch (err) { done("select it"); }
});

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
  document.querySelectorAll(".tapehead,.steps,.route,.drawme").forEach(el => io.observe(el));
}

// forms: <form class="lb" data-subject="..."> sends every named field to FORM_TO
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
    data._subject = form.dataset.subject || "Message from labnehbros.com";
    data._template = "table";
    if (data.email) data._replyto = data.email;
    btn.disabled = true;
    const label = btn.textContent;
    btn.textContent = "sending...";
    say("");
    try {
      const r = await fetch("https://formsubmit.co/ajax/" + FORM_TO, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify(data)
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok && String(j.success) === "true") {
        const ok = form.dataset.thanks || "Thanks! We got it.";
        form.innerHTML = '<div class="sent"><h2></h2><p></p><button class="btn" type="button">send another</button></div>';
        form.querySelector("h2").textContent = ok;
        form.querySelector("p").textContent = "It went straight to " + FORM_TO + ".";
        form.querySelector("button").addEventListener("click", () => location.reload());
        return;
      }
      throw new Error(j.message || "Something went wrong.");
    } catch (err) {
      say("That didn't send (" + (err.message || "network error") + "). You can email " + FORM_TO + " directly.", true);
      btn.disabled = false;
      btn.textContent = label;
    }
  });
}
}
