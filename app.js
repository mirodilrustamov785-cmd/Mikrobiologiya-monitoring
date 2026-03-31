const STORAGE_KEY = 'student_monitor_pro_records_v2_ru';
const SETTINGS_KEY = 'student_monitor_pro_settings_v1_ru';

const weights = {
  test: 0.30,
  practical: 0.25,
  independent: 0.15,
  attendance: 0.10,
  midterm: 0.10,
  final: 0.10
};

const els = {
  form: document.getElementById('studentForm'),
  recordId: document.getElementById('recordId'),
  studentId: document.getElementById('studentId'),
  fullName: document.getElementById('fullName'),
  groupName: document.getElementById('groupName'),
  subject: document.getElementById('subject'),
  teacher: document.getElementById('teacher'),
  semester: document.getElementById('semester'),
  recordDate: document.getElementById('recordDate'),
  status: document.getElementById('status'),
  notes: document.getElementById('notes'),
  testScore: document.getElementById('testScore'),
  practicalScore: document.getElementById('practicalScore'),
  independentScore: document.getElementById('independentScore'),
  attendanceScore: document.getElementById('attendanceScore'),
  midtermScore: document.getElementById('midtermScore'),
  finalScore: document.getElementById('finalScore'),
  totalResult: document.getElementById('totalResult'),
  categoryResult: document.getElementById('categoryResult'),
  commentResult: document.getElementById('commentResult'),
  flagResult: document.getElementById('flagResult'),
  formModeBadge: document.getElementById('formModeBadge'),
  recordCount: document.getElementById('recordCount'),
  uniqueStudentCount: document.getElementById('uniqueStudentCount'),
  averageScore: document.getElementById('averageScore'),
  riskCount: document.getElementById('riskCount'),
  excellentCount: document.getElementById('excellentCount'),
  bestGroup: document.getElementById('bestGroup'),
  tableSummary: document.getElementById('tableSummary'),
  studentTableBody: document.getElementById('studentTableBody'),
  groupSummaryBody: document.getElementById('groupSummaryBody'),
  attentionList: document.getElementById('attentionList'),
  searchInput: document.getElementById('searchInput'),
  groupFilter: document.getElementById('groupFilter'),
  subjectFilter: document.getElementById('subjectFilter'),
  categoryFilter: document.getElementById('categoryFilter'),
  sortSelect: document.getElementById('sortSelect'),
  storageBadge: document.getElementById('storageBadge'),
  syncBtn: document.getElementById('syncBtn'),
  seedDemoBtn: document.getElementById('seedDemoBtn'),
  calculateBtn: document.getElementById('calculateBtn'),
  exportCsvBtn: document.getElementById('exportCsvBtn'),
  exportJsonBtn: document.getElementById('exportJsonBtn'),
  importJsonInput: document.getElementById('importJsonInput'),
  clearAllBtn: document.getElementById('clearAllBtn'),
  resetFormBtn: document.getElementById('resetFormBtn'),
  resetFiltersBtn: document.getElementById('resetFiltersBtn'),
  toast: document.getElementById('toast')
};

let categoryChart = null;
let subjectChart = null;
let filteredRecordsCache = [];
let filtersInitialized = false;

const cloud = {
  enabled: false,
  db: null,
  collection: 'studentMonitorRecords'
};

function todayValue() {
  return new Date().toISOString().slice(0, 10);
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add('show');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => {
    els.toast.classList.remove('show');
  }, 2400);
}

function safeNumber(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 0;
  return Math.min(100, Math.max(0, parsed));
}

function uid() {
  return `rec_${Date.now()}_${Math.random().toString(16).slice(2, 10)}`;
}

function loadSettings() {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {};
  } catch (error) {
    console.error('Settings load error', error);
    return {};
  }
}

function saveSettings(partialSettings) {
  const current = loadSettings();
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...current, ...partialSettings }));
}

function loadRecords() {
  try {
    const records = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    return Array.isArray(records) ? records : [];
  } catch (error) {
    console.error('Storage load error', error);
    return [];
  }
}

function saveRecords(records) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}

