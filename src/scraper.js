const crypto = require('crypto');
const cheerio = require('cheerio');
const { BANK_COMPANIES, BANKING_TERMS, DEFAULT_SOURCES, INTERNSHIP_TERMS } = require('./config');
const { FALLBACK_JOBS } = require('./seedJobs');

const MAX_SOURCE_BYTES = 2_000_000;

async function scrapeJobs(extraSourceUrls = []) {
  const sources = normalizeSources(extraSourceUrls);
  const settled = await Promise.allSettled(sources.map((source) => scrapeSource(source)));
  const reports = settled.map((result, index) => {
    if (result.status === 'fulfilled') return result.value.report;
    return {
      ...sources[index],
      ok: false,
      count: 0,
      error: result.reason?.message || 'Unknown scraping error',
    };
  });

  const liveJobs = settled
    .filter((result) => result.status === 'fulfilled')
    .flatMap((result) => result.value.jobs);
  const uniqueLiveJobs = dedupeJobs(liveJobs);
  const jobs = dedupeJobs([...uniqueLiveJobs, ...FALLBACK_JOBS]).slice(0, 60);

  return {
    jobs,
    reports,
    liveCount: uniqueLiveJobs.length,
  };
}

async function scrapeSource(source) {
  const content = await fetchSource(source.url);
  const jobs = parseJobs(content, source);
  return {
    jobs,
    report: {
      ...source,
      ok: true,
      count: jobs.length,
    },
  };
}

async function fetchSource(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        accept: 'text/html,text/markdown,text/plain;q=0.9,*/*;q=0.8',
        'user-agent': 'IBankingInternshipTracker/1.0 (+local student project)',
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const text = await response.text();
    return text.slice(0, MAX_SOURCE_BYTES);
  } finally {
    clearTimeout(timeout);
  }
}

function parseJobs(content, source) {
  const markdownJobs = parseMarkdownJobs(content, source);
  if (markdownJobs.length > 0) {
    return markdownJobs;
  }
  return parseHtmlJobs(content, source);
}

function parseMarkdownJobs(content, source) {
  const lines = content.split(/\r?\n/);
  const jobs = [];
  let header = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('|') || !trimmed.endsWith('|')) continue;
    if (/^\|[\s:-]+\|/.test(trimmed)) continue;

    const cells = splitMarkdownRow(trimmed);
    if (cells.length < 2) continue;

    const plainCells = cells.map(stripMarkdown);
    if (plainCells.some((cell) => /company|role|title|location|application|link/i.test(cell))) {
      header = plainCells.map((cell) => cell.toLowerCase());
      continue;
    }

    const rawText = cells.join(' ');
    const text = stripMarkdown(rawText);
    if (!isLikelyOpen(text) || !isBankingInternship(text)) continue;

    const indexes = resolveIndexes(header);
    const company = plainCells[indexes.company] || companyFromSource(source.name);
    const title = plainCells[indexes.title] || summarizeTitle(text);
    const location = plainCells[indexes.location] || 'Not listed';
    const url = firstUrl(rawText) || source.url;

    jobs.push(makeJob({ company, title, location, url, source, description: text }));
  }

  return jobs;
}

function parseHtmlJobs(content, source) {
  const $ = cheerio.load(content);
  const jobs = [];

  $('a[href]').each((_, element) => {
    const anchor = $(element);
    const href = anchor.attr('href');
    if (!href) return;

    const context = normalizeWhitespace(
      [anchor.text(), anchor.parent().text(), anchor.closest('li, tr, article, div').text()]
        .filter(Boolean)
        .join(' '),
    );

    if (!isLikelyOpen(context) || !isBankingInternship(context)) return;

    const url = toAbsoluteUrl(href, source.url);
    const title = summarizeTitle(anchor.text() || context);
    jobs.push(
      makeJob({
        company: companyFromSource(source.name),
        title,
        location: extractLocation(context),
        url,
        source,
        description: context,
      }),
    );
  });

  return dedupeJobs(jobs);
}

