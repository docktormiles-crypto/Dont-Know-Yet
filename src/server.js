const path = require('path');
const express = require('express');
const multer = require('multer');
const { analyzeResume, extractResumeText } = require('./resume');
const { buildRecommendations } = require('./scorer');
const { scrapeJobs } = require('./scraper');
const {
  createApplication,
  deleteApplication,
  listApplications,
  updateApplication,
} = require('./trackerStore');

const app = express();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
});
const port = process.env.PORT || 3000;

app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/api/recommendations', upload.single('resume'), async (req, res, next) => {
  try {
    const resumeText = await extractResumeText(req.file, req.body.resumeText);
    const profile = analyzeResume(resumeText);
    const extraSources = parseSourceInput(req.body.sources);
    const scrapeResult = await scrapeJobs(extraSources);
    const generatedAt = new Date();
    const recommendations = buildRecommendations(scrapeResult.jobs, profile, generatedAt);

    res.json({
      generatedAt: generatedAt.toISOString(),
      profile,
      sourceReports: scrapeResult.reports,
      liveCount: scrapeResult.liveCount,
      recommendations,
    });
  } catch (error) {
    next(error);
  }
});

app.get('/api/tracker', async (_req, res, next) => {
  try {
    res.json({ applications: await listApplications() });
  } catch (error) {
    next(error);
  }
});

app.post('/api/tracker', async (req, res, next) => {
  try {
    if (!req.body.company || !req.body.title || !req.body.url) {
      return res.status(400).json({ error: 'company, title, and url are required' });
    }

    const application = await createApplication(req.body);
    res.status(201).json({ application });
  } catch (error) {
    next(error);
  }
});

app.patch('/api/tracker/:id', async (req, res, next) => {
  try {
    const application = await updateApplication(req.params.id, req.body);
    if (!application) return res.status(404).json({ error: 'Application not found' });
    res.json({ application });
  } catch (error) {
    next(error);
  }
});

app.delete('/api/tracker/:id', async (req, res, next) => {
  try {
    const deleted = await deleteApplication(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Application not found' });
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

app.use((error, _req, res, _next) => {
  const status = error.status || 500;
  res.status(status).json({
    error: status >= 500 ? 'Server error' : error.message,
    detail: process.env.NODE_ENV === 'development' ? error.message : undefined,
  });
});

if (require.main === module) {
  app.listen(port, () => {
    console.log(`IBanking internship tracker running at http://localhost:${port}`);
  });
}

function parseSourceInput(value) {
  return String(value || '')
    .split(/\r?\n|,/)
    .map((source) => source.trim())
    .filter(Boolean);
}

module.exports = app;