function calculateTotalFromScores(scores) {
  const total =
    safeNumber(scores.testScore) * weights.test +
    safeNumber(scores.practicalScore) * weights.practical +
    safeNumber(scores.independentScore) * weights.independent +
    safeNumber(scores.attendanceScore) * weights.attendance +
    safeNumber(scores.midtermScore) * weights.midterm +
    safeNumber(scores.finalScore) * weights.final;

  return Math.round(total * 100) / 100;
}

function getCategory(score) {
  if (score >= 86) {
    return {
      name: "Отлично",
      className: 'a-lo',
      comment: 'Высокий результат. Можно направить на более сложные задания и исследовательскую работу.'
    };
  }
  if (score >= 71) {
    return {
      name: 'Хорошо',
      className: 'yaxshi',
      comment: 'Стабильный результат. Рекомендуется усилить практические навыки.'
    };
  }
  if (score >= 56) {
    return {
      name: 'Удовлетворительно',
      className: 'qoniqarli',
      comment: 'Требуются дополнительное закрепление, повторные занятия и сопровождение наставника.'
    };
  }
  return {
    name: 'Группа риска',
    className: 'xavf',
    comment: 'Необходимы срочная педагогическая поддержка, индивидуальный план и повторный контроль.'
  };
}

function getFormScores() {
  return {
    testScore: safeNumber(els.testScore.value),
    practicalScore: safeNumber(els.practicalScore.value),
    independentScore: safeNumber(els.independentScore.value),
    attendanceScore: safeNumber(els.attendanceScore.value),
    midtermScore: safeNumber(els.midtermScore.value),
    finalScore: safeNumber(els.finalScore.value)
  };
}

function normalizeText(text) {
  return String(text || '').trim();
}

function getTrendMeta(candidateRecord, records, ignoreId = null) {
  const history = records
    .filter(item => item.id !== ignoreId)
    .filter(item =>
      item.studentId.toLowerCase() === candidateRecord.studentId.toLowerCase() &&
      item.subject.toLowerCase() === candidateRecord.subject.toLowerCase()
    )
    .sort((a, b) => new Date(a.recordDate) - new Date(b.recordDate));

  if (!history.length) {
    return { direction: 'new', delta: 0, previousAvg: null };
  }

  const previousAvg = history.reduce((sum, item) => sum + item.total, 0) / history.length;
  const delta = Math.round((candidateRecord.total - previousAvg) * 100) / 100;

  let direction = 'stable';
  if (delta >= 5) direction = 'up';
  else if (delta <= -5) direction = 'down';

  return { direction, delta, previousAvg: Math.round(previousAvg * 100) / 100 };
}

function getRiskFlags(record, records, ignoreId = null) {
  const flags = [];

  if (record.attendanceScore < 60) flags.push('Низкая посещаемость');
  if (record.finalScore < 50) flags.push('Слабый итоговый контроль');
  if (record.practicalScore < 55) flags.push('Слабая практика');
  if (record.testScore < 50) flags.push('Низкий результат теста');
  if (record.total < 56) flags.push('Общий показатель критический');
  if (record.status === 'Академическая задолженность') flags.push('Академическая задолженностьlik mavjud');

  const trend = getTrendMeta(record, records, ignoreId);
  if (trend.direction === 'down') flags.push(`Снижение по сравнению с предыдущим результатом (${trend.delta})`);
  if (trend.direction === 'up') flags.push(`Oldingi natijaga nisbatan рост (+${trend.delta})`);

  return { flags, trend };
}

function buildRecordPayload(ignoreId = null) {
  const scores = getFormScores();
  const total = calculateTotalFromScores(scores);
  const category = getCategory(total);

  const draft = {
    id: normalizeText(els.recordId.value) || uid(),
    studentId: normalizeText(els.studentId.value),
    fullName: normalizeText(els.fullName.value),
    groupName: normalizeText(els.groupName.value),
    subject: normalizeText(els.subject.value),
    teacher: normalizeText(els.teacher.value),
    semester: normalizeText(els.semester.value),
    recordDate: normalizeText(els.recordDate.value) || todayValue(),
    status: normalizeText(els.status.value) || 'Активный',
    notes: normalizeText(els.notes.value),
    ...scores,
    total,
    category: category.name,
    categoryClass: category.className,
    comment: category.comment
  };

  const records = loadRecords();
  const risk = getRiskFlags(draft, records, ignoreId);

  return {
    ...draft,
    riskFlags: risk.flags,
    trendDirection: risk.trend.direction,
    trendDelta: risk.trend.delta,
    updatedAt: new Date().toISOString(),
    createdAt: ignoreId
      ? (records.find(item => item.id === ignoreId)?.createdAt || new Date().toISOString())
      : new Date().toISOString()
  };
}

