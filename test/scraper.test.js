const test = require('node:test');
const assert = require('node:assert/strict');
const { isBankingInternship, parseMarkdownJobs } = require('../src/scraper');

test('detects investment banking internship text', () => {
  assert.equal(
    isBankingInternship('Morgan Stanley Investment Banking Summer Analyst Intern - New York'),
    true,
  );
  assert.equal(isBankingInternship('Backend Software Engineer full time'), false);
});

test('parses open markdown job table rows', () => {
  const markdown = `
| Company | Role | Location | Application |
| --- | --- | --- | --- |
| Goldman Sachs | Investment Banking Summer Analyst Intern | New York | [Apply](https://example.com/gs) |
| ExampleCo | Software Engineer Intern | Remote | [Apply](https://example.com/sw) |
| Citi | Investment Banking Summer Analyst - Closed | New York | [Apply](https://example.com/citi) |
`;

  const jobs = parseMarkdownJobs(markdown, {
    name: 'Fixture source',
    url: 'https://example.com/jobs',
  });

  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].company, 'Goldman Sachs');
  assert.equal(jobs[0].url, 'https://example.com/gs');
});
