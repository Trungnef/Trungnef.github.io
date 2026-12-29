// Builds public/CV_Master.pdf from src/data/profile.js. The 3D tiles on the
// website are this same CV cut into tokens: src/scene/tokens.json holds them and
// src/data/cv.json how many there are.
//
//   npm run cv
//
// Prints an HTML page with the Chrome or Edge already installed on this machine.
// Set CHROME_PATH if it is not found.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { decode, encode } from "gpt-tokenizer/encoding/o200k_base"; // GPT-4o's tokenizer
import subsetFont from "subset-font";
import {
  CERTIFICATIONS,
  CV_LABELS,
  EDUCATION,
  EXPERIENCE,
  HONORS,
  PROFILE,
  PUBLICATION,
  RESEARCH,
  SKILLS,
} from "../src/data/profile.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const output = resolve(root, process.argv[2] ?? "public/CV_Master.pdf");

const esc = (text) =>
  String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const bare = (url) => url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
const label = (item) => esc(CV_LABELS[item] ?? item);
// The typeface tucks a 1 or a 7 over the dot before it, so that "1.7B" reads as "17B" on screen.
const apart = (text) => text.replace(/\d+\.[17]\w*/g, '<span class="num">$&</span>');
const list = (items) => `<ul>${items.map((item) => `<li>${apart(esc(item))}</li>`).join("")}</ul>`;

// The typeface of the website, cut down to one weight and width and to the letters
// of the CV. Chrome would put a variable font into the PDF as drawings instead of
// a font. Inlined, because it does not reliably load fonts from file:// URLs.
const letters = [...new Set(JSON.stringify([PROFILE, EXPERIENCE, PUBLICATION, RESEARCH, SKILLS, EDUCATION, HONORS, CERTIFICATIONS, CV_LABELS]))].join("");
const always = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join("");
async function font(family, wght, wdth) {
  const face = async (subset, range) => {
    const file = join(root, `node_modules/@fontsource-variable/mona-sans/files/mona-sans-${subset}-wdth-normal.woff2`);
    const cut = await subsetFont(readFileSync(file), letters + always, { targetFormat: "woff2", variationAxes: { wght, wdth } });
    return `@font-face{font-family:"${family}";font-weight:${wght};src:url("data:font/woff2;base64,${cut.toString("base64")}") format("woff2");${range}}`;
  };
  const vietnamese = "unicode-range:U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01B0,U+0300-0323,U+1EA0-1EF9;";
  return (await face("latin", "")) + (await face("vietnamese", vietnamese));
}
const fonts = await Promise.all([font("Mona Wide", 650, 125), font("Mona", 400, 100), font("Mona", 500, 100), font("Mona", 650, 100)]);