function updateResultBox(record) {
  els.totalResult.textContent = record.total.toFixed(2);
  els.categoryResult.textContent = record.category;
  els.commentResult.textContent = record.comment;

  els.flagResult.innerHTML = '';
  if (!record.riskFlags.length) {
    els.flagResult.textContent = 'Пока не выявлено';
    els.flagResult.classList.add('empty-text');
    return;
  }

  els.flagResult.classList.remove('empty-text');
  record.riskFlags.forEach(flag => {
    const pill = document.createElement('span');
    pill.className = 'flag-pill';
    pill.textContent = flag;
    els.flagResult.appendChild(pill);
  });
}

function validateForm() {
  const requiredTextFields = [els.studentId, els.fullName, els.groupName, els.subject, els.recordDate];
  const isValid = requiredTextFields.every(field => normalizeText(field.value));
  if (!isValid) {
    showToast('Заполните обязательные поля.');
    return false;
  }
  return true;
}

function makeCell(text) {
  const td = document.createElement('td');
  td.textContent = text;
  return td;
}

function makeBadge(text, className) {
  const span = document.createElement('span');
  span.className = `badge ${className}`;
  span.textContent = text;
  return span;
}

function renderFilters(records) {
  const settings = loadSettings();
  const groups = [...new Set(records.map(item => item.groupName).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const subjects = [...new Set(records.map(item => item.subject).filter(Boolean))].sort((a, b) => a.localeCompare(b));

  const selectedGroup = normalizeText(els.groupFilter.value) || settings.groupFilter || '';
  const selectedSubject = normalizeText(els.subjectFilter.value) || settings.subjectFilter || '';

  populateSelect(els.groupFilter, groups, 'Все', selectedGroup);
  populateSelect(els.subjectFilter, subjects, 'Все', selectedSubject);
}

function populateSelect(select, items, defaultLabel, selectedValue) {
  const current = selectedValue || '';
  select.innerHTML = '';
  const defaultOption = document.createElement('option');
  defaultOption.value = '';
  defaultOption.textContent = defaultLabel;
  select.appendChild(defaultOption);

  items.forEach(item => {
    const option = document.createElement('option');
    option.value = item;
    option.textContent = item;
    option.selected = item === current;
    select.appendChild(option);
  });
}

function applyFilters(records) {
  const query = normalizeText(els.searchInput.value).toLowerCase();
  const group = normalizeText(els.groupFilter.value);
  const subject = normalizeText(els.subjectFilter.value);
  const category = normalizeText(els.categoryFilter.value);
  const sortBy = normalizeText(els.sortSelect.value) || 'date_desc';

  saveSettings({
    searchInput: els.searchInput.value,
    groupFilter: group,
    subjectFilter: subject,
    categoryFilter: category,
    sortSelect: sortBy
  });

  let result = records.filter(record => {
    const searchable = [
      record.studentId,
      record.fullName,
      record.groupName,
      record.subject,
      record.teacher,
      record.status,
      record.notes
    ].join(' ').toLowerCase();

    if (query && !searchable.includes(query)) return false;
    if (group && record.groupName !== group) return false;
    if (subject && record.subject !== subject) return false;
    if (category && record.category !== category) return false;
    return true;
  });

  const sorters = {
    date_desc: (a, b) => new Date(b.recordDate) - new Date(a.recordDate),
    date_asc: (a, b) => new Date(a.recordDate) - new Date(b.recordDate),
    score_desc: (a, b) => b.total - a.total,
    score_asc: (a, b) => a.total - b.total,
    name_asc: (a, b) => a.fullName.localeCompare(b.fullName, 'ru')
  };

  result.sort(sorters[sortBy] || sorters.date_desc);
  return result;
}

function renderTable(records) {
  filteredRecordsCache = applyFilters(records);
  els.studentTableBody.innerHTML = '';
  els.tableSummary.textContent = `${filteredRecordsCache.length} записей`;

  if (!filteredRecordsCache.length) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = 10;
    cell.textContent = 'Подходящие записи не найдены.';
    cell.className = 'empty-text';
    row.appendChild(cell);
    els.studentTableBody.appendChild(row);
    return;
  }

  filteredRecordsCache.forEach(record => {
    const row = document.createElement('tr');
    row.appendChild(makeCell(formatDate(record.recordDate)));
    row.appendChild(makeCell(record.studentId));
    row.appendChild(makeCell(record.fullName));
    row.appendChild(makeCell(record.groupName));
    row.appendChild(makeCell(record.subject));
    row.appendChild(makeCell(record.total.toFixed(2)));

    const categoryTd = document.createElement('td');
    categoryTd.appendChild(makeBadge(record.category, record.categoryClass));
    row.appendChild(categoryTd);

    row.appendChild(makeCell(record.attendanceScore));
    row.appendChild(makeCell(record.status));

    const actionTd = document.createElement('td');
    const actions = document.createElement('div');
    actions.className = 'row-actions';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'action-btn edit';
    editBtn.textContent = 'Редактировать';
    editBtn.addEventListener('click', () => startEdit(record.id));

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'action-btn delete';
    deleteBtn.textContent = 'Удалить';
    deleteBtn.addEventListener('click', () => deleteRecord(record.id));

    actions.append(editBtn, deleteBtn);
    actionTd.appendChild(actions);
    row.appendChild(actionTd);

    els.studentTableBody.appendChild(row);
  });
}

function renderStats(records) {
  const uniqueStudentIds = new Set(records.map(item => `${item.studentId}|${item.fullName}`));
  els.recordCount.textContent = records.length;
  els.uniqueStudentCount.textContent = uniqueStudentIds.size;

  const average = records.length
    ? (records.reduce((sum, item) => sum + item.total, 0) / records.length).toFixed(2)
    : '0.00';
  els.averageScore.textContent = average;

  const risk = records.filter(item => item.category === 'Группа риска').length;
  const excellent = records.filter(item => item.category === "Отлично").length;
  els.riskCount.textContent = risk;
  els.excellentCount.textContent = excellent;

  const groupMap = aggregateGroups(records);
  const best = groupMap.length ? groupMap[0] : null;
  els.bestGroup.textContent = best ? `${best.groupName} (${best.avg.toFixed(1)})` : '-';
}

function aggregateGroups(records) {
  const map = new Map();
  records.forEach(record => {
    const current = map.get(record.groupName) || {
      groupName: record.groupName,
      count: 0,
      totalScore: 0,
      riskCount: 0,
      excellentCount: 0,
      uniqueStudents: new Set()
    };

    current.count += 1;
    current.totalScore += record.total;
    current.uniqueStudents.add(`${record.studentId}|${record.fullName}`);
    if (record.category === 'Группа риска') current.riskCount += 1;
    if (record.category === "Отлично") current.excellentCount += 1;
    map.set(record.groupName, current);
  });

  return [...map.values()]
    .map(item => ({
      groupName: item.groupName,
      avg: item.count ? item.totalScore / item.count : 0,
      count: item.uniqueStudents.size,
      riskCount: item.riskCount,
      excellentCount: item.excellentCount
    }))
    .sort((a, b) => b.avg - a.avg);
}

function renderGroupSummary(records) {
  const groups = aggregateGroups(records);
  els.groupSummaryBody.innerHTML = '';

  if (!groups.length) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = 6;
    cell.textContent = 'Данные по группам отсутствуют.';
    cell.className = 'empty-text';
    row.appendChild(cell);
    els.groupSummaryBody.appendChild(row);
    return;
  }

  groups.forEach(group => {
    const row = document.createElement('tr');
    row.appendChild(makeCell(group.groupName));
    row.appendChild(makeCell(group.count));
    row.appendChild(makeCell(group.avg.toFixed(2)));
    row.appendChild(makeCell(group.riskCount));
    row.appendChild(makeCell(group.excellentCount));

    const statusTd = document.createElement('td');
    if (group.avg >= 86) statusTd.appendChild(makeBadge('Высокий', 'a-lo'));
    else if (group.avg >= 71) statusTd.appendChild(makeBadge('Стабильный', 'yaxshi'));
    else if (group.avg >= 56) statusTd.appendChild(makeBadge('Под контролем', 'qoniqarli'));
    else statusTd.appendChild(makeBadge('Усиленный контроль', 'xavf'));
    row.appendChild(statusTd);

    els.groupSummaryBody.appendChild(row);
  });
}

