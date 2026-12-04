// Builds assets/activity.svg from PUBLIC GitHub data only:
//  - the contribution calendar GitHub shows on the profile page
//  - the public repository list (primary language per repo)
// No tokens, no third-party services, no invented numbers.
// Usage: node scripts/activity.mjs [username]
import { writeFileSync } from 'node:fs';

const USER = process.argv[2] || 'sachinpanchal1170-bhip';
const OUT = new URL('../assets/activity.svg', import.meta.url);
const UA = { 'User-Agent': 'profile-activity-card' };

const C = {
  bg: '#070B14', panel: '#0C1324', line: '#1A2440', text: '#E6EDF7', muted: '#8391AD',
  cyan: '#22D3EE', blue: '#3B82F6', violet: '#8B5CF6',
  levels: ['#111A2E', '#0E3A5C', '#1468A8', '#22A6E0', '#5EEAF5'],
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// ---- contributions ----------------------------------------------------------
const html = await (await fetch(`https://github.com/users/${USER}/contributions`, { headers: UA })).text();
const days = new Map(); // id -> { date, level }
for (const m of html.matchAll(/data-date="(\d{4}-\d{2}-\d{2})"\s+id="([^"]+)"[^>]*data-level="(\d)"/g)) {
  days.set(m[2], { date: m[1], level: +m[3], count: 0 });
}
for (const m of html.matchAll(/for="([^"]+)"[^>]*>(\d+) contributions? on/g)) {
  if (days.has(m[1])) days.get(m[1]).count = +m[2];
}
if (days.size < 300) throw new Error(`Calendar parse failed (${days.size} days) — not writing a card with bad data.`);
const list = [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
const total = list.reduce((s, d) => s + d.count, 0);
const activeDays = list.filter((d) => d.count > 0).length;
const byMonth = {};
for (const d of list) byMonth[d.date.slice(0, 7)] = (byMonth[d.date.slice(0, 7)] || 0) + d.count;
const [bestMonth] = Object.entries(byMonth).sort((a, b) => b[1] - a[1]);
const monthName = (ym) => new Date(ym + '-01T00:00:00Z').toLocaleString('en', { month: 'long', year: 'numeric', timeZone: 'UTC' });

// ---- repositories -----------------------------------------------------------
const repos = await (await fetch(`https://api.github.com/users/${USER}/repos?per_page=100`, { headers: UA })).json();
if (!Array.isArray(repos)) throw new Error('Repo list unavailable — not writing card.');
const publicRepos = repos.filter((r) => !r.fork);
const langs = {};
for (const r of publicRepos) if (r.language) langs[r.language] = (langs[r.language] || 0) + 1;
const langList = Object.entries(langs).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

// ---- layout: one 840px card, readable on desktop and on a 390px phone ------
const W = 840, cell = 11, gap = 3, gx = 48, gy = 250;
const first = new Date(list[0].date + 'T00:00:00Z');
let grid = '';
const labels = [];
let lastMonth = '';
list.forEach((d, i) => {
  const dt = new Date(d.date + 'T00:00:00Z');
  const col = Math.floor((i + first.getUTCDay()) / 7), row = dt.getUTCDay();
  const x = gx + col * (cell + gap), y = gy + row * (cell + gap);
  const lvl = d.count === 0 ? 0 : d.level;
  grid += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${C.levels[lvl]}"><title>${d.count} on ${d.date}</title></rect>`;
  const m = d.date.slice(0, 7);
  if (row === 0 && m !== lastMonth) {
    lastMonth = m;
    // a partial first month leaves no room for its label: drop it rather than overlap
    if (labels.length && x - labels[labels.length - 1].x < 50) labels.pop();
    labels.push({ x, text: dt.toLocaleString('en', { month: 'short', timeZone: 'UTC' }) });
  }
});
const monthsSvg = labels.map((l) => `<text x="${l.x}" y="${gy - 12}" class="m">${l.text}</text>`).join('');
const gridBottom = gy + 7 * (cell + gap);

const stat = (x, value, label) => `<g transform="translate(${x} 0)"><text class="v">${esc(value)}</text><text class="l" y="34">${esc(label)}</text></g>`;
const dotC = [C.cyan, C.blue, C.violet, '#5EEAF5', '#A78BFA', '#60A5FA'];
let px = 0, py = 0;
const maxW = W - 96;
const langBadges = langList.map(([l, n], i) => {
  const label = `${l} · ${n}`, w = 42 + label.length * 9.2;
  if (px + w > maxW) { px = 0; py += 48; }
  const g = `<g transform="translate(${px} ${py})"><rect width="${w}" height="40" rx="20" fill="${C.panel}" stroke="${C.line}"/><circle cx="21" cy="20" r="6" fill="${dotC[i % 6]}"/><text x="36" y="27" class="lg">${esc(label)}</text></g>`;
  px += w + 8;
  return g;
}).join('');
const updated = new Date().toISOString().slice(0, 10);
const H = gridBottom + 140 + py;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="t d">
<title id="t">GitHub activity for ${USER}</title>
<desc id="d">${total} contributions in the last year across ${activeDays} active days. Most active month: ${monthName(bestMonth[0])}. ${publicRepos.length} public repositories. Primary languages: ${langList.map(([l, n]) => `${l} (${n})`).join(', ')}. Updated ${updated}.</desc>
<style>
  .h{font:600 26px 'Segoe UI',Inter,-apple-system,Helvetica,Arial,sans-serif;fill:${C.text}}
  .s{font:400 20px ui-monospace,'JetBrains Mono',Consolas,Menlo,monospace;fill:${C.muted}}
  .m{font:500 18px 'Segoe UI',Inter,-apple-system,Helvetica,Arial,sans-serif;fill:${C.muted}}
  .v{font:700 46px 'Segoe UI',Inter,-apple-system,Helvetica,Arial,sans-serif;fill:${C.text}}
  .l{font:400 22px 'Segoe UI',Inter,-apple-system,Helvetica,Arial,sans-serif;fill:${C.muted}}
  .lg{font:500 19px 'Segoe UI',Inter,-apple-system,Helvetica,Arial,sans-serif;fill:${C.text}}
</style>
<defs><linearGradient id="edge" x1="0" x2="1"><stop offset="0" stop-color="${C.cyan}"/><stop offset=".5" stop-color="${C.blue}"/><stop offset="1" stop-color="${C.violet}"/></linearGradient></defs>
<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="20" fill="${C.bg}" stroke="${C.line}" stroke-width="2"/>
<rect x="48" y="0" width="140" height="4" rx="2" fill="url(#edge)"/>
<text x="48" y="58" class="h">Contribution activity</text>
<text x="48" y="88" class="s">// last 12 months · public data · updated ${updated}</text>
<g transform="translate(48 162)">${stat(0, total, 'contributions')}${stat(250, activeDays, 'active days')}${stat(480, monthName(bestMonth[0]).split(' ')[0], 'most active month')}</g>
${monthsSvg}
${grid}
<g transform="translate(48 ${gridBottom + 28})">
  <text class="m" y="0">Less</text>
  ${C.levels.map((c, i) => `<rect x="${48 + i * 20}" y="-13" width="15" height="15" rx="3" fill="${c}"/>`).join('')}
  <text class="m" x="${48 + 5 * 20 + 6}" y="0">More</text>
  <text class="m" x="${W - 96}" y="0" text-anchor="end">primary language per public repo</text>
</g>
<g transform="translate(48 ${gridBottom + 58})">${langBadges}</g>
</svg>`;

writeFileSync(OUT, svg);
console.log(`activity.svg: ${total} contributions, ${activeDays} active days, best ${bestMonth[0]}, ${publicRepos.length} repos, langs ${JSON.stringify(langList)}, badges ${Math.round(px)}px wide`);

// ---- keep the README's text summary in step with the card -------------------
{
  const { readFileSync } = await import('node:fs');
  const readmeUrl = new URL('../README.md', import.meta.url);
  const readme = readFileSync(readmeUrl, 'utf8');
  const names = langList.map(([l]) => l);
  const langs = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names.join('');
  const line = `**${total} contributions** in the last 12 months across **${activeDays} active days**, most in **${monthName(bestMonth[0]).split(' ')[0]}**. Primary languages across ${publicRepos.length} public repos: ${langs}.`;
  const re = /(<!-- activity:start -->\n)[\s\S]*?(\n<!-- activity:end -->)/;
  if (!re.test(readme)) throw new Error('activity markers missing from README.md');
  writeFileSync(readmeUrl, readme.replace(re, `$1${line}$2`));
  console.log('README summary:', line);
}