const project = (item) => `
  <div class="project">
    <h4>${esc(item.title)}${item.subtitle ? `<span> – ${esc(item.subtitle)}</span>` : ""}</h4>
    ${item.context ? `<p>${esc(item.context)}</p>` : ""}
    ${list(item.highlights)}
    <p class="stack"><b>Tech stack:</b> ${item.stack.map(label).join(", ")}</p>
  </div>`;

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${esc(PROFILE.name)} - ${esc(PROFILE.jobTitle)} - CV</title>
<style>
${fonts.join("\n")}
@page {
  size: A4;
  margin: 13mm 17mm 13mm;
  @bottom-right {
    content: "${esc(PROFILE.name)}, page " counter(page) " of " counter(pages);
    font: 400 7.2pt Mona;
    color: #666c75;
  }
}
/* Some parsers read this line first, and page 1 has to start with the name. */
@page :first { @bottom-right { content: none; } }
:root { --black: #131518; --grey: #555b64; --line: #cfd2d7; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font: 400 9pt/1.45 Mona, Arial, sans-serif; color: var(--black); font-variant-ligatures: none; }
a { color: inherit; text-decoration: none; }
b { font-weight: 650; }
header { padding-bottom: 8pt; border-bottom: 1.6pt solid var(--black); }
h1, h2 { font-family: "Mona Wide", Arial, sans-serif; font-weight: 650; }
/* Without the extra space between words, parsers read the name as one word. */
h1 { font-size: 26.5pt; line-height: 1.05; letter-spacing: -.025em; word-spacing: .09em; margin-left: -.04em; }
.role { font-weight: 500; font-size: 11.4pt; line-height: 1.3; margin-top: 2pt; color: var(--grey); }
.contact { margin-top: 6pt; font-size: 8.8pt; }
.contact a, .contact span { white-space: nowrap; }
.contact i { font-style: normal; color: var(--line); padding: 0 4.5pt; }
section { margin-top: 10.5pt; }
h2 { font-size: 10.8pt; line-height: 1.2; letter-spacing: -.01em; word-spacing: .05em; padding-bottom: 3pt; border-bottom: .6pt solid var(--line); margin-bottom: 5pt; break-after: avoid; }
.head { display: flex; justify-content: space-between; align-items: baseline; gap: 12pt; break-after: avoid; }
.head h3 { font-weight: 650; font-size: 10.2pt; }
.head h3 span { font-weight: 400; }
.date { flex: none; font-size: 8.8pt; color: var(--grey); }
.job + .job { margin-top: 8.5pt; }
.project { margin-top: 4.8pt; break-inside: avoid; }
h4 { font-weight: 650; font-size: 9.3pt; }
h4 span { font-weight: 400; color: var(--grey); }
/* Native markers, no positioning: anything positioned is painted last, which
   would push the bullets to the end of the PDF's text for parsers. */
ul { list-style: disc; margin-top: 1.2pt; padding-left: 11.5pt; }
li { margin-top: 1pt; }
li::marker { color: #8b919a; }
.stack { margin-top: 1.8pt; padding-left: 11.5pt; font-size: 8.3pt; line-height: 1.4; color: var(--grey); }
.stack b { font-weight: 500; color: var(--black); }
.entry { break-inside: avoid; }
.entry + .entry { margin-top: 7pt; }
.muted { color: var(--grey); }
.num { font-kerning: none; letter-spacing: .04em; }
.link { color: var(--black); text-decoration: underline; text-decoration-color: #8b919a; text-underline-offset: 1.5pt; }
.skills { display: grid; grid-template-columns: 45mm 1fr; row-gap: 2.6pt; }
.skills dt { font-weight: 650; }
.rows { display: grid; grid-template-columns: 1fr auto; column-gap: 12pt; row-gap: 2.6pt; align-items: baseline; }
.rows dd { font-size: 8.8pt; color: var(--grey); text-align: right; }
.page-two { break-before: page; margin-top: 0; }
</style>
</head>
<body>
<header>
  <h1>${esc(PROFILE.name)}</h1>
  <p class="role">${esc(PROFILE.jobTitle)}</p>
  <p class="contact">
    <span>${esc(PROFILE.location)}</span><i>|</i><a href="${PROFILE.phoneHref}">${esc(PROFILE.phoneDisplay)}</a><i>|</i><a href="mailto:${PROFILE.email}">${esc(PROFILE.email)}</a><br>
    <a href="${PROFILE.siteUrl}">${esc(PROFILE.siteLabel)}</a><i>|</i><a href="${PROFILE.github}">${bare(PROFILE.github)}</a><i>|</i><a href="${PROFILE.linkedin}">${bare(PROFILE.linkedin)}</a>
  </p>
</header>

<section>
  <h2>Summary</h2>
  <p>${esc(PROFILE.summary)}</p>
</section>

<section>
  <h2>Work Experience</h2>
  ${EXPERIENCE.map(
    (job) => `
  <div class="job">
    <div class="head">
      <h3>${esc(job.company)}<span>${job.location ? `, ${esc(job.location)}` : ""} – ${esc(job.role)}</span></h3>
      <span class="date">${esc(job.period)}</span>
    </div>
    ${job.projects.filter((item) => !item.siteOnly).map(project).join("")}
  </div>`,
  ).join("")}
</section>

<section class="page-two">
  <h2>Publication</h2>
  <div class="entry">
    <div class="head">
      <h3>${esc(PUBLICATION.title)}</h3>
      <span class="date">${esc(PUBLICATION.year)}</span>
    </div>
    <p>${PUBLICATION.authors.map((name) => (name === PROFILE.name ? `<b>${esc(name)}</b>` : esc(name))).join(", ")}</p>
    <p class="muted">${esc(PUBLICATION.venue)}, ${esc(PUBLICATION.year)}. Preprint: <a class="link" href="${PUBLICATION.url}">arXiv:${apart(esc(PUBLICATION.arxivId))}</a></p>
    ${list(PUBLICATION.highlights)}
  </div>
</section>

<section>
  <h2>Research Experience</h2>
  ${RESEARCH.map(
    (item) => `
  <div class="entry">
    <div class="head">
      <h3>${esc(item.title)}</h3>
      <span class="date">${esc(item.period)}</span>
    </div>
    <p class="muted">Student research, ${esc(item.organization)}, Hanoi</p>
    ${list(item.highlights)}
  </div>`,
  ).join("")}
</section>

<section>
  <h2>Skills</h2>
  <dl class="skills">
    ${SKILLS.map(
      (group) => `<dt>${esc(group.title)}</dt><dd>${[...(group.cvItems ?? []), ...group.items].map(label).join(", ")}</dd>`,
    ).join("\n    ")}
  </dl>
</section>

<section>
  <h2>Education</h2>
  <div class="entry">
    <div class="head">
      <h3>${esc(EDUCATION.institution)}</h3>
      <span class="date">${esc(EDUCATION.period)}</span>
    </div>
    <p>${esc(EDUCATION.degree)}, GPA ${esc(EDUCATION.gpa)}</p>
    <p class="muted">Relevant coursework: ${EDUCATION.coursework.map(esc).join(", ")}</p>
  </div>
</section>

<section>
  <h2>Honors and Activities</h2>
  <dl class="rows">
    ${HONORS.filter((item) => !item.siteOnly)
      .map((item) => `<dt>${esc(item.title)}</dt><dd>${esc(item.period)}</dd>`)
      .join("\n    ")}
  </dl>
</section>

<section>
  <h2>Certification</h2>
  <dl class="rows">
    ${CERTIFICATIONS.map((item) => `<dt>${esc(item.title)}</dt><dd>${esc(item.period)}</dd>`).join("\n    ")}
  </dl>
</section>
</body>
</html>`;

// Cuts the CV's text into tokens. `keys` are the positions of those that spell a
// name or tool the website mentions; the ribbon prints them in white. `skills` has
// the words around every group of skills: its own line in the CV, the same words
// elsewhere, then what stands next to those. `words` are tokens that are a whole
// word, each word once, for places where a token stands on its own.
const SKILL_WORDS = 58;
function cutIntoTokens() {
  const text = html
    .slice(html.indexOf("<body>"))
    .replace(/<\/(li|p|h\d|dt|dd|div)>|<br>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(amp|lt|gt|quot);/g, (_, name) => ({ amp: "&", lt: "<", gt: ">", quot: '"' })[name])
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
  const tokens = encode(text).map((id) => decode([id]));
  const words = [
    PROFILE.name,
    ...EXPERIENCE.flatMap(({ company, projects }) => [company, ...projects.flatMap(({ title, tools }) => [title, ...tools])]),
  ];
  const marked = new Uint8Array(text.length);
  for (const word of words) {
    for (let at = text.indexOf(word); at >= 0; at = text.indexOf(word, at + 1)) marked.fill(1, at, at + word.length);
  }
  const groups = SKILLS.map(({ title }) => {
    const start = text.indexOf(`\n${title}\n`) + 1;
    return [start, text.indexOf("\n", start + title.length + 1)];
  });
  const keys = [];
  const skills = groups.map(() => []);
  let at = 0;
  tokens.forEach((token, i) => {
    if (token.trim() && marked.subarray(at, at + token.length).includes(1)) keys.push(i);
    groups.forEach(([start, end], g) => /\w\w/.test(token) && at >= start && at < end && skills[g].push(i));
    at += token.length;
  });
  const trimmed = tokens.map((token) => token.trim());
  const met = new Set();
  const whole = [];
  tokens.forEach((token, i) => {
    const word = trimmed[i].toLowerCase();
    if (!/^\s[a-z]{5,9}$/i.test(token) || /^[\w-]/.test(tokens[i + 1] ?? "") || met.has(word)) return;
    met.add(word);
    whole.push(i);
  });
  const taken = new Set(skills.flat());
  const add = (group, i) => {
    if (group.length >= SKILL_WORDS || taken.has(i) || !/\w\w/.test(trimmed[i] ?? "")) return;
    taken.add(i);
    group.push(i);
  };
  for (const group of skills) {
    const own = new Set(group.map((i) => trimmed[i]).filter((word) => !/^(and|deep|open|L|LM)$/i.test(word)));
    const first = group.length;
    trimmed.forEach((word, i) => own.has(word) && add(group, i));
    const elsewhere = group.slice(first);
    for (let reach = 1; reach < 30; reach++) for (const i of elsewhere) [i + reach, i - reach].forEach((near) => add(group, near));
  }
  return { tokens: trimmed, keys, skills, words: whole };
}

const scene = cutIntoTokens();
const { tokens, keys } = scene;
writeFileSync(join(root, "src/scene/tokens.json"), `${JSON.stringify(scene)}\n`);
writeFileSync(join(root, "src/data/cv.json"), `${JSON.stringify({ tokenCount: tokens.length })}\n`);
console.log(`Wrote src/scene/tokens.json (${tokens.length} tokens, ${keys.length} in white)`);

const browser = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].find((path) => path && existsSync(path));

if (!browser) {
  console.error("Chrome or Edge was not found. Set CHROME_PATH to its executable and try again.");
  process.exit(1);
}

const work = mkdtempSync(join(tmpdir(), "cv-"));
try {
  const page = join(work, "cv.html");
  const pdf = join(work, "cv.pdf");
  writeFileSync(page, html);
  const run = spawnSync(
    browser,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      `--user-data-dir=${join(work, "profile")}`,
      "--no-pdf-header-footer",
      "--virtual-time-budget=4000",
      `--print-to-pdf=${pdf}`,
      pathToFileURL(page).href,
    ],
    { encoding: "utf8", timeout: 60_000 },
  );
  if (!existsSync(pdf)) {
    console.error(run.stderr || run.error || "The browser did not produce a PDF.");
    process.exit(1);
  }
  copyFileSync(pdf, output);
  console.log(`Wrote ${output} (${Math.round(statSync(output).size / 1024)} KB)`);
} finally {
  rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