function renderAttention(records) {
  els.attentionList.innerHTML = '';
  if (!records.length) {
    renderAttentionCard('Пока нет данных', 'После добавления записей рекомендации появятся здесь.', [], true);
    return;
  }

  const atRisk = [...records]
    .filter(item => item.category === 'Группа риска' || item.riskFlags.some(flag => !flag.includes('рост')))
    .sort((a, b) => a.total - b.total)
    .slice(0, 5);

  if (!atRisk.length) {
    renderAttentionCard('Ситуация стабильна', 'На данный момент система не выявила выраженных рисков.', ['Продолжайте мониторинг'], true);
    return;
  }

  atRisk.forEach(record => {
    const recommendations = [record.comment, ...record.riskFlags].slice(0, 4);
    renderAttentionCard(
      `${record.fullName} — ${record.total.toFixed(2)} балла`,
      `${record.groupName} | ${record.subject} | ${formatDate(record.recordDate)}`,
      recommendations,
      false
    );
  });
}

function renderAttentionCard(title, meta, bullets, safe = false) {
  const card = document.createElement('article');
  card.className = `attention-card${safe ? ' safe' : ''}`;
  const h3 = document.createElement('h3');
  h3.textContent = title;
  const p = document.createElement('p');
  p.className = 'attention-meta';
  p.textContent = meta;
  card.append(h3, p);

  if (bullets.length) {
    const list = document.createElement('div');
    list.className = 'flag-list';
    bullets.forEach(item => {
      const pill = document.createElement('span');
      pill.className = 'flag-pill';
      pill.textContent = item;
      list.appendChild(pill);
    });
    card.appendChild(list);
  }

  els.attentionList.appendChild(card);
}

