// Calendar date in local time as YYYY-MM-DD (toISOString would give the UTC date)
function localKey(d) {
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const dayNames  = ['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];
const dayLabels = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];

// Storage keys — daily resets each day, monthly each month, yearly each year, longterm persists
const keys = {
  weekly:   'goals_weekly',
  longterm: 'goals_longterm',
  habits:   'goals_habits',
};

let now, todayKey, todayIdx;

// Everything that depends on the current date; runs on load and when the day changes
function setToday() {
  now = new Date();
  todayKey = localKey(now);
  todayIdx = (now.getDay() + 6) % 7; // 0 = Monday

  keys.daily   = 'goals_daily_'   + todayKey;
  keys.monthly = 'goals_monthly_' + todayKey.slice(0,7);
  keys.yearly  = 'goals_yearly_'  + todayKey.slice(0,4);

  // Meta labels
  const metas = {
    daily:    now.toLocaleDateString('en-US', {weekday:'long', month:'long', day:'numeric'}).toUpperCase(),
    monthly:  now.toLocaleDateString('en-US', {month:'long', year:'numeric'}).toUpperCase(),
    yearly:   now.getFullYear().toString(),
    longterm: 'ONGOING · NO DEADLINE',
  };
  Object.entries(metas).forEach(([id, val]) => {
    const el = document.getElementById('meta-' + id);
    if (el) el.textContent = val;
  });
}
setToday();

// State
const state = {};
function loadLists() {
  ['daily','monthly','yearly','longterm'].forEach(id => {
    state[id] = JSON.parse(localStorage.getItem(keys[id]) || '[]');
  });
}
loadLists();

// Habits state: [{id, name, log: {date: bool}}]
state.habits = JSON.parse(localStorage.getItem(keys.habits) || '[]');

// Weekly timetable state: { monday: [{text}], ... }
state.weekly = JSON.parse(localStorage.getItem(keys.weekly) || '{}');
dayNames.forEach(d => { if (!state.weekly[d]) state.weekly[d] = []; });

function saveWeekly() { localStorage.setItem(keys.weekly, JSON.stringify(state.weekly)); }

function save(id) { localStorage.setItem(keys[id], JSON.stringify(state[id])); }

function esc(s) { return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

function render(id) {
  const list  = document.getElementById('list-' + id);
  const empty = document.getElementById('empty-' + id);
  const tasks = state[id];
  list.innerHTML = '';

  const total = tasks.length, done = tasks.filter(t=>t.done).length;
  const pct   = total === 0 ? 0 : Math.round(done/total*100);

  empty.style.display = total === 0 ? 'block' : 'none';
  document.getElementById('pf-' + id).style.width = pct + '%';
  document.getElementById('ps-' + id).textContent = `${done} of ${total} done`;
  document.getElementById('pp-' + id).textContent = pct + '%';

  renderHistory(id);

  tasks.forEach((task, i) => {
    const li = document.createElement('li');
    li.className = 'task-item' + (task.done ? ' done' : '');
    li.innerHTML = `
      <div class="check-box">
        <svg viewBox="0 0 10 8" fill="none" stroke="var(--bg)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="1,4 4,7 9,1"/>
        </svg>
      </div>
      <span class="task-label">${esc(task.text)}</span>
      <button class="del" title="Delete">×</button>
    `;
    li.querySelector('.check-box').addEventListener('click', () => toggle(id, i));
    li.querySelector('.task-label').addEventListener('click', () => toggle(id, i));
    li.querySelector('.del').addEventListener('click', () => remove(id, i));
    list.appendChild(li);
  });
}

function formatPeriod(id, period) {
  if (id === 'daily') {
    const d = new Date(period + 'T00:00:00');
    return d.toLocaleDateString('en-US', {weekday:'short', month:'short', day:'numeric'}).toUpperCase();
  }
  if (id === 'monthly') {
    const d = new Date(period + '-01T00:00:00');
    return d.toLocaleDateString('en-US', {month:'long', year:'numeric'}).toUpperCase();
  }
  return period;
}

function renderHistory(id) {
  const histEl = document.getElementById('history-' + id);
  if (!histEl) return;

  if (id === 'longterm') {
    const done = state.longterm.filter(t => t.done);
    histEl.innerHTML = '';
    if (done.length === 0) { histEl.style.display = 'none'; return; }
    histEl.style.display = 'block';
    const title = document.createElement('div');
    title.className = 'history-title';
    title.textContent = 'completed';
    histEl.appendChild(title);
    done.forEach(t => {
      const row = document.createElement('div');
      row.className = 'history-item done';
      row.textContent = t.text;
      histEl.appendChild(row);
    });
    return;
  }

  const prefix = 'goals_' + id + '_';
  const currentKey = keys[id];
  const histKeys = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k || !k.startsWith(prefix) || k === currentKey) continue;
    if (JSON.parse(localStorage.getItem(k) || '[]').length) histKeys.push(k); // skip emptied periods
  }
  histKeys.sort().reverse();
  const limited = histKeys.slice(0, 7);

  histEl.innerHTML = '';
  if (limited.length === 0) { histEl.style.display = 'none'; return; }

  histEl.style.display = 'block';
  const title = document.createElement('div');
  title.className = 'history-title';
  title.textContent = 'history';
  histEl.appendChild(title);

  limited.forEach(k => {
    const period = k.replace(prefix, '');
    const tasks = JSON.parse(localStorage.getItem(k) || '[]');
    const group = document.createElement('div');
    group.className = 'history-group';
    const label = document.createElement('div');
    label.className = 'history-period';
    label.textContent = formatPeriod(id, period);
    group.appendChild(label);
    tasks.forEach(t => {
      const row = document.createElement('div');
      row.className = 'history-item' + (t.done ? ' done' : '');
      row.textContent = t.text;
      group.appendChild(row);
    });
    histEl.appendChild(group);
  });
}

