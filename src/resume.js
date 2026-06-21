const { PDFParse } = require('pdf-parse');

const FINANCE_KEYWORDS = [
  'accounting',
  'asset management',
  'banking',
  'bloomberg',
  'capital markets',
  'comparable companies',
  'corporate finance',
  'dcf',
  'equity research',
  'excel',
  'financial modeling',
  'forecasting',
  'investment banking',
  'lbo',
  'm&a',
  'pitch book',
  'private equity',
  'three statement',
  'valuation',
];

const TECHNICAL_KEYWORDS = [
  'python',
  'sql',
  'r',
  'tableau',
  'power bi',
  'vba',
  'javascript',
  'typescript',
  'data analysis',
  'automation',
  'statistics',
];

const LEADERSHIP_KEYWORDS = [
  'captain',
  'club',
  'committee',
  'founded',
  'leader',
  'leadership',
  'managed',
  'president',
  'treasurer',
  'vice president',
];

const MAJOR_KEYWORDS = [
  'accounting',
  'business',
  'computer science',
  'economics',
  'finance',
  'mathematics',
  'statistics',
];

async function extractResumeText(file, typedText = '') {
  const typed = String(typedText || '').trim();
  if (!file) {
    return typed;
  }

  const uploadedText = await readUploadedFile(file);
  return [typed, uploadedText].filter(Boolean).join('\n\n');
}

async function readUploadedFile(file) {
  const mime = file.mimetype || '';
  const name = file.originalname || '';

  if (mime === 'application/pdf' || name.toLowerCase().endsWith('.pdf')) {
    const parser = new PDFParse({ data: file.buffer });
    try {
      const result = await parser.getText();
      return result.text || '';
    } finally {
      await parser.destroy();
    }
  }

  if (
    mime.startsWith('text/') ||
    name.toLowerCase().endsWith('.txt') ||
    name.toLowerCase().endsWith('.md')
  ) {
    return file.buffer.toString('utf8');
  }

  return file.buffer.toString('utf8');
}

function analyzeResume(resumeText) {
  const text = normalize(resumeText);
  const financeKeywords = findMatches(text, FINANCE_KEYWORDS);
  const technicalKeywords = findMatches(text, TECHNICAL_KEYWORDS);
  const leadershipKeywords = findMatches(text, LEADERSHIP_KEYWORDS);
  const majors = findMatches(text, MAJOR_KEYWORDS);
  const graduationYears = [...new Set((resumeText.match(/\b20[2-3]\d\b/g) || []).slice(0, 5))];

  const topKeywords = [
    ...financeKeywords,
    ...technicalKeywords,
    ...leadershipKeywords,
    ...majors,
  ].slice(0, 15);

  return {
    textLength: resumeText.length,
    financeKeywords,
    technicalKeywords,
    leadershipKeywords,
    majors,
    graduationYears,
    topKeywords,
    hasResume: resumeText.trim().length > 0,
  };
}

function findMatches(text, keywords) {
  return keywords.filter((keyword) => text.includes(keyword));
}

function normalize(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/\s+/g, ' ');
}

module.exports = {
  analyzeResume,
  extractResumeText,
};