function destroyChart(instance) {
  if (instance) instance.destroy();
}

function renderCharts(records) {
  if (typeof Chart === 'undefined') return;

  const categories = ["Отлично", 'Хорошо', 'Удовлетворительно', 'Группа риска'];
  const categoryData = categories.map(name => records.filter(item => item.category === name).length);

  destroyChart(categoryChart);
  categoryChart = new Chart(document.getElementById('categoryChart'), {
    type: 'doughnut',
    data: {
      labels: categories,
      datasets: [{
        data: categoryData,
        backgroundColor: ['#0f9d58', '#2f6fed', '#d17b00', '#d93025'],
        borderWidth: 0
      }]
    },
    options: {
      responsive: true,
      plugins: {
        legend: { position: 'bottom' }
      }
    }
  });

  const subjectMap = new Map();
  records.forEach(item => {
    const current = subjectMap.get(item.subject) || { total: 0, count: 0 };
    current.total += item.total;
    current.count += 1;
    subjectMap.set(item.subject, current);
  });

  const topSubjects = [...subjectMap.entries()]
    .map(([label, value]) => ({ label, avg: value.total / value.count }))
    .sort((a, b) => b.avg - a.avg)
    .slice(0, 8);

  destroyChart(subjectChart);
  subjectChart = new Chart(document.getElementById('subjectChart'), {
    type: 'bar',
    data: {
      labels: topSubjects.map(item => item.label),
      datasets: [{
        label: 'Средний балл',
        data: topSubjects.map(item => Number(item.avg.toFixed(2))),
        backgroundColor: '#2f6fed',
        borderRadius: 10
      }]
    },
    options: {
      responsive: true,
      scales: {
        y: {
          beginAtZero: true,
          max: 100
        }
      },
      plugins: {
        legend: { display: false }
      }
    }
  });
}

function formatDate(value) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('ru-RU');
}

function refreshUI() {
  const records = loadRecords();
  renderFilters(records);
  renderStats(records);
  renderTable(records);
  renderGroupSummary(records);
  renderAttention(records);
  renderCharts(records);
}

function resetForm() {
  els.form.reset();
  els.recordId.value = '';
  els.recordDate.value = todayValue();
  els.status.value = 'Активный';
  [els.testScore, els.practicalScore, els.independentScore, els.attendanceScore, els.midtermScore, els.finalScore].forEach(input => {
    input.value = '0';
  });
  els.formModeBadge.textContent = 'Новая запись';
  updateResultBox({ total: 0, category: '-', comment: '-', riskFlags: [] });
}

