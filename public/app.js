const form = document.querySelector('#resume-form');
const scanButton = document.querySelector('#scan-button');
const statusEl = document.querySelector('#status');
const profileSummary = document.querySelector('#profile-summary');
const sourceList = document.querySelector('#source-list');
const recommendationsEl = document.querySelector('#recommendations');
const trackerEl = document.querySelector('#tracker');
const recommendationTemplate = document.querySelector('#recommendation-template');

const statusOptions = ['Researching', 'Networking', 'Applied', 'Interviewing', 'Offer', 'Rejected', 'Archived'];

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  setStatus('Scanning live sources and scoring fit...', true);

  try {
    const formData = new FormData(form);
    const response = await fetch('/api/recommendations', {
      method: 'POST',
      body: formData,
    });
    const payload = await parseJson(response);

    renderProfile(payload.profile);
    renderSources(payload.sourceReports, payload.liveCount);
    renderRecommendations(payload.recommendations);
    setStatus(`Scan complete: ${payload.recommendations.length} recommendations generated.`, false);
  } catch (error) {
    setStatus(error.message, false);
  }
});

loadTracker();

function renderProfile(profile) {
  profileSummary.className = 'profile-grid';
  profileSummary.replaceChildren(
    profileBlock('Finance', profile.financeKeywords),
    profileBlock('Technical', profile.technicalKeywords),
    profileBlock('Leadership', profile.leadershipKeywords),
    profileBlock('Majors / years', [...profile.majors, ...profile.graduationYears]),
  );
}

function profileBlock(label, values) {
  const block = document.createElement('div');
  const title = document.createElement('strong');
  const content = document.createElement('p');
  title.textContent = label;
  content.textContent = values.length ? values.join(', ') : 'No strong signal detected yet.';
  block.append(title, content);
  return block;
}

function renderSources(reports = [], liveCount = 0) {
  sourceList.replaceChildren();
  const summary = document.createElement('li');
  summary.textContent = `${liveCount} live banking internship matches before curated seeds.`;
  sourceList.append(summary);

  for (const report of reports) {
    const item = document.createElement('li');
    item.textContent = report.ok
      ? `${report.name}: ${report.count} matches`
      : `${report.name}: ${report.error}`;
    sourceList.append(item);
  }
}

function renderRecommendations(recommendations) {
  recommendationsEl.className = 'card-list';
  recommendationsEl.replaceChildren();

  if (!recommendations.length) {
    recommendationsEl.className = 'card-list empty';
    recommendationsEl.textContent = 'No recommendations found. Add more source URLs or broaden resume text.';
    return;
  }

  for (const recommendation of recommendations) {
    const node = recommendationTemplate.content.firstElementChild.cloneNode(true);
    node.querySelector('.company').textContent = `${recommendation.company} / ${recommendation.priority}`;
    node.querySelector('.title').textContent = recommendation.title;
    node.querySelector('.location').textContent = recommendation.location;
    node.querySelector('.score').textContent = recommendation.fitScore;

    const chips = node.querySelector('.chips');
    chips.replaceChildren(
      ...['source: ' + recommendation.source, ...recommendation.matchedKeywords].map(makeChip),
    );

    const reasons = node.querySelector('.reasons');
    reasons.replaceChildren(...recommendation.reasons.map(makeListItem));

    const timeline = node.querySelector('.timeline');
    timeline.replaceChildren(...recommendation.timeline.map(makeTimelineStep));

    const applyLink = node.querySelector('.apply-link');
    applyLink.href = recommendation.url;

    const trackButton = node.querySelector('.track-button');
    trackButton.addEventListener('click', () => addToTracker(recommendation, trackButton));

    recommendationsEl.append(node);
  }
}

async function addToTracker(recommendation, button) {
  button.disabled = true;
  button.textContent = 'Adding...';

  try {
    const response = await fetch('/api/tracker', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(recommendation),
    });
    await parseJson(response);
    button.textContent = 'Tracked';
    await loadTracker();
  } catch (error) {
    button.disabled = false;
    button.textContent = 'Add to tracker';
    setStatus(error.message, false);
  }
}

