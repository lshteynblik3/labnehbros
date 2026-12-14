// Builds "The Labneh Times" blog from your Substack (set SUBSTACK below) plus any text files in blog/posts/*.md
//   blog/index.html        the blog home (newest post featured, then the rest)
//   blog/<slug>.html       one page per post
//   blog/feed.xml          RSS feed
//   sitemap.xml            every page + every post
// Run with:  node build.js   (it builds the recipes and the blog)
// A GitHub Action (.github/workflows/substack-sync.yml) runs this every hour, so a new Substack post
// shows up on labnehbros.com/blog/ by itself. Posts are saved in blog/substack-posts.json, so old ones
// stay on the site even after they drop out of Substack's feed.
//
// A post file looks like this (files starting with _ are ignored, e.g. _template.md):
// ---
// title: Why we're making labneh
// date: 2026-12-14
// author: Lenny Shteynblik
// image: images/first-batch.jpg        (optional, path from the site root)
// excerpt: One or two sentences for the blog page and Google. (optional)
// ---
// Then write the post in Markdown: blank line between paragraphs, ## for headings,
// **bold**, *italic*, [link text](https://...), ![caption](images/photo.jpg), - lists, > quotes.
const fs = require("fs");
const path = require("path");

const SITE = "https://labnehbros.com";
const SUBSTACK = "https://labnehbros.substack.com"; // your Substack's address, e.g. "https://labnehbros.substack.com"
const SUBSTACK_URL = (process.env.SUBSTACK_URL || SUBSTACK).replace(/\/+$/, "");
const BLOG = "The Labneh Times";
const BLURB = "The Labneh Times is where we keep you in the loop on building Labneh Bros: the wins, the mess, founder life, and everything we're learning about labneh and gut health.";

