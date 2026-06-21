const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');

const STORE_PATH = path.join(__dirname, '..', 'data', 'applications.json');

async function listApplications() {
  return readStore();
}

async function createApplication(payload) {
  const applications = await readStore();
  const now = new Date().toISOString();
  const application = {
    id: crypto.randomUUID(),
    company: payload.company,
    title: payload.title,
    location: payload.location || 'Not listed',
    url: payload.url,
    fitScore: payload.fitScore || 0,
    priority: payload.priority || 'Watch',
    status: payload.status || 'Researching',
    nextAction: payload.nextAction || nextTimelineAction(payload.timeline),
    nextActionDate: payload.nextActionDate || nextTimelineDate(payload.timeline),
    notes: payload.notes || '',
    timeline: Array.isArray(payload.timeline) ? payload.timeline : [],
    createdAt: now,
    updatedAt: now,
  };

  applications.unshift(application);
  await writeStore(applications);
  return application;
}

async function updateApplication(id, patch) {
  const applications = await readStore();
  const index = applications.findIndex((item) => item.id === id);
  if (index === -1) return null;

  applications[index] = {
    ...applications[index],
    ...allowedPatch(patch),
    updatedAt: new Date().toISOString(),
  };

  await writeStore(applications);
  return applications[index];
}

async function deleteApplication(id) {
  const applications = await readStore();
  const next = applications.filter((item) => item.id !== id);
  if (next.length === applications.length) return false;
  await writeStore(next);
  return true;
}

async function readStore() {
  await fs.mkdir(path.dirname(STORE_PATH), { recursive: true });
  try {
    const content = await fs.readFile(STORE_PATH, 'utf8');
    return JSON.parse(content);
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

async function writeStore(applications) {
  await fs.mkdir(path.dirname(STORE_PATH), { recursive: true });
  await fs.writeFile(STORE_PATH, `${JSON.stringify(applications, null, 2)}\n`);
}

function allowedPatch(patch) {
  const allowed = ['status', 'nextAction', 'nextActionDate', 'notes', 'priority'];
  return allowed.reduce((result, key) => {
    if (patch[key] !== undefined) result[key] = patch[key];
    return result;
  }, {});
}

function nextTimelineAction(timeline = []) {
  return timeline[0]?.label || 'Review posting';
}

function nextTimelineDate(timeline = []) {
  return timeline[0]?.due || new Date().toISOString().slice(0, 10);
}

module.exports = {
  createApplication,
  deleteApplication,
  listApplications,
  updateApplication,
};