async function loadTracker() {
  try {
    const response = await fetch('/api/tracker');
    const payload = await parseJson(response);
    renderTracker(payload.applications);
  } catch (error) {
    trackerEl.textContent = error.message;
  }
}

function renderTracker(applications = []) {
  trackerEl.replaceChildren();

  if (!applications.length) {
    trackerEl.className = 'tracker empty';
    trackerEl.textContent = 'No tracked applications yet.';
    return;
  }

  trackerEl.className = 'tracker card-list';

  for (const application of applications) {
    const item = document.createElement('article');
    item.className = 'tracker-item';

    const header = document.createElement('div');
    const company = document.createElement('p');
    const title = document.createElement('h3');
    const link = document.createElement('a');
    company.className = 'meta';
    company.textContent = `${application.company} / ${application.priority} / ${application.fitScore}`;
    title.textContent = application.title;
    link.href = application.url;
    link.target = '_blank';
    link.rel = 'noreferrer';
    link.textContent = application.location;
    header.append(company, title, link);

    const row = document.createElement('div');
    row.className = 'tracker-row';

    const status = makeSelect(statusOptions, application.status);
    const action = makeInput('text', application.nextAction || '');
    const date = makeInput('date', application.nextActionDate || '');
    const notes = makeInput('text', application.notes || '');
    const remove = document.createElement('button');
    remove.className = 'danger';
    remove.type = 'button';
    remove.textContent = 'Delete';

    row.append(
      wrapControl('Status', status),
      wrapControl('Next action', action),
      wrapControl('Due', date),
      wrapControl('Notes', notes),
      remove,
    );

    const save = debounce(() => {
      updateTracker(application.id, {
        status: status.value,
        nextAction: action.value,
        nextActionDate: date.value,
        notes: notes.value,
      });
    }, 350);

    status.addEventListener('change', save);
    action.addEventListener('input', save);
    date.addEventListener('change', save);
    notes.addEventListener('input', save);
    remove.addEventListener('click', () => deleteTracker(application.id));

    item.append(header, row);
    trackerEl.append(item);
  }
}

async function updateTracker(id, patch) {
  const response = await fetch(`/api/tracker/${id}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(patch),
  });
  await parseJson(response);
}

async function deleteTracker(id) {
  const response = await fetch(`/api/tracker/${id}`, { method: 'DELETE' });
  if (!response.ok) {
    await parseJson(response);
  }
  await loadTracker();
}

function makeChip(text) {
  const chip = document.createElement('span');
  chip.className = 'chip';
  chip.textContent = text;
  return chip;
}

function makeListItem(text) {
  const item = document.createElement('li');
  item.textContent = text;
  return item;
}

function makeTimelineStep(step) {
  const item = document.createElement('div');
  const title = document.createElement('strong');
  const due = document.createElement('span');
  const detail = document.createElement('p');
  item.className = 'timeline-step';
  title.textContent = step.label;
  due.textContent = step.due;
  detail.textContent = step.detail;
  item.append(title, due, detail);
  return item;
}

function makeSelect(options, selected) {
  const select = document.createElement('select');
  for (const option of options) {
    const element = document.createElement('option');
    element.value = option;
    element.textContent = option;
    element.selected = option === selected;
    select.append(element);
  }
  return select;
}

function makeInput(type, value) {
  const input = document.createElement('input');
  input.type = type;
  input.value = value;
  return input;
}

function wrapControl(labelText, control) {
  const label = document.createElement('label');
  label.textContent = labelText;
  label.append(control);
  return label;
}

async function parseJson(response) {
  const payload = response.status === 204 ? {} : await response.json();
  if (!response.ok) {
    throw new Error(payload.error || 'Request failed');
  }
  return payload;
}

function setStatus(message, busy) {
  statusEl.textContent = message;
  scanButton.disabled = busy;
}

function debounce(callback, wait) {
  let timeout;
  return (...args) => {
    clearTimeout(timeout);
    timeout = setTimeout(() => callback(...args), wait);
  };
}
