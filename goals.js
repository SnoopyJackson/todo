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
  settings: 'goals_settings',
};

let now, todayKey, todayIdx;

// Everything that depends on the current date; runs on load and when the day changes
function setToday() {
  now = new Date();
  todayKey = localKey(now);
  todayIdx = (now.getDay() + 6) % 7; // 0 = Monday

  keys.daily   = 'goals_daily_'   + todayKey;
  keys.day     = 'goals_day_'     + todayKey;
  keys.monthly = 'goals_monthly_' + todayKey.slice(0,7);
  keys.yearly  = 'goals_yearly_'  + todayKey.slice(0,4);

  // Meta labels
  const longDate = now.toLocaleDateString('en-US', {weekday:'long', month:'long', day:'numeric'});
  const metas = {
    home:     longDate,
    daily:    longDate.toUpperCase(),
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
  state.day = loadDay(todayKey);
}
loadLists();

// Habits state: [{id, name, log: {date: bool}}]
state.habits = JSON.parse(localStorage.getItem(keys.habits) || '[]');

// Home settings: daily glasses, weekly sessions, and {name, lat, lon} of the weather city
state.settings = Object.assign({ water: 8, sport: 4, place: null }, JSON.parse(localStorage.getItem(keys.settings) || '{}'));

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
  if (id === 'daily') renderHome();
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

function toggleHabit(i) {
  const log = state.habits[i].log;
  log[todayKey] = !log[todayKey];
  localStorage.setItem(keys.habits, JSON.stringify(state.habits));
  renderHabits();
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

    cb.addEventListener('click', () => toggleHabit(i));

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
  renderHome();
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
  renderHome();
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

// ── HOME ──

// Per-day record: glasses of water, sport sessions, breathing minutes, weekly activities done
function loadDay(date) {
  return Object.assign({ water: 0, sport: 0, mind: 0, weekly: [] },
    JSON.parse(localStorage.getItem('goals_day_' + date) || '{}'));
}
function saveDay() { localStorage.setItem(keys.day, JSON.stringify(state.day)); }
function saveSettings() { localStorage.setItem(keys.settings, JSON.stringify(state.settings)); }

// Everything planned for today, from Daily, Weekly and Habits
function homeItems() {
  const items = state.daily.map((t, i) => ({
    text: t.text, done: !!t.done, tag: 'Daily', toggle: () => toggle('daily', i),
  }));

  // Weekly activities have no id, so repeats of the same text are numbered
  const seen = new Map();
  state.weekly[dayNames[todayIdx]].forEach(act => {
    const n = (seen.get(act.text) || 0) + 1;
    seen.set(act.text, n);
    const key = n > 1 ? `${act.text} (${n})` : act.text;
    items.push({
      text: act.text, done: state.day.weekly.includes(key), tag: 'Weekly',
      toggle: () => {
        const done = state.day.weekly;
        state.day.weekly = done.includes(key) ? done.filter(k => k !== key) : [...done, key];
        saveDay(); renderHome();
      },
    });
  });

  state.habits.forEach((h, i) => {
    const streak = calcStreak(h.log);
    items.push({
      text: h.name, done: !!h.log[todayKey], tag: streak ? `Habit · ${streak}d` : 'Habit',
      toggle: () => toggleHabit(i),
    });
  });
  return items;
}

let currentHomeItems = [], homeSignature = null, dayWon = false;

function renderHome() {
  const items = currentHomeItems = homeItems();
  const list = document.getElementById('list-home');

  // Rebuild only when the items change, so ticking one keeps its animation and focus
  const signature = JSON.stringify(items.map(it => [it.text, it.tag.split(' ')[0]]));
  if (signature !== homeSignature) {
    homeSignature = signature;
    list.innerHTML = '';
    items.forEach((_, i) => {
      const li = document.createElement('li');
      li.innerHTML = `
        <button type="button" class="home-item">
          <span class="check-box">
            <svg viewBox="0 0 10 8" fill="none" stroke="var(--bg)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="1,4 4,7 9,1"/>
            </svg>
          </span>
          <span class="home-label"><span></span></span>
          <span class="home-tag"></span>
        </button>`;
      li.firstElementChild.addEventListener('click', () => {
        if (!checkDay()) currentHomeItems[i].toggle();
      });
      list.appendChild(li);
    });
  }
  list.querySelectorAll('.home-item').forEach((btn, i) => {
    btn.classList.toggle('done', items[i].done);
    btn.setAttribute('aria-pressed', items[i].done);
    btn.querySelector('.home-label span').textContent = items[i].text;
    btn.querySelector('.home-tag').textContent = items[i].tag;
  });

  const total = items.length, done = items.filter(it => it.done).length;
  const pct = total === 0 ? 0 : Math.round(done/total*100);
  dayWon = total > 0 && done === total;
  document.getElementById('empty-home').style.display = total === 0 ? 'block' : 'none';
  document.getElementById('pf-home').style.width = pct + '%';
  document.getElementById('ps-home').textContent = `${done} of ${total} done today`;
  document.getElementById('pp-home').textContent = pct + '%';

  renderRituals();
  renderScene();
}

// Sessions since Monday
function weekSport() {
  let total = state.day.sport;
  for (let i = 1; i <= todayIdx; i++) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    total += loadDay(localKey(d)).sport;
  }
  return total;
}

function renderRituals() {
  const { water, sport } = state.settings;
  const glasses = state.day.water, sessions = weekSport();

  document.getElementById('water-fill').style.height = Math.min(glasses / water, 1) * 92 + '%';
  document.getElementById('water-count').textContent = `${glasses} of ${water}`;
  document.getElementById('water-less').disabled = glasses === 0;

  const stripes = document.getElementById('belt-stripes');
  while (stripes.children.length > sport) stripes.lastChild.remove();
  while (stripes.children.length < sport) stripes.appendChild(document.createElement('i'));
  [...stripes.children].forEach((s, i) => s.classList.toggle('on', i < sessions));
  document.getElementById('sport-count').textContent = `${sessions} of ${sport}`;
  document.getElementById('sport-less').disabled = state.day.sport === 0;

  if (!breathStart) {
    document.getElementById('mind-count').textContent = state.day.mind ? `${state.day.mind} min today` : '1 minute';
  }
}

function countRitual(id, step) {
  checkDay();
  state.day[id] = Math.max(0, state.day[id] + step);
  saveDay(); renderRituals();
}
['water', 'sport'].forEach(id => {
  document.getElementById(id + '-more').addEventListener('click', () => countRitual(id, 1));
  document.getElementById(id + '-less').addEventListener('click', () => countRitual(id, -1));
});

// One minute of breathing: 5 seconds in, 5 seconds out. Only a full minute counts.
const BREATH_MS = 60000;
let breathStart = 0, breathTimer = null;
const mindBtn = document.getElementById('mind-toggle');

function stopBreath() {
  clearInterval(breathTimer);
  breathStart = 0;
  mindBtn.classList.remove('breathing');
  mindBtn.setAttribute('aria-pressed', 'false');
  document.getElementById('mind-hint').textContent = 'tap to start';
  renderRituals();
}
function tickBreath() {
  const elapsed = Date.now() - breathStart;
  if (elapsed >= BREATH_MS) {
    stopBreath();
    countRitual('mind', 1);
    return;
  }
  document.getElementById('mind-count').textContent = Math.floor(elapsed / 5000) % 2 ? 'breathe out' : 'breathe in';
  document.getElementById('mind-hint').textContent = Math.ceil((BREATH_MS - elapsed) / 1000) + 's, tap to stop';
}
mindBtn.addEventListener('click', () => {
  if (breathStart) { stopBreath(); return; }
  breathStart = Date.now();
  mindBtn.classList.add('breathing');
  mindBtn.setAttribute('aria-pressed', 'true');
  breathTimer = setInterval(tickBreath, 250);
  tickBreath();
});

// ── SCENE ──
const scene = document.getElementById('scene');
for (let i = 0; i < 40; i++) {
  const drop = document.createElement('i');
  drop.className = 'drop';
  drop.style.left = i * 2.5 + '%';
  drop.style.animationDelay = -(i * 37 % 40) / 10 + 's';
  document.getElementById('scene-weather').appendChild(drop);
}
for (let i = 0; i < 7; i++) {
  const petal = document.createElement('i');
  petal.className = 'petal';
  petal.style.right = 80 + i * 13 + 'px';
  petal.style.animationDelay = -(i * 5 % 11) + 's';
  document.getElementById('scene-weather').appendChild(petal);
}

let weather = null; // {lat, lon, at, temp, code, sunrise, sunset}, times in ms
const HOUR = 3600000;

// Weather codes: https://open-meteo.com/en/docs
function describeWeather(code) {
  if (code <= 1) return ['clear', 'clear sky'];
  if (code === 2) return ['cloudy', 'some clouds'];
  if (code === 3) return ['overcast', 'overcast'];
  if (code <= 48) return ['fog', 'fog'];
  if (code <= 57) return ['rain', 'drizzle'];
  if (code <= 67 || (code >= 80 && code <= 82)) return ['rain', 'rain'];
  if (code <= 77 || code === 85 || code === 86) return ['snow', 'snow'];
  return ['storm', 'thunderstorm'];
}

// Today's sunrise and sunset; 7:00 and 19:00 until a city is set
function sunTimes(t) {
  const at = (ms, fallbackHour) => {
    const d = new Date(t);
    if (ms) { const s = new Date(ms); d.setHours(s.getHours(), s.getMinutes(), 0, 0); }
    else d.setHours(fallbackHour, 0, 0, 0);
    return d.getTime();
  };
  return [at(weather && weather.sunrise, 7), at(weather && weather.sunset, 19)];
}

// Seasons are reversed for a city south of the equator
function season(date) {
  const place = state.settings.place;
  const month = date.getMonth() + (place && place.lat < 0 ? 6 : 0);
  return ['winter', 'spring', 'summer', 'autumn'][Math.floor((month + 1) % 12 / 3)];
}

function renderScene() {
  const date = new Date(), t = date.getTime(), hour = date.getHours();
  const [rise, set] = sunTimes(t);
  const isDay = t >= rise && t < set;

  let phase = isDay ? 'day' : 'night';
  if (t > rise - 0.7 * HOUR && t < rise + 1.2 * HOUR) phase = 'dawn';
  if (t > set - 1.2 * HOUR && t < set + 0.7 * HOUR) phase = 'dusk';

  const fresh = weather && t - weather.at < 3 * HOUR;
  const [sky, words] = fresh ? describeWeather(weather.code) : ['clear', ''];
  scene.dataset.phase = phase;
  scene.dataset.sky = sky;
  scene.dataset.light = isDay ? 'sun' : 'moon';
  scene.dataset.season = season(date);

  // The sun crosses the sky from sunrise to sunset, the moon from sunset to sunrise
  const from = isDay ? rise : (t >= set ? set : set - 24 * HOUR);
  const to   = isDay ? set  : (t >= set ? rise + 24 * HOUR : rise);
  const p = (t - from) / (to - from);
  const x = Math.round(342 + 100 * p), y = Math.round(180 - 116 * Math.sin(Math.PI * p));
  document.getElementById('scene-orb').setAttribute('transform', `translate(${x} ${y})`);
  document.getElementById('scene-glint').setAttribute('transform', `translate(${x} 0)`);

  let title = ['Rest', 'well.'];
  if (hour >= 5 && hour < 12) title = ['Good', 'morning.'];
  else if (hour >= 12 && hour < 18) title = ['Today’s', 'focus.'];
  else if (hour >= 18 && hour < 22) title = ['Good', 'evening.'];
  if (dayWon) title = ['Day', 'won.'];
  const titleEl = document.getElementById('home-title');
  const html = `${title[0]}<br><em>${title[1]}</em>`;
  if (titleEl.dataset.title !== title.join(' ')) {
    titleEl.dataset.title = title.join(' ');
    titleEl.innerHTML = html;
  }

  const place = state.settings.place;
  document.getElementById('home-weather').textContent =
    fresh && place ? `${Math.round(weather.temp)}° · ${words} · ${place.name}` : (place ? place.name : '');
  document.getElementById('set-city').hidden = !!place;
}

// Weather comes from Open-Meteo, which gets only the rounded position of the chosen city
async function getJSON(url) {
  const res = await fetch(url, { referrerPolicy: 'no-referrer' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}

const isFor = (w, place) => !!w && !!place && w.lat === place.lat && w.lon === place.lon;

async function updateWeather() {
  const place = state.settings.place;
  if (!isFor(weather, place)) {
    const cached = JSON.parse(localStorage.getItem('goals_weather') || 'null');
    weather = isFor(cached, place) ? cached : null;
    renderScene();
  }
  if (!place || (weather && Date.now() - weather.at < HOUR / 2)) return;
  try {
    const data = await getJSON('https://api.open-meteo.com/v1/forecast' +
      `?latitude=${place.lat}&longitude=${place.lon}&current=temperature_2m,weather_code` +
      '&daily=sunrise,sunset&timezone=auto&forecast_days=1&timeformat=unixtime');
    if (!isFor(place, state.settings.place)) return; // the city changed meanwhile
    weather = {
      lat: place.lat, lon: place.lon, at: Date.now(),
      temp: data.current.temperature_2m, code: data.current.weather_code,
      sunrise: data.daily.sunrise[0] * 1000, sunset: data.daily.sunset[0] * 1000,
    };
    localStorage.setItem('goals_weather', JSON.stringify(weather));
    renderScene();
  } catch (err) {
    // No connection: the scene keeps following the clock
  }
}

// ── HOME SETTINGS ──
const cityInput = document.getElementById('city-input');
const cityStatus = document.getElementById('city-status');
const cityResults = document.getElementById('city-results');

function setPlace(place) {
  state.settings.place = place;
  saveSettings();
  cityResults.innerHTML = '';
  cityInput.value = '';
  renderSettings();
  updateWeather();
}

function renderSettings() {
  const { place, water, sport } = state.settings;
  cityStatus.textContent = place ? `Weather for ${place.name}` : 'No city set';
  document.getElementById('city-clear').hidden = !place;
  document.getElementById('water-target').value = water;
  document.getElementById('sport-target').value = sport;
}

document.getElementById('city-form').addEventListener('submit', async e => {
  e.preventDefault();
  const name = cityInput.value.trim();
  if (!name) return;
  cityResults.innerHTML = '';
  cityStatus.textContent = 'Searching…';
  try {
    const data = await getJSON('https://geocoding-api.open-meteo.com/v1/search?count=5&language=en&name=' + encodeURIComponent(name));
    const found = data.results || [];
    cityStatus.textContent = found.length ? 'Choose your city' : 'No city found with that name';
    found.forEach(r => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = [r.name, r.admin1, r.country].filter(Boolean).join(', ');
      // One decimal is about 10 km: enough for the weather
      const round = n => Math.round(n * 10) / 10;
      btn.addEventListener('click', () => setPlace({ name: r.name, lat: round(r.latitude), lon: round(r.longitude) }));
      cityResults.appendChild(btn);
    });
  } catch (err) {
    cityStatus.textContent = 'The search is not available right now. Try again later.';
  }
});
document.getElementById('city-clear').addEventListener('click', () => {
  localStorage.removeItem('goals_weather');
  setPlace(null);
});
document.getElementById('set-city').addEventListener('click', () => {
  document.getElementById('home-settings').open = true;
  cityInput.focus();
});

const validTarget = n => Number.isInteger(n) && n >= 1 && n <= 14;
['water', 'sport'].forEach(id => {
  document.getElementById(id + '-target').addEventListener('change', e => {
    const n = Number(e.target.value);
    if (validTarget(n)) { state.settings[id] = n; saveSettings(); }
    renderSettings(); renderRituals();
  });
});

// Init
['daily','monthly','yearly','longterm'].forEach(render);
renderWeekly();
renderHabits();
renderSettings();
updateWeather();

// Day rollover: move to the new day's lists if the page stays open past midnight
function checkDay() {
  if (localKey(new Date()) === todayKey) return false;
  setToday();
  loadLists();
  ['daily','monthly','yearly','longterm'].forEach(id => render(id));
  renderHabits();
  // Only move the highlight, so a half-typed weekly activity isn't lost
  document.querySelectorAll('.week-day').forEach((el, i) => el.classList.toggle('today', i === todayIdx));
  return true;
}
setInterval(checkDay, 15000);
setInterval(() => { if (!document.hidden) { renderScene(); updateWeather(); } }, 60000);
window.addEventListener('focus', checkDay);
window.addEventListener('pageshow', checkDay);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { checkDay(); renderScene(); updateWeather(); } });

// Backup
const isObject   = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const isTaskList = v => Array.isArray(v) && v.every(t => isObject(t) && typeof t.text === 'string');
const isCount    = v => Number.isInteger(v) && v >= 0;
const isPlace    = v => isObject(v) && typeof v.name === 'string' && Number.isFinite(v.lat) && Number.isFinite(v.lon);
const backupFormats = [
  [/^goals_(daily_\d{4}-\d{2}-\d{2}|monthly_\d{4}-\d{2}|yearly_\d{4}|longterm)$/, isTaskList],
  [/^goals_weekly$/, v => isObject(v) && Object.entries(v).every(([d, acts]) => dayNames.includes(d) && isTaskList(acts))],
  [/^goals_habits$/, v => Array.isArray(v) && v.every(h => isObject(h) && typeof h.name === 'string' && isObject(h.log))],
  [/^goals_day_\d{4}-\d{2}-\d{2}$/, v => isObject(v) && isCount(v.water) && isCount(v.sport) && isCount(v.mind) && Array.isArray(v.weekly) && v.weekly.every(t => typeof t === 'string')],
  [/^goals_settings$/, v => isObject(v) && validTarget(v.water) && validTarget(v.sport) && (v.place === null || isPlace(v.place))],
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