const esc = v => String(v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const slugify = t => t.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const fmtDate = d => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

// ---------- tiny Markdown ----------
function inline(s, base) {
  s = esc(s);
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, alt, src) => `<img src="${/^https?:/.test(src) ? src : base + src}" alt="${alt}" loading="lazy">`);
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t, href) => `<a href="${href}"${/^https?:/.test(href) && !href.startsWith(SITE) ? ' target="_blank" rel="noopener"' : ""}>${t}</a>`);
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
  return s;
}
function markdown(md, base) {
  const out = [];
  const blocks = md.replace(/\r/g, "").trim().split(/\n\s*\n/);
  for (const b of blocks) {
    const lines = b.split("\n");
    const img = /^!\[([^\]]*)\]\(([^)\s]+)\)$/.exec(b.trim());
    if (img) {
      const src = /^https?:/.test(img[2]) ? img[2] : base + img[2];
      out.push(`<figure class="frame"><img src="${src}" alt="${esc(img[1])}" loading="lazy">${img[1] ? `<figcaption class="cap">${esc(img[1])}</figcaption>` : ""}</figure>`);
    } else if (/^#{1,3} /.test(b)) {
      const lvl = Math.min(b.match(/^#+/)[0].length + 1, 3);
      out.push(`<h${lvl}>${inline(b.replace(/^#+ /, ""), base)}</h${lvl}>`);
    } else if (/^---+$/.test(b.trim())) {
      out.push("<hr>");
    } else if (lines.every(l => /^\s*[-*] /.test(l))) {
      out.push("<ul>" + lines.map(l => `<li>${inline(l.replace(/^\s*[-*] /, ""), base)}</li>`).join("") + "</ul>");
    } else if (lines.every(l => /^\s*\d+\. /.test(l))) {
      out.push("<ol>" + lines.map(l => `<li>${inline(l.replace(/^\s*\d+\. /, ""), base)}</li>`).join("") + "</ol>");
    } else if (lines.every(l => /^>/.test(l))) {
      out.push(`<blockquote>${inline(lines.map(l => l.replace(/^>\s?/, "")).join(" "), base)}</blockquote>`);
    } else {
      out.push(`<p>${inline(lines.join(" "), base)}</p>`);
    }
  }
  return out.join("\n");
}
const plain = md => md.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[#>*_`-]/g, "").replace(/\s+/g, " ").trim();

// ---------- read posts ----------
function readPosts(dir) {
  if (!fs.existsSync(dir)) return [];
  const posts = fs.readdirSync(dir).filter(f => f.endsWith(".md") && !f.startsWith("_")).map(f => {
    const raw = fs.readFileSync(path.join(dir, f), "utf8").replace(/\r/g, "");
    const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(raw);
    if (!m) throw new Error(`${f}: missing the --- header block at the top`);
    const meta = {};
    m[1].split("\n").forEach(l => { const i = l.indexOf(":"); if (i > 0) meta[l.slice(0, i).trim().toLowerCase()] = l.slice(i + 1).trim(); });
    if (!meta.title || !meta.date) throw new Error(`${f}: needs at least a title and a date (YYYY-MM-DD)`);
    if (meta.draft === "true") return null;
    const body = m[2].trim();
    const words = plain(body).split(" ").length;
    return {
      file: f, title: meta.title, date: meta.date, author: meta.author || "The Labneh Bros",
      image: meta.image || "", slug: meta.slug || slugify(meta.title), body,
      excerpt: meta.excerpt || (plain(body).slice(0, 180).replace(/\s\S*$/, "") + "..."),
      minutes: Math.max(1, Math.round(words / 230)),
      html: base => markdown(body, base)
    };
  }).filter(Boolean);
  return posts;
}

// ---------- Substack ----------
const decode = s => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&amp;/g, "&");
const tag = (xml, name) => {
  const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`).exec(xml);
  if (!m) return "";
  const v = m[1].trim(), cdata = /^<!\[CDATA\[([\s\S]*)\]\]>$/.exec(v);
  return cdata ? cdata[1] : decode(v);
};
// replace every <div ...> block (with everything nested inside it) whose opening tag matches `start`
function divBlocks(html, start, fn) {
  let out = "", i = 0, m;
  const re = new RegExp(start.source, "g");
  while ((m = re.exec(html))) {
    const t = /<(\/?)div\b[^>]*>/g;
    t.lastIndex = m.index;
    let depth = 0, e;
    while ((e = t.exec(html))) { depth += e[1] ? -1 : 1; if (!depth) break; }
    const end = e ? t.lastIndex : html.length;
    out += html.slice(i, m.index) + fn(html.slice(m.index, end));
    i = re.lastIndex = end;
  }
  return out + html.slice(i);
}
// Substack's post HTML -> the site's look (taped photo frames, no Substack buttons or widgets)
function cleanSubstack(html) {
  html = html.replace(/<script[\s\S]*?<\/script>/gi, "");
  html = divBlocks(html, /<div class="subscription-widget-wrap[^"]*"/, () => "");
  html = divBlocks(html, /<div class="captioned-image-container[^"]*"/, b => {
    const img = /<img[^>]*?\ssrc="([^"]+)"[^>]*>/.exec(b);
    if (!img) return "";
    const alt = (/\salt="([^"]*)"/.exec(img[0]) || [])[1] || "";
    const cap = (/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/.exec(b) || [])[1] || "";
    return `<figure class="frame"><img src="${img[1]}" alt="${alt}" loading="lazy">${cap ? `<figcaption class="cap">${cap}</figcaption>` : ""}</figure>`;
  });
  html = html.replace(/<p class="button-wrapper"[\s\S]*?<\/p>/g, "");
  html = html.replace(/\s(?:data-attrs|data-component-name|srcset|sizes)="[^"]*"/g, "");
  html = html.replace(/<a ([^>]*href="https?:\/\/(?!labnehbros\.com)[^"]*"[^>]*)>/g, (m, a) => /target=/.test(a) ? m : `<a ${a} target="_blank" rel="noopener">`);
  return html.trim();
}

async function readSubstack(out) {
  if (!SUBSTACK_URL) return [];
  const cacheFile = path.join(out, "substack-posts.json");
  let saved = fs.existsSync(cacheFile) ? JSON.parse(fs.readFileSync(cacheFile, "utf8")) : [];
  try {
    const r = await fetch(SUBSTACK_URL + "/feed", { headers: { "User-Agent": "Mozilla/5.0 (compatible; site-build)" }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const items = (await r.text()).split("<item>").slice(1).map(it => it.split("</item>")[0]).map(it => ({
      title: tag(it, "title"), link: tag(it, "link"), author: tag(it, "dc:creator"), excerpt: tag(it, "description"),
      date: new Date(tag(it, "pubDate")).toLocaleDateString("en-CA", { timeZone: "America/New_York" }),
      image: decode((/<enclosure[^>]*\surl="([^"]+)"/.exec(it) || [])[1] || ""), html: tag(it, "content:encoded")
    })).filter(p => p.title && p.link);
    // keep older posts that have scrolled out of the feed; drop ones deleted on Substack
    const oldest = items.reduce((a, p) => p.date < a ? p.date : a, "9999");
    saved = items.concat(saved.filter(s => !items.some(p => p.link === s.link) && s.date < oldest))
      .sort((a, b) => b.date.localeCompare(a.date) || a.link.localeCompare(b.link));
    fs.writeFileSync(cacheFile, JSON.stringify(saved, null, 1) + "\n");
    console.log(`substack: ${items.length} post${items.length === 1 ? "" : "s"} in the feed`);
  } catch (err) {
    console.warn(`substack: couldn't load ${SUBSTACK_URL}/feed (${err.message}); using the saved copy`);
  }
  return saved.map(s => {
    const body = cleanSubstack(s.html);
    const text = body.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    return {
      file: s.link, title: s.title, date: s.date, author: s.author || "The Labneh Bros", image: s.image,
      slug: (/\/p\/([^/?#]+)/.exec(s.link) || [])[1] || slugify(s.title), substack: s.link,
      excerpt: s.excerpt || text.slice(0, 180).replace(/\s\S*$/, "") + "...",
      minutes: Math.max(1, Math.round(text.split(" ").length / 230)), words: text.split(" ").length,
      noHero: true, // like Substack: the cover photo is for previews; the post shows its own photos
      html: () => body
    };
  });
}
const imgUrl = (p, base) => /^https?:/.test(p.image) ? p.image : base + p.image;

// ---------- page shell (copies the site's nav/footer, pointed one folder up) ----------
function shell({ title, description, canonical, image, type, ld, body, base }) {
  const nav = `<nav aria-label="Main">
  <a href="${base}./" class="brand" aria-label="Labneh Bros home"><img src="${base}tape.webp" alt="Labneh Bros" width="600" height="164"></a>
  <ul>
    <li><a href="${base}./#story">Our story</a></li>
    <li><a href="${base}what-is-labneh.html">Labneh 101</a></li>
    <li><a href="${base}eat.html">How to eat it</a></li>
    <li><a href="${base}blog/" aria-current="page">Blog</a></li>
    <li><a href="${base}games.html">Games</a></li>
    <li><a href="${base}find.html">Find us</a></li>
    <li><a href="${base}feedback.html">Feedback</a></li>
    <li><a href="${base}contact.html">Contact</a></li>
  </ul>
</nav>`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="Labneh Bros">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${image}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${base}favicon.png">
<link rel="apple-touch-icon" href="${base}apple-touch-icon.png">
<link rel="alternate" type="application/rss+xml" title="${BLOG} by Labneh Bros" href="${SITE}/blog/feed.xml">
<script type="application/ld+json">
${JSON.stringify(ld, null, 1)}
</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Gochi+Hand&family=Patrick+Hand&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${base}style.css">
</head>
<body>

${nav}

${body}

<footer>
  <img src="${base}tape.webp" alt="Labneh Bros" width="600" height="164">
  <span>© <span id="yr">2026</span> Labneh Bros · Georgia Tech, Atlanta · <a href="https://www.instagram.com/labnehbros/" rel="me">Instagram</a> · <a href="${base}what-is-labneh.html">What is labneh?</a> · <a href="${base}blog/feed.xml">RSS</a> · <a href="${base}contact.html">Contact</a></span>
</footer>

<script src="${base}site.js"></script>
</body>
</html>
`;
}

// full post HTML with absolute URLs, for the RSS feed
const emailHtml = p => p.html(SITE + "/")
  .replace(/href="(?!https?:|mailto:|#)([^"]*)"/g, `href="${SITE}/blog/$1"`)
  .replace(/]]>/g, "]]]]><![CDATA[>");

const subscribe = base => `<section class="subscribe tape">
  <h2>Get new posts by email</h2>
  <p>Every new post lands in your inbox, plus a heads-up the moment we hit shelves. No spam, unsubscribe anytime.</p>
  <form class="lb subform" data-sheet="Subscribers"${SUBSTACK_URL ? ` data-substack="${SUBSTACK_URL}"` : ""} data-subject="Blog subscriber" data-thanks="You're subscribed!" data-sent="${SUBSTACK_URL ? "Check your inbox for an email from Substack." : "We'll take it from here."}" novalidate>
    <div class="field"><label for="s-email" class="sr-only">Email</label><input type="email" id="s-email" name="email" placeholder="you@email.com" autocomplete="email" required></div>
    <input type="hidden" name="source" value="blog">
    <input class="hp" type="text" name="_honey" tabindex="-1" autocomplete="off" aria-hidden="true">
    <button class="btn ink" type="submit">subscribe</button>
    <p class="status" role="status" aria-live="polite"></p>
  </form>
  ${SUBSTACK_URL ? `<p class="alt">Or <a href="${SUBSTACK_URL}/subscribe" target="_blank" rel="noopener">subscribe directly on Substack</a>.</p>` : ""}
</section>`;

const card = (p, base, featured) => `<article class="post-card${featured ? " featured" : ""}">
  <a href="${base}blog/${p.slug}.html" class="post-link">
    ${p.image ? `<div class="post-img"><img src="${imgUrl(p, base)}" alt="" loading="lazy"></div>` : ""}
    <div class="post-text">
      <span class="post-num">${BLOG}</span>
      <h${featured ? 2 : 3}>${esc(p.title)}</h${featured ? 2 : 3}>
      <p class="post-meta">${fmtDate(p.date)} · ${esc(p.author)} · ${p.minutes} min read</p>
      <p class="post-excerpt">${esc(p.excerpt)}</p>
    </div>
  </a>
</article>`;

async function buildBlog(dir) {
  const out = path.join(dir, "blog");
  const posts = readPosts(path.join(out, "posts")).concat(await readSubstack(out));
  posts.sort((a, b) => a.date.localeCompare(b.date) || a.file.localeCompare(b.file));
  posts.forEach((p, i) => { p.n = i + 1; });
  posts.reverse(); // newest first
  // remove pages of posts that were deleted or renamed
  for (const f of fs.readdirSync(out)) if (f.endsWith(".html") && f !== "index.html" && !posts.some(p => p.slug + ".html" === f)) fs.unlinkSync(path.join(out, f));

  const base = "../";
  const org = { "@type": "Organization", "@id": `${SITE}/#org`, name: "Labneh Bros", url: `${SITE}/` };

  // index
  const [first, ...rest] = posts;
  const indexBody = `<header class="band paper pagehead times-head">
  <div class="wrap">
    <img class="times-logo" src="${base}images/times-tape.webp" alt="Labneh Bros" width="1083" height="700">
    <h1>${BLOG}</h1>
    <p class="times-rule"><span>Est. 2026</span><span>News from the Labneh Bros</span><span>Atlanta, GA</span></p>
    <p class="intro">${esc(BLURB)}</p>
  </div>
</header>
<main class="band blog">
  <div class="wrap">
    ${posts.length ? `<p class="kicker">Latest</p>${card(first, base, true)}` : `<p class="intro">First post coming soon.</p>`}
    ${rest.length ? `<h2 class="tapehead tape r more">All posts</h2><div class="post-list">${rest.map(p => card(p, base, false)).join("\n")}</div>` : ""}
    ${subscribe(base)}
  </div>
</main>`;
  fs.writeFileSync(path.join(out, "index.html"), shell({
    title: `${BLOG}: the Labneh Bros blog`, description: BLURB, canonical: `${SITE}/blog/`, image: `${SITE}/images/times-og.png`, type: "website", base,
    ld: { "@context": "https://schema.org", "@type": "Blog", "@id": `${SITE}/blog/#blog`, name: `${BLOG} by Labneh Bros`, description: BLURB, url: `${SITE}/blog/`, publisher: org,
      blogPost: posts.map(p => ({ "@type": "BlogPosting", headline: p.title, url: `${SITE}/blog/${p.slug}.html`, datePublished: p.date })) },
    body: indexBody
  }));

  // posts
  posts.forEach((p, i) => {
    const url = `${SITE}/blog/${p.slug}.html`;
    const newer = posts[i - 1], older = posts[i + 1];
    const related = posts.filter(q => q !== p).slice(0, 3);
    const body = `<article class="band blog-post">
  <div class="wrap prose">
    <p class="back"><a href="./">← ${BLOG}</a></p>
    <p class="post-num">${BLOG}</p>
    <h1>${esc(p.title)}</h1>
    <p class="post-meta">${fmtDate(p.date)} · ${esc(p.author)} · ${p.minutes} min read <button class="copy share" type="button" data-copy="${url}">copy link</button></p>
    ${p.image && !p.noHero ? `<figure class="frame hero-img"><img src="${imgUrl(p, base)}" alt=""></figure>` : ""}
    <div class="post-body">
${p.html(base)}
    </div>
    ${p.substack ? `<p class="on-substack">This post is also on <a href="${p.substack}" target="_blank" rel="noopener">our Substack</a>, where you can like it and leave a comment.</p>` : ""}
    <nav class="post-nav" aria-label="More posts">
      ${older ? `<a href="${older.slug}.html">← ${esc(older.title)}</a>` : "<span></span>"}
      ${newer ? `<a href="${newer.slug}.html">${esc(newer.title)} →</a>` : "<span></span>"}
    </nav>
    ${subscribe(base)}
  </div>
</article>
${related.length ? `<section class="band paper"><div class="wrap"><h2 class="tapehead tape">Keep reading</h2><div class="post-list three">${related.map(q => card(q, base, false)).join("\n")}</div><p style="margin-top:24px"><a class="btn" href="./">all posts</a></p></div></section>` : ""}`;
    fs.writeFileSync(path.join(out, p.slug + ".html"), shell({
      title: `${p.title} | ${BLOG} | Labneh Bros`, description: p.excerpt, canonical: url, type: "article", base,
      image: p.image ? imgUrl(p, SITE + "/") : `${SITE}/images/times-og.png`,
      ld: { "@context": "https://schema.org", "@type": "BlogPosting", headline: p.title, description: p.excerpt, url, mainEntityOfPage: url,
        datePublished: p.date, dateModified: p.date, image: p.image ? imgUrl(p, SITE + "/") : `${SITE}/images/times-og.png`,
        author: { "@type": "Person", name: p.author }, publisher: org, isPartOf: { "@id": `${SITE}/blog/#blog` }, wordCount: p.words || plain(p.body).split(" ").length },
      body
    }));
  });

  // RSS
  const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/">
<channel>
  <title>${BLOG} by Labneh Bros</title>
  <link>${SITE}/blog/</link>
  <description>${esc(BLURB)}</description>
  <atom:link href="${SITE}/blog/feed.xml" rel="self" type="application/rss+xml"/>
${posts.map(p => `  <item>
    <title>${esc(p.title)}</title>
    <link>${SITE}/blog/${p.slug}.html</link>
    <guid>${SITE}/blog/${p.slug}.html</guid>
    <pubDate>${new Date(p.date + "T12:00:00Z").toUTCString()}</pubDate>
    <description>${esc(p.excerpt)}</description>
    <dc:creator>${esc(p.author)}</dc:creator>${p.image ? `
    <enclosure url="${esc(imgUrl(p, SITE + "/"))}" length="${!p.substack && fs.existsSync(path.join(dir, p.image)) ? fs.statSync(path.join(dir, p.image)).size : 0}" type="image/${/\.png/i.test(p.image) ? "png" : /\.webp/i.test(p.image) ? "webp" : "jpeg"}"/>` : ""}
    <content:encoded><![CDATA[${emailHtml(p)}]]></content:encoded>
  </item>`).join("\n")}
</channel>
</rss>
`;
  fs.writeFileSync(path.join(out, "feed.xml"), rss);

  // sitemap
  const pages = ["", "what-is-labneh.html", "eat.html", "blog/", "find.html", "contact.html", "games.html", "feedback.html"];
  // lastmod only where we know it, so the hourly sync doesn't rewrite this file for nothing
  const urls = pages.map(p => [`${SITE}/${p}`, p === "blog/" && posts.length ? posts[0].date : ""]).concat(posts.map(p => [`${SITE}/blog/${p.slug}.html`, p.date]));
  fs.writeFileSync(path.join(dir, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([u, d]) => `  <url>\n    <loc>${u}</loc>${d ? `\n    <lastmod>${d}</lastmod>` : ""}\n  </url>`).join("\n")}
</urlset>
`);
  console.log(`blog: built ${posts.length} post${posts.length === 1 ? "" : "s"}, feed and sitemap`);
}

module.exports = { buildBlog };