function saveRecord(event) {
  event.preventDefault();
  if (!validateForm()) return;

  const editingId = normalizeText(els.recordId.value) || null;
  const record = buildRecordPayload(editingId);
  const records = loadRecords();

  let nextRecords;
  if (editingId) {
    nextRecords = records.map(item => item.id === editingId ? record : item);
    showToast('Запись обновлена.');
  } else {
    nextRecords = [record, ...records];
    showToast('Новая запись мониторинга сохранена.');
  }

  saveRecords(nextRecords);
  updateResultBox(record);
  resetForm();
  refreshUI();
}

function startEdit(id) {
  const record = loadRecords().find(item => item.id === id);
  if (!record) return;

  els.recordId.value = record.id;
  els.studentId.value = record.studentId;
  els.fullName.value = record.fullName;
  els.groupName.value = record.groupName;
  els.subject.value = record.subject;
  els.teacher.value = record.teacher || '';
  els.semester.value = record.semester || '';
  els.recordDate.value = record.recordDate || todayValue();
  els.status.value = record.status || 'Активный';
  els.notes.value = record.notes || '';
  els.testScore.value = record.testScore;
  els.practicalScore.value = record.practicalScore;
  els.independentScore.value = record.independentScore;
  els.attendanceScore.value = record.attendanceScore;
  els.midtermScore.value = record.midtermScore;
  els.finalScore.value = record.finalScore;
  els.formModeBadge.textContent = 'Режим редактирования';
  updateResultBox(record);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function deleteRecord(id) {
  const ok = confirm('Удалить выбранную запись?');
  if (!ok) return;
  const nextRecords = loadRecords().filter(item => item.id !== id);
  saveRecords(nextRecords);
  refreshUI();
  showToast('Запись удалена.');
}

function calculatePreview() {
  const candidate = buildRecordPayload(normalizeText(els.recordId.value) || null);
  updateResultBox(candidate);
  showToast('Результат рассчитан.');
}

function exportCSV() {
  const records = filteredRecordsCache.length ? filteredRecordsCache : loadRecords();
  if (!records.length) {
    showToast('Нет данных для экспорта.');
    return;
  }

  const headers = [
    'Дата', 'ID студента', 'Ф.И.О.', 'Группа', 'Предмет', 'Преподаватель', 'Семестр', 'Статус',
    'Тест', 'Практика', 'Самостоятельная работа', 'Посещаемость', 'Промежуточный контроль', 'Итоговый контроль',
    'Общий балл', 'Категория', 'Рекомендация', 'Индикаторы риска', 'Комментарий'
  ];

  const rows = records.map(item => [
    item.recordDate,
    item.studentId,
    item.fullName,
    item.groupName,
    item.subject,
    item.teacher || '',
    item.semester || '',
    item.status || '',
    item.testScore,
    item.practicalScore,
    item.independentScore,
    item.attendanceScore,
    item.midtermScore,
    item.finalScore,
    item.total,
    item.category,
    item.comment,
    item.riskFlags.join('; '),
    item.notes || ''
  ]);

  const csv = [headers, ...rows]
    .map(row => row.map(value => `"${String(value ?? '').replaceAll('"', '""')}"`).join(','))
    .join('\n');

  downloadBlob(csv, 'student-monitor-pro-export.csv', 'text/csv;charset=utf-8;');
  showToast('Файл CSV подготовлен.');
}

function exportJSON() {
  const payload = {
    exportedAt: new Date().toISOString(),
    version: 2,
    weights,
    records: loadRecords()
  };

  downloadBlob(JSON.stringify(payload, null, 2), 'student-monitor-pro-backup.json', 'application/json;charset=utf-8;');
  showToast('Резервный файл JSON подготовлен.');
}

function downloadBlob(content, fileName, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

function importJSON(event) {
  const [file] = event.target.files || [];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      const importedRecords = Array.isArray(parsed) ? parsed : parsed.records;
      if (!Array.isArray(importedRecords)) throw new Error('Неверный формат');

      const normalized = importedRecords
        .map(item => normalizeImportedRecord(item))
        .filter(Boolean);

      saveRecords(normalized);
      refreshUI();
      resetForm();
      showToast('Данные JSON успешно импортированы.');
    } catch (error) {
      console.error(error);
      showToast('Произошла ошибка при чтении файла JSON.');
    } finally {
      event.target.value = '';
    }
  };
  reader.readAsText(file);
}

