const test = require('node:test');
const assert = require('node:assert/strict');
const { scoreJob } = require('../src/scorer');

test('scores finance-heavy resume higher for investment banking internship', () => {
  const job = {
    company: 'J.P. Morgan',
    title: 'Investment Banking Summer Analyst',
    location: 'New York, NY',
    url: 'https://example.com/apply',
    source: 'Unit test',
    sourceType: 'live',
    description: 'M&A, valuation, capital markets, and financial modeling internship.',
  };
  const profile = {
    financeKeywords: ['valuation', 'financial modeling', 'm&a', 'excel'],
    technicalKeywords: ['python', 'sql'],
    leadershipKeywords: ['president'],
    majors: ['finance'],
  };

  const recommendation = scoreJob(job, profile, new Date('2026-06-21T00:00:00Z'));

  assert.equal(recommendation.priority, 'High');
  assert.ok(recommendation.fitScore >= 80);
  assert.equal(recommendation.timeline[0].due, '2026-06-21');
  assert.equal(recommendation.timeline[2].label, 'Apply');
});

test('curated jobs keep a verification reason', () => {
  const recommendation = scoreJob(
    {
      company: 'Goldman Sachs',
      title: 'Summer Analyst Program - Investment Banking',
      location: 'New York, NY',
      url: 'https://example.com',
      source: 'Curated',
      sourceType: 'curated',
      openStatus: 'verify',
      description: 'Investment banking summer analyst.',
    },
    {
      financeKeywords: ['excel'],
      technicalKeywords: [],
      leadershipKeywords: [],
      majors: [],
    },
    new Date('2026-06-21T00:00:00Z'),
  );

  assert.ok(recommendation.reasons.some((reason) => reason.includes('verify')));
});
