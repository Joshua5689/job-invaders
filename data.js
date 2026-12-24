// Reads a job tracker CSV and turns it into waves. No game code in here.
(() => {
  const DAY = 864e5;
  const CHASE_AFTER = 14; // days without a reply before a job counts as overdue
  const MIN_WAVE = 8, MAX_WAVE = 40;
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

  // Column names we accept, in order of preference.
  const COLUMNS = {
    company: ['company', 'company name', 'employer', 'organisation', 'organization'],
    role: ['role', 'job title', 'title', 'position', 'job'],
    date: ['date applied', 'applied date', 'application date', 'applied on', 'date', 'applied'],
    status: ['status', 'application status', 'stage', 'status group'],
    platform: ['platform group', 'platform', 'source', 'job board'],
    location: ['location', 'city', 'location group'],
  };

  function parseCSV(text) {
    text = text.replace(/^\uFEFF/, '');
    const first = text.split(/\r?\n/, 1)[0];
    const sep = [',', ';', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0];
    const rows = [];
    let row = [], cell = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"' && cell === '') quoted = true;
      else if (c === sep) { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.map(r => r.map(c => c.trim())).filter(r => r.some(Boolean));
  }

  function makeDate(y, m, d) {
    y = +y; if (y < 100) y += 2000;
    const t = new Date(y, m - 1, +d);
    return t.getMonth() === m - 1 && t.getDate() === +d ? t : null;
  }

  // monthFirst: how to read 05/10/2026. Anything vague ("Before Sep 2026") gives null.
  function parseDate(s, monthFirst) {
    let m;
    if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/))) return makeDate(m[1], +m[2], m[3]);
    if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/)))
      return monthFirst ? makeDate(m[3], +m[1], m[2]) : makeDate(m[3], +m[2], m[1]);
    if ((m = s.match(/^(\d{1,2})[ -]([a-z]{3})[a-z]*[ ,-]+(\d{4}|\d{2})(?!\d)/i))) {
      const k = MONTHS.indexOf(m[2].toLowerCase()); return k < 0 ? null : makeDate(m[3], k + 1, m[1]);
    }
    if ((m = s.match(/^([a-z]{3})[a-z]* (\d{1,2}),? (\d{4})/i))) {
      const k = MONTHS.indexOf(m[1].toLowerCase()); return k < 0 ? null : makeDate(m[3], k + 1, m[2]);
    }
    return null;
  }

  // Order matters: "offer declined" is closed, "applied - acknowledged" is acknowledged.
  function groupStatus(s) {
    if (/not selected|reject|unsuccess|declin|not (progress|mov|proceed)|no longer|closed|withdr|filled/i.test(s)) return 'closed';
    if (/offer|accepted|hired/i.test(s)) return 'offer';
    if (/interview|shortlist|assessment|phone screen/i.test(s)) return 'interview';
    if (/acknowledg|review|received|viewed/i.test(s)) return 'ack';
    if (/await|applied|pending|sent|submitted|no response|waiting/i.test(s)) return 'waiting';
    return null;
  }

  function load(text, today = new Date()) {
    const table = parseCSV(text);
    let head = -1, cols = {};
    for (let i = 0; i < Math.min(10, table.length) && head < 0; i++) {
      const names = table[i].map(c => c.toLowerCase());
      const found = {};
      for (const [key, list] of Object.entries(COLUMNS)) {
        const hit = list.find(n => names.includes(n));
        found[key] = hit === undefined ? -1 : names.indexOf(hit);
      }
      if (found.status >= 0 && (found.company >= 0 || found.role >= 0)) { head = i; cols = found; }
    }
    if (head < 0) throw new Error('No header row found. The file needs columns named Company, Role, Date applied and Status.');
    const missing = ['company', 'role', 'date', 'status'].filter(k => cols[k] < 0);
    if (missing.length) throw new Error('Missing column: ' + missing.join(', ') + '. Rename your columns and try again.');

    const body = table.slice(head + 1);
    const monthFirst = body.some(r => { const m = (r[cols.date] || '').match(/^\d{1,2}[-/.](\d{1,2})[-/.]\d/); return m && +m[1] > 12; });
    const get = (r, k) => (cols[k] < 0 ? '' : r[cols[k]] || '');
    const jobs = [];
    let unknown = 0;
    for (const r of body) {
      const company = get(r, 'company'), role = get(r, 'role');
      if (!company && !role) continue;
      const status = get(r, 'status');
      const group = groupStatus(status);
      if (!group) unknown++;
      jobs.push(finish({
        id: jobs.length, company: company || 'Company not given', role: role || 'Role not given',
        date: parseDate(get(r, 'date'), monthFirst), status: status || 'No status', group: group || 'waiting',
        platform: get(r, 'platform'), location: get(r, 'location'),
      }, today));
    }
    if (!jobs.length) throw new Error('The header row was found, but there are no applications under it.');
    return { jobs, unknown, undated: jobs.filter(j => !j.date).length };
  }

  function finish(job, today) {
    const now = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    job.days = job.date ? Math.max(0, Math.round((now - job.date) / DAY)) : null;
    job.overdue = job.group === 'waiting' && (job.days === null || job.days >= CHASE_AFTER);
    return job;
  }

  function monday(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() - (d.getDay() + 6) % 7); }
  const short = d => d.getDate() + ' ' + 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[d.getMonth()];
  const long = d => short(d) + ' ' + d.getFullYear();

  function makeWaves(jobs) {
    const weeks = new Map();
    for (const j of jobs) if (j.date) {
      const k = +monday(j.date);
      if (!weeks.has(k)) weeks.set(k, []);
      weeks.get(k).push(j);
    }
    // Merge quiet weeks together.
    const merged = [];
    for (const k of [...weeks.keys()].sort((a, b) => a - b)) {
      const last = merged.at(-1), list = weeks.get(k);
      if (last && last.jobs.length < MIN_WAVE) { last.to = k; last.jobs.push(...list); }
      else merged.push({ from: k, to: k, jobs: [...list] });
    }
    if (merged.length > 1 && merged.at(-1).jobs.length < MIN_WAVE) {
      const tail = merged.pop(), last = merged.at(-1);
      last.to = tail.to; last.jobs.push(...tail.jobs);
    }
    const waves = merged.map(w => ({
      name: w.from === w.to ? 'Week of ' + short(new Date(w.from)) : short(new Date(w.from)) + ' to ' + short(new Date(w.to + 6.5 * DAY)),
      jobs: w.jobs,
    }));
    const undated = jobs.filter(j => !j.date);
    if (undated.length) waves.unshift({ name: 'Early days', jobs: undated });
    // Split busy weeks.
    return waves.flatMap(w => {
      const parts = Math.ceil(w.jobs.length / MAX_WAVE), size = Math.ceil(w.jobs.length / parts);
      return Array.from({ length: parts }, (_, i) => ({
        name: parts > 1 ? `${w.name}, part ${i + 1}` : w.name, jobs: w.jobs.slice(i * size, (i + 1) * size),
      }));
    });
  }

  function stats(jobs) {
    const count = g => jobs.filter(j => j.group === g).length;
    const replied = jobs.length - count('waiting');
    const platforms = {};
    for (const j of jobs) if (j.platform) {
      const p = platforms[j.platform] ||= { name: j.platform, n: 0, replied: 0 };
      p.n++; if (j.group !== 'waiting') p.replied++;
    }
    const best = Object.values(platforms).filter(p => p.n >= 5).sort((a, b) => b.replied / b.n - a.replied / a.n)[0];
    const weeks = [...new Set(jobs.filter(j => j.date).map(j => Math.round((+monday(j.date) + 12 * 36e5) / (7 * DAY))))].sort((a, b) => a - b);
    let streak = 0, run = 0;
    weeks.forEach((w, i) => { run = i && w - weeks[i - 1] === 1 ? run + 1 : 1; streak = Math.max(streak, run); });
    return {
      total: jobs.length, waiting: count('waiting'), closed: count('closed'), overdue: jobs.filter(j => j.overdue).length,
      interviews: count('interview') + count('offer'), offers: count('offer'),
      rate: jobs.length ? Math.round(replied / jobs.length * 100) : 0, best, streak,
    };
  }

  // Invented applications, dated back from today so the sample never goes stale.
  function sampleCSV(today = new Date()) {
    const companies = ['Nova Air', 'Pixel Pantry', 'Bluefin Bank', 'Cobalt Cargo', 'Tiny Turbine', 'Marble Mobile', 'Paper Kite Travel', 'Otter Insurance', 'Saffron Stores', 'Quiet Robot', 'Lighthouse Loans', 'Biscuit Games', 'Copper Cloud', 'Dune Delivery', 'Velvet Health', 'Humming Homes'];
    const roles = ['Product Owner', 'Project Manager', 'Data Analyst', 'UX Designer', 'Software Engineer', 'Delivery Lead', 'Marketing Manager', 'Support Lead', 'AI Product Manager'];
    const platforms = ['LinkedIn', 'Company website', 'LinkedIn', 'Indeed', 'Recruiter'];
    const places = ['Dubai', 'Remote', 'London', 'Bengaluru', 'Toronto'];
    const mix = ['Awaiting response', 'Acknowledged', 'Not selected', 'Awaiting response', 'Awaiting response', 'Acknowledged', 'Not selected'];
    const out = ['Date Applied,Company,Role,Platform,Location,Status'];
    const n = 72;
    for (let i = 0; i < n; i++) {
      const ago = 44 - Math.floor(i * 44 / n);
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ago);
      let status = mix[i * 5 % mix.length];
      if (ago < 7 && status === 'Not selected') status = 'Awaiting response';
      if ([9, 27, 40, 66].includes(i)) status = i === 27 ? 'Shortlisted' : 'Interviewing';
      if (i === 52) status = 'Offer';
      const iso = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
      out.push([iso, companies[i * 7 % 16], roles[i * 4 % 9], platforms[i * 3 % 5], places[i * 2 % 5], status].join(','));
    }
    return out.join('\n') + '\n';
  }

  globalThis.JobData = { load, makeWaves, stats, sampleCSV, parseDate, parseCSV, groupStatus, long, CHASE_AFTER };
})();