function toggle(id, i) {
  state[id][i].done = !state[id][i].done;
  save(id); render(id);
}

function remove(id, i) {
  state[id].splice(i, 1);
  save(id); render(id);
}

// Inputs
document.querySelectorAll('.add-row input').forEach(input => {
  input.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    checkDay();
    const val = e.target.value.trim();
    if (!val) return;
    const id = e.target.dataset.list;
    if (id === 'habits') {
      state.habits.push({ id: Date.now().toString(), name: val, log: {} });
      localStorage.setItem(keys.habits, JSON.stringify(state.habits));
      renderHabits();
    } else {
      state[id].push({ text: val, done: false });
      e.target.value = '';
      save(id); render(id);
    }
    e.target.value = '';
  });
});

// Streak calculator
function calcStreak(log) {
  let streak = 0;
  const d = new Date(now);
  if (!log[localKey(d)]) d.setDate(d.getDate()-1); // today still open: count up to yesterday
  while (true) {
    const k = localKey(d);
    if (log[k]) { streak++; d.setDate(d.getDate()-1); }
    else break;
  }
  return streak;
}

// Last 28 days keys
function last28() {
  const days = [];
  for (let i = 27; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    days.push(localKey(d));
  }
  return days;
}

function renderHabits() {
  const list  = document.getElementById('list-habits');
  const empty = document.getElementById('empty-habits');
  const habits = state.habits;
  list.innerHTML = '';

  const total = habits.length;
  const doneToday = habits.filter(h => h.log[todayKey]).length;
  const pct = total === 0 ? 0 : Math.round(doneToday/total*100);

  empty.style.display = total === 0 ? 'block' : 'none';
  document.getElementById('pf-habits').style.width = pct + '%';
  document.getElementById('ps-habits').textContent = `${doneToday} of ${total} done today`;
  document.getElementById('pp-habits').textContent = pct + '%';

  const days = last28();

  habits.forEach((habit, i) => {
    const streak = calcStreak(habit.log);
    const li = document.createElement('li');
    li.className = 'habit-item';

    const checkedToday = !!habit.log[todayKey];

    li.innerHTML = `
      <div class="habit-top">
        <div class="check-box ${checkedToday ? 'checked-h' : ''}">
          <svg viewBox="0 0 10 8" fill="none" stroke="var(--bg)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="1,4 4,7 9,1"/>
          </svg>
        </div>
        <span class="habit-name">${esc(habit.name)}</span>
        <span class="streak-badge">${streak > 0 ? '🔥 ' + streak + 'd' : ''}</span>
        <button class="del" title="Delete">×</button>
      </div>
      <div class="habit-grid-label">last 28 days</div>
      <div class="habit-grid" id="hgrid-${i}"></div>
    `;

    // Style today's check-box like others
    const cb = li.querySelector('.check-box');
    if (checkedToday) {
      cb.style.background = 'var(--habits)';
      cb.style.borderColor = 'var(--habits)';
      cb.querySelector('svg').style.opacity = '1';
    } else {
      cb.style.borderColor = 'var(--muted)';
    }

    cb.addEventListener('click', () => {
      habit.log[todayKey] = !habit.log[todayKey];
      localStorage.setItem(keys.habits, JSON.stringify(state.habits));
      renderHabits();
    });

    li.querySelector('.del').addEventListener('click', () => {
      state.habits.splice(i, 1);
      localStorage.setItem(keys.habits, JSON.stringify(state.habits));
      renderHabits();
    });

    list.appendChild(li);

    // Build dot grid
    const grid = document.getElementById('hgrid-' + i);
    days.forEach(day => {
      const dot = document.createElement('div');
      dot.className = 'day-dot' + (habit.log[day] ? ' checked' : '');
      dot.title = day;
      dot.addEventListener('click', () => {
        habit.log[day] = !habit.log[day];
        localStorage.setItem(keys.habits, JSON.stringify(state.habits));
        renderHabits();
      });
      grid.appendChild(dot);
    });
  });
}

