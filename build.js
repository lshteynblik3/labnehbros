// Bakes the recipes from recipes.js into eat.html as plain HTML + Recipe structured data,
// so Google and AI assistants (which often don't run JavaScript) can read them.
// After editing recipes.js or writing a blog post, run:   node build.js
const fs = require("fs");
const path = require("path");
const dir = __dirname;

global.window = {};
eval(fs.readFileSync(path.join(dir, "recipes.js"), "utf8"));
const recipes = window.LB_RECIPES || [];

const NAMES = { original: "Original", honey: "Honey Truffle", guava: "Guava", any: "Any flavor" };
const esc = v => String(v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const slug = t => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const mins = t => { const m = /(\d+)\s*min/.exec(t || ""); return m ? `PT${m[1]}M` : undefined; };

const html = recipes.map(r => `
    <article class="recipe" id="${slug(r.title)}" data-flavor="${esc(r.flavor)}">
      <span class="fl ${esc(r.flavor)}">${esc(NAMES[r.flavor] || r.flavor)}</span>
      <h3>${esc(r.title)}</h3>
      <div class="meta"><span>${esc(r.time)}</span><span>serves ${esc(r.serves)}</span></div>
      ${r.intro ? `<p>${esc(r.intro)}</p>` : ""}
      <details class="how" open><summary>show the recipe</summary>
      <h4>You'll need</h4>
      <ul>${r.ingredients.map(i => `<li>${esc(i)}</li>`).join("")}</ul>
      <h4>Make it</h4>
      <ol>${r.steps.map(i => `<li>${esc(i)}</li>`).join("")}</ol>
      </details>
    </article>`).join("");

const ld = {
  "@context": "https://schema.org",
  "@graph": recipes.map(r => ({
    "@type": "Recipe",
    "@id": `https://labnehbros.com/eat.html#${slug(r.title)}`,
    name: r.title,
    description: r.intro || `${r.title}, made with Labneh Bros ${NAMES[r.flavor] || ""} labneh.`.replace("  ", " "),
    image: "https://labnehbros.com/images/honey-truffle.jpg",
    author: { "@type": "Organization", name: "Labneh Bros", url: "https://labnehbros.com/" },
    recipeCategory: "Snack",
    keywords: `labneh, labneh recipe, cream cheese alternative, cream cheese upgrade, sour cream alternative, ${NAMES[r.flavor] || ""}`,
    ...(mins(r.time) ? { totalTime: mins(r.time) } : {}),
    recipeYield: `Serves ${r.serves}`,
    recipeIngredient: r.ingredients,
    recipeInstructions: r.steps.map(s => ({ "@type": "HowToStep", text: s }))
  }))
};

const file = path.join(dir, "eat.html");
let page = fs.readFileSync(file, "utf8");
const swap = (a, b, body) => {
  const i = page.indexOf(a), j = page.indexOf(b);
  if (i < 0 || j < i) throw new Error("marker missing: " + a);
  page = page.slice(0, i + a.length) + body + page.slice(j);
};
swap("<!-- recipes:start -->", "<!-- recipes:end -->", html + "\n    ");
swap("<!-- recipes-ld:start -->", "<!-- recipes-ld:end -->", `\n<script type="application/ld+json">\n${JSON.stringify(ld, null, 1)}\n</script>\n`);
fs.writeFileSync(file, page);
console.log(`eat.html: baked ${recipes.length} recipes`);

// the blog (Substack posts + blog/posts/*.md -> blog/*.html, feed and sitemap)
require("./blog-build.js").buildBlog(dir).catch(err => { console.error(err); process.exit(1); });