function normalizeImportedRecord(item) {
  if (!item || typeof item !== 'object') return null;

  const raw = {
    id: normalizeText(item.id) || uid(),
    studentId: normalizeText(item.studentId || item.student_id || item.idNumber),
    fullName: normalizeText(item.fullName || item.name),
    groupName: normalizeText(item.groupName || item.group),
    subject: normalizeText(item.subject),
    teacher: normalizeText(item.teacher),
    semester: normalizeText(item.semester),
    recordDate: normalizeText(item.recordDate || item.date) || todayValue(),
    status: normalizeText(item.status) || 'Активный',
    notes: normalizeText(item.notes || item.commentNote),
    testScore: safeNumber(item.testScore),
    practicalScore: safeNumber(item.practicalScore),
    independentScore: safeNumber(item.independentScore),
    attendanceScore: safeNumber(item.attendanceScore),
    midtermScore: safeNumber(item.midtermScore),
    finalScore: safeNumber(item.finalScore)
  };

  if (!raw.studentId || !raw.fullName || !raw.groupName || !raw.subject) return null;

  const total = calculateTotalFromScores(raw);
  const category = getCategory(total);
  const provisionalRecord = {
    ...raw,
    total,
    category: category.name,
    categoryClass: category.className,
    comment: category.comment,
    createdAt: item.createdAt || new Date().toISOString(),
    updatedAt: item.updatedAt || new Date().toISOString()
  };

  const risk = getRiskFlags(provisionalRecord, [], null);
  return {
    ...provisionalRecord,
    riskFlags: risk.flags,
    trendDirection: risk.trend.direction,
    trendDelta: risk.trend.delta
  };
}

function clearAll() {
  const ok = confirm('Удалить все данные мониторинга? Это действие нельзя отменить.');
  if (!ok) return;
  localStorage.removeItem(STORAGE_KEY);
  refreshUI();
  resetForm();
  showToast('База очищена.');
}

function resetFilters() {
  els.searchInput.value = '';
  els.groupFilter.value = '';
  els.subjectFilter.value = '';
  els.categoryFilter.value = '';
  els.sortSelect.value = 'date_desc';
  saveSettings({ searchInput: '', groupFilter: '', subjectFilter: '', categoryFilter: '', sortSelect: 'date_desc' });
  refreshUI();
}

function seedDemoData() {
  const existing = loadRecords();
  if (existing.length && !confirm('Демо-данные будут записаны поверх текущих данных. Продолжить?')) return;

  const demo = [
    {
      studentId: 'ADTI-2401',
      fullName: 'Karimov Azizbek',
      groupName: '2 курс, группа 101',
      subject: 'Биофизика',
      teacher: 'Karimova D.',
      semester: '2025/2026, 2 семестр',
      recordDate: todayValue(),
      status: 'Активный',
      notes: 'Теоретические знания хорошие, на практических занятиях активен.',
      testScore: 88,
      practicalScore: 90,
      independentScore: 82,
      attendanceScore: 96,
      midtermScore: 84,
      finalScore: 91
    },
    {
      studentId: 'ADTI-2402',
      fullName: 'Usmonova Shahnoza',
      groupName: '2 курс, группа 101',
      subject: 'Биофизика',
      teacher: 'Karimova D.',
      semester: '2025/2026, 2 семестр',
      recordDate: todayValue(),
      status: 'Под наблюдением',
      notes: 'Требуется мониторинг посещаемости.',
      testScore: 61,
      practicalScore: 58,
      independentScore: 63,
      attendanceScore: 54,
      midtermScore: 59,
      finalScore: 57
    },
    {
      studentId: 'ADTI-2403',
      fullName: 'Rasulov Mirjalol',
      groupName: '1 курс, группа 204',
      subject: 'Информационные технологии в медицине',
      teacher: 'Yunusov A.',
      semester: '2025/2026, 2 семестр',
      recordDate: todayValue(),
      status: 'Активный',
      notes: 'Быстро выполняет цифровые задания.',
      testScore: 92,
      practicalScore: 87,
      independentScore: 93,
      attendanceScore: 95,
      midtermScore: 90,
      finalScore: 89
    },
    {
      studentId: 'ADTI-2404',
      fullName: 'Tursunov Bekzod',
      groupName: '1 курс, группа 204',
      subject: 'Информационные технологии в медицине',
      teacher: 'Yunusov A.',
      semester: '2025/2026, 2 семестр',
      recordDate: todayValue(),
      status: 'Академическая задолженность',
      notes: 'Необходимо составить индивидуальный план.',
      testScore: 38,
      practicalScore: 41,
      independentScore: 46,
      attendanceScore: 52,
      midtermScore: 40,
      finalScore: 35
    }
  ].map(item => normalizeImportedRecord(item));

  saveRecords(demo);
  refreshUI();
  showToast('Демо-данные загружены.');
}