function renderWeekly(focusDay) {
  const container = document.getElementById('weekly-days');
  container.innerHTML = '';
  let plannedDays = 0, totalCount = 0;

  dayNames.forEach((day, di) => {
    const acts = state.weekly[day];
    if (acts.length) plannedDays++;
    totalCount += acts.length;

    const block = document.createElement('div');
    block.className = 'week-day' + (di === todayIdx ? ' today' : '');
    block.dataset.day = day;
    block.innerHTML = `
      <div class="week-day-head">
        <span class="week-day-name">${dayLabels[di]}</span>
        <span class="week-day-count">${acts.length || ''}</span>
      </div>
      <div class="week-add-row" data-id="weekly">
        <span class="plus">+</span>
        <input type="text" placeholder="add activity\u2026" autocomplete="off">
        <span class="enter-hint">\u21B5</span>
      </div>
      <ul class="week-list"></ul>
    `;

    const input = block.querySelector('input');
    input.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      const val = e.target.value.trim();
      if (!val) return;
      state.weekly[day].push({ text: val });
      saveWeekly();
      renderWeekly(day);
    });

    const ul = block.querySelector('.week-list');
    acts.forEach((act, ai) => {
      const li = document.createElement('li');
      li.className = 'week-item';
      li.innerHTML = `
        <span class="week-dot"></span>
        <span class="week-label">${esc(act.text)}</span>
        <button class="del" title="Delete">\u00d7</button>
      `;
      li.querySelector('.del').addEventListener('click', () => {
        state.weekly[day].splice(ai, 1);
        saveWeekly();
        renderWeekly();
      });
      ul.appendChild(li);
    });

    container.appendChild(block);
  });

  const pct = Math.round(plannedDays / 7 * 100);
  document.getElementById('pf-weekly').style.width = pct + '%';
  document.getElementById('ps-weekly').textContent = `${plannedDays} of 7 days planned`;
  document.getElementById('pp-weekly').textContent = totalCount ? totalCount + ' total' : '';

  if (focusDay) {
    const fi = container.querySelector(`.week-day[data-day="${focusDay}"] input`);
    if (fi) fi.focus();
  }
}