function normalizeSources(extraSourceUrls = []) {
  const envSources = (process.env.JOB_SOURCE_URLS || '')
    .split(',')
    .map((url) => url.trim())
    .filter(Boolean);
  const uiSources = Array.isArray(extraSourceUrls)
    ? extraSourceUrls
    : String(extraSourceUrls || '')
        .split(/\r?\n|,/)
        .map((url) => url.trim())
        .filter(Boolean);

  const all = [...DEFAULT_SOURCES, ...envSources.map((url) => ({ url })), ...uiSources.map((url) => ({ url }))];
  const seen = new Set();

  return all
    .map((source) => {
      const url = typeof source === 'string' ? source : source.url;
      const name = typeof source === 'string' ? friendlySourceName(source) : source.name || friendlySourceName(source.url);
      return { name, url };
    })
    .filter((source) => {
      if (!/^https?:\/\//i.test(source.url) || seen.has(source.url)) return false;
      seen.add(source.url);
      return true;
    });
}

function splitMarkdownRow(row) {
  return row
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function resolveIndexes(header) {
  if (!header) {
    return { company: 0, title: 1, location: 2 };
  }

  return {
    company: findHeaderIndex(header, ['company', 'employer', 'firm']) ?? 0,
    title: findHeaderIndex(header, ['role', 'title', 'position', 'program']) ?? 1,
    location: findHeaderIndex(header, ['location', 'office']) ?? 2,
  };
}

function findHeaderIndex(header, options) {
  const index = header.findIndex((cell) => options.some((option) => cell.includes(option)));
  return index >= 0 ? index : null;
}

function isBankingInternship(value) {
  const text = normalize(value);
  const hasInternshipSignal = INTERNSHIP_TERMS.some((term) => text.includes(term));
  const hasBankingSignal =
    BANKING_TERMS.some((term) => text.includes(term)) ||
    BANK_COMPANIES.some((company) => text.includes(company));

  return hasInternshipSignal && hasBankingSignal;
}

function isLikelyOpen(value) {
  const text = normalize(value);
  return !(
    text.includes('closed') ||
    text.includes('archived') ||
    text.includes('not accepting') ||
    text.includes('no longer available') ||
    text.includes('🔒')
  );
}

function makeJob({ company, title, location, url, source, description }) {
  const cleanCompany = normalizeWhitespace(company) || companyFromSource(source.name);
  const cleanTitle = normalizeWhitespace(title) || 'Investment Banking Internship';
  const cleanLocation = normalizeWhitespace(location) || 'Not listed';
  const id = crypto
    .createHash('sha1')
    .update(`${cleanCompany}|${cleanTitle}|${url}`)
    .digest('hex')
    .slice(0, 12);

  return {
    id,
    company: cleanCompany,
    title: cleanTitle,
    location: cleanLocation,
    url,
    source: source.name,
    sourceType: 'live',
    openStatus: 'open-signal',
    description: normalizeWhitespace(description).slice(0, 500),
    scrapedAt: new Date().toISOString(),
  };
}

function dedupeJobs(jobs) {
  const seen = new Set();
  return jobs.filter((job) => {
    const key = `${normalize(job.url)}|${normalize(job.company)}|${normalize(job.title)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function stripMarkdown(value) {
  return normalizeWhitespace(
    String(value || '')
      .replace(/!\[[^\]]*]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)]\(([^)]+)\)/g, '$1')
      .replace(/<[^>]+>/g, ' ')
      .replace(/[*_`~]/g, ' '),
  );
}

function firstUrl(value) {
  const markdownMatch = String(value || '').match(/\[[^\]]+]\((https?:\/\/[^)]+)\)/i);
  if (markdownMatch) return markdownMatch[1];
  const rawMatch = String(value || '').match(/https?:\/\/[^\s|)]+/i);
  return rawMatch ? rawMatch[0] : null;
}

function toAbsoluteUrl(href, base) {
  try {
    return new URL(href, base).toString();
  } catch {
    return href;
  }
}

function summarizeTitle(value) {
  const cleaned = normalizeWhitespace(value).replace(/\s+-\s+Apply.*$/i, '');
  if (cleaned.length <= 100) return cleaned;
  return `${cleaned.slice(0, 97)}...`;
}

function extractLocation(value) {
  const match = String(value || '').match(
    /\b(New York|London|Chicago|Charlotte|Houston|San Francisco|Boston|Los Angeles|Toronto|Remote|Multiple)\b[^.;|)]*/i,
  );
  return match ? normalizeWhitespace(match[0]) : 'Not listed';
}

function companyFromSource(name) {
  return normalizeWhitespace(String(name || '').replace(/\b(careers|jobs|students|internships|summer|2026)\b/gi, '')) || 'Unknown firm';
}

function friendlySourceName(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'Custom source';
  }
}

function normalizeWhitespace(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function normalize(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/\s+/g, ' ');
}

module.exports = {
  isBankingInternship,
  parseHtmlJobs,
  parseJobs,
  parseMarkdownJobs,
  scrapeJobs,
};
