const { BANKING_TERMS, INTERNSHIP_TERMS } = require('./config');

const ROLE_SKILL_KEYWORDS = [
  'excel',
  'financial modeling',
  'valuation',
  'dcf',
  'accounting',
  'capital markets',
  'm&a',
  'python',
  'sql',
  'data analysis',
  'leadership',
  'presentation',
];

function buildRecommendations(jobs, profile, generatedAt = new Date()) {
  return jobs
    .map((job) => scoreJob(job, profile, generatedAt))
    .sort((a, b) => b.fitScore - a.fitScore || a.company.localeCompare(b.company))
    .slice(0, 30);
}

function scoreJob(job, profile, generatedAt = new Date()) {
  const jobText = normalize(
    [job.company, job.title, job.location, job.description, job.source].filter(Boolean).join(' '),
  );
  let score = 20;
  const reasons = [];
  const matchedKeywords = [];

  const bankingMatches = BANKING_TERMS.filter((term) => jobText.includes(term));
  if (bankingMatches.length > 0) {
    const points = Math.min(25, bankingMatches.length * 5);
    score += points;
    matchedKeywords.push(...bankingMatches.slice(0, 5));
    reasons.push(`Banking signal: ${bankingMatches.slice(0, 3).join(', ')}`);
  }

  if (INTERNSHIP_TERMS.some((term) => jobText.includes(term))) {
    score += 15;
    reasons.push('Internship or summer analyst role');
  }

  const resumeKeywords = [
    ...profile.financeKeywords,
    ...profile.technicalKeywords,
    ...profile.leadershipKeywords,
    ...profile.majors,
  ];
  const resumeRoleMatches = resumeKeywords.filter((keyword) => jobText.includes(keyword));
  if (resumeRoleMatches.length > 0) {
    const uniqueMatches = [...new Set(resumeRoleMatches)];
    score += Math.min(25, uniqueMatches.length * 6);
    matchedKeywords.push(...uniqueMatches);
    reasons.push(`Resume match: ${uniqueMatches.slice(0, 4).join(', ')}`);
  }

  if (profile.financeKeywords.length >= 3) {
    score += 12;
    reasons.push('Resume shows several finance-ready keywords');
  } else if (profile.financeKeywords.length > 0) {
    score += 6;
    reasons.push('Resume includes finance exposure');
  }

  if (profile.technicalKeywords.some((keyword) => ['excel', 'python', 'sql'].includes(keyword))) {
    score += 8;
    reasons.push('Technical skills can support modeling and analysis');
  }

  if (profile.leadershipKeywords.length > 0) {
    score += 5;
    reasons.push('Leadership signal for networking and interview stories');
  }

  if (job.sourceType === 'curated') {
    score -= 6;
    reasons.push('Curated source: verify current opening before applying');
  }

  const fitScore = Math.max(0, Math.min(100, Math.round(score)));
  return {
    ...job,
    fitScore,
    priority: priorityFromScore(fitScore),
    matchedKeywords: [...new Set(matchedKeywords)].slice(0, 8),
    missingKeywords: findMissingKeywords(profile).slice(0, 5),
    reasons: reasons.slice(0, 5),
    timeline: buildTimeline(job, generatedAt, fitScore),
  };
}

function buildTimeline(job, generatedAt = new Date(), fitScore = 0) {
  const start = new Date(generatedAt);
  const urgencyOffset = fitScore >= 80 ? 3 : fitScore >= 65 ? 5 : 7;
  const submitBy = addDays(start, urgencyOffset);
  const networkingBy = addDays(start, Math.max(1, urgencyOffset - 2));
  const prepBy = addDays(start, urgencyOffset + 4);
  const followUpBy = addDays(start, urgencyOffset + 7);

  return [
    {
      label: 'Tailor resume',
      due: toDateInput(start),
      detail: `Add 2-3 bullets tied to ${bestRoleSignal(job)} and measurable finance or analysis work.`,
    },
    {
      label: 'Network',
      due: toDateInput(networkingBy),
      detail: 'Message an alum, analyst, or student program recruiter with a concise fit note.',
    },
    {
      label: 'Apply',
      due: toDateInput(submitBy),
      detail:
        job.openStatus === 'verify'
          ? 'Check the posting is open, then submit before the role cycles close.'
          : 'Submit the application and save confirmation details in the tracker.',
    },
    {
      label: 'Interview prep',
      due: toDateInput(prepBy),
      detail: 'Practice why banking, walk me through your resume, accounting, valuation, and one market story.',
    },
    {
      label: 'Follow up',
      due: toDateInput(followUpBy),
      detail: 'Follow up with the contact or recruiter if there is no status update.',
    },
  ];
}

function findMissingKeywords(profile) {
  const existing = new Set([
    ...profile.financeKeywords,
    ...profile.technicalKeywords,
    ...profile.leadershipKeywords,
  ]);
  return ROLE_SKILL_KEYWORDS.filter((keyword) => !existing.has(keyword));
}

function bestRoleSignal(job) {
  const text = normalize([job.title, job.description].filter(Boolean).join(' '));
  return BANKING_TERMS.find((term) => text.includes(term)) || 'investment banking';
}

function priorityFromScore(score) {
  if (score >= 80) return 'High';
  if (score >= 65) return 'Medium';
  return 'Watch';
}

function addDays(date, days) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

function toDateInput(date) {
  return date.toISOString().slice(0, 10);
}

function normalize(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/\s+/g, ' ');
}

module.exports = {
  buildRecommendations,
  buildTimeline,
  scoreJob,
};