// Tabs
document.querySelectorAll('.tab').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('panel-' + btn.dataset.id).classList.add('active');
  });
});

// Init
['daily','monthly','yearly','longterm'].forEach(render);
renderWeekly();
renderHabits();

// Day rollover: move to the new day's lists if the page stays open past midnight
function checkDay() {
  if (localKey(new Date()) === todayKey) return;
  setToday();
  loadLists();
  ['daily','monthly','yearly','longterm'].forEach(id => render(id));
  renderHabits();
  // Only move the highlight, so a half-typed weekly activity isn't lost
  document.querySelectorAll('.week-day').forEach((el, i) => el.classList.toggle('today', i === todayIdx));
}
setInterval(checkDay, 15000);
window.addEventListener('focus', checkDay);
window.addEventListener('pageshow', checkDay);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDay(); });

// Backup
const isObject   = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const isTaskList = v => Array.isArray(v) && v.every(t => isObject(t) && typeof t.text === 'string');
const backupFormats = [
  [/^goals_(daily_\d{4}-\d{2}-\d{2}|monthly_\d{4}-\d{2}|yearly_\d{4}|longterm)$/, isTaskList],
  [/^goals_weekly$/, v => isObject(v) && Object.entries(v).every(([d, acts]) => dayNames.includes(d) && isTaskList(acts))],
  [/^goals_habits$/, v => Array.isArray(v) && v.every(h => isObject(h) && typeof h.name === 'string' && isObject(h.log))],
];
const backupFormat = key => backupFormats.find(([pattern]) => pattern.test(key));

function storedGoals() {
  const stored = {};
  Object.keys(localStorage).filter(backupFormat).sort().forEach(k => { stored[k] = localStorage.getItem(k); });
  return stored;
}

function replaceStoredGoals(items) {
  Object.keys(storedGoals()).forEach(k => localStorage.removeItem(k));
  Object.entries(items).forEach(([k, v]) => localStorage.setItem(k, v));
}

function exportBackup() {
  const data = {};
  Object.entries(storedGoals()).forEach(([k, v]) => { data[k] = JSON.parse(v); });
  const backup = { app: 'goals', version: 1, exportedAt: new Date().toISOString(), data };
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `goals-backup-${localKey(new Date())}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// Returns the storage entries in a backup file, or throws if anything in it is not valid
function parseBackup(text) {
  const backup = JSON.parse(text);
  if (!isObject(backup) || backup.app !== 'goals' || backup.version !== 1 || !isObject(backup.data)) {
    throw new Error('Not a Goals backup');
  }
  const items = {};
  Object.entries(backup.data).forEach(([k, v]) => {
    const format = backupFormat(k);
    if (!format || !format[1](v)) throw new Error('Invalid entry: ' + k);
    items[k] = JSON.stringify(v);
  });
  return items;
}

async function importBackup(file) {
  let items;
  try {
    items = parseBackup(await file.text());
  } catch (err) {
    alert('This file is not a valid Goals backup. Nothing was changed.');
    return;
  }
  if (!confirm('Replace everything in Goals with this backup? Your current goals, history and habits will be overwritten.')) return;

  const previous = storedGoals();
  try {
    replaceStoredGoals(items);
  } catch (err) {
    replaceStoredGoals(previous);
    alert('The backup could not be saved in this browser. Your current data was kept.');
    return;
  }
  location.reload();
}

const importFile = document.getElementById('import-file');
document.getElementById('export-btn').addEventListener('click', exportBackup);
document.getElementById('import-btn').addEventListener('click', () => importFile.click());
importFile.addEventListener('change', () => {
  const file = importFile.files[0];
  importFile.value = ''; // lets the same file be chosen again
  if (file) importBackup(file);
});