async function initCloudSync() {
  try {
    if (typeof firebase === 'undefined' || typeof firebaseConfig === 'undefined') {
      els.storageBadge.textContent = 'Офлайн-режим';
      els.syncBtn.disabled = true;
      return;
    }

    if (!firebase.apps.length) {
      firebase.initializeApp(firebaseConfig);
    }

    cloud.db = firebase.firestore();
    cloud.enabled = true;
    els.storageBadge.textContent = 'Облако готово';
    els.storageBadge.classList.add('online');
    els.syncBtn.disabled = false;
  } catch (error) {
    console.error('Cloud init error', error);
    els.storageBadge.textContent = 'Офлайн-режим';
    els.syncBtn.disabled = true;
  }
}

async function syncWithCloud() {
  if (!cloud.enabled || !cloud.db) {
    showToast('Подключите firebase-config.js для синхронизации с облаком.');
    return;
  }

  try {
    els.syncBtn.disabled = true;
    els.syncBtn.textContent = 'Синхронизация...';
    const records = loadRecords();
    const batch = cloud.db.batch();
    records.forEach(record => {
      const ref = cloud.db.collection(cloud.collection).doc(record.id);
      batch.set(ref, record, { merge: true });
    });
    await batch.commit();
    showToast('Синхронизация с облаком успешно выполнена.');
  } catch (error) {
    console.error('Cloud sync error', error);
    showToast('Произошла ошибка при синхронизации.');
  } finally {
    els.syncBtn.disabled = false;
    els.syncBtn.textContent = 'Синхронизация с облаком';
  }
}

function attachEvents() {
  els.form.addEventListener('submit', saveRecord);
  els.calculateBtn.addEventListener('click', calculatePreview);
  els.resetFormBtn.addEventListener('click', resetForm);
  els.exportCsvBtn.addEventListener('click', exportCSV);
  els.exportJsonBtn.addEventListener('click', exportJSON);
  els.importJsonInput.addEventListener('change', importJSON);
  els.clearAllBtn.addEventListener('click', clearAll);
  els.resetFiltersBtn.addEventListener('click', resetFilters);
  els.seedDemoBtn.addEventListener('click', seedDemoData);
  els.syncBtn.addEventListener('click', syncWithCloud);

  [els.searchInput, els.groupFilter, els.subjectFilter, els.categoryFilter, els.sortSelect].forEach(input => {
    input.addEventListener('input', refreshUI);
    input.addEventListener('change', refreshUI);
  });

  [els.testScore, els.practicalScore, els.independentScore, els.attendanceScore, els.midtermScore, els.finalScore].forEach(input => {
    input.addEventListener('input', () => {
      const preview = buildRecordPayload(normalizeText(els.recordId.value) || null);
      updateResultBox(preview);
    });
  });
}

function init() {
  const settings = loadSettings();
  if (!filtersInitialized) {
    if (typeof settings.searchInput === 'string') els.searchInput.value = settings.searchInput;
    if (settings.categoryFilter) els.categoryFilter.value = settings.categoryFilter;
    if (settings.sortSelect) els.sortSelect.value = settings.sortSelect;
    if (settings.groupFilter) els.groupFilter.value = settings.groupFilter;
    if (settings.subjectFilter) els.subjectFilter.value = settings.subjectFilter;
    filtersInitialized = true;
  }

  els.recordDate.value = todayValue();
  renderFilters(loadRecords());
  attachEvents();
  resetForm();
  refreshUI();
  initCloudSync();
}

init();
