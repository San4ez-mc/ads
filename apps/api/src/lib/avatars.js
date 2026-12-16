// Аватар клієнта: спільні поля з Persona контент-платформи, правило злиття і те, як аватар виглядає назовні.
// Список полів має збігатися з content2: src/app/api/webhooks/ads-sync/route.ts → PERSONA_TEXT.
const TEXT_FIELDS = ['gender', 'occupation', 'bio', 'habits', 'emotions', 'pains', 'goals', 'triggers', 'objections', 'language', 'photoUrl'];
const ALL_FIELDS = ['name', 'age', ...TEXT_FIELDS];
const LABELS = {
  occupation: 'Чим займається', bio: 'Хто це і як минає день', habits: 'Звички', emotions: 'Що відчуває',
  pains: 'Що болить', goals: 'Чого хоче', triggers: 'Що змусить заплатити', objections: 'Чому може не купити', language: 'Як говорить',
};

// Деталізація «хто це насправді», щоб реклама говорила з конкретною людиною. Живе лише тут (не в Persona контент-платформи).
// Порядок і групи = порядок показу в картці.
const PROFILE_GROUPS = [
  ['Бізнес', [
    ['niche', 'Напрям бізнесу'], ['stage', 'Масштаб і етап'], ['team', 'Команда'], ['ownerRole', 'Яку роль виконує власник'],
  ]],
  ['Людина поза роботою', [
    ['hobbies', 'Хобі й вільний час'], ['family', 'Сімʼя й побут'], ['values', 'Що для нього важливо'], ['onlineHabits', 'Де проводить час онлайн'], ['trustSources', 'Кому вірить'],
  ]],
  ['Як приймає рішення', [
    ['decisionStyle', 'Розбереться сам чи купить готове'], ['moneyStyle', 'Економить чи платить за спокій'], ['techLevel', 'Як із технологіями й ШІ'], ['ai', 'Ставлення до ШІ: що пробував, чи вірить, що зробить сам'], ['pastExperience', 'Що вже пробував, чим обпікся'], ['trigger', 'Що сталося, коли почав шукати'],
    ['ifNot', 'Що буде, якщо не купить'], ['proof', 'Чому вірить'], ['decider', 'Хто вирішує разом із ним'],
  ]],
  ['Як з ним говорити в рекламі', [
    ['words', 'Його слова дослівно'], ['motive', 'Справжній мотив'], ['interests', 'Інтереси й сторінки, які читає'], ['format', 'Який формат терпить'],
    ['hook', 'Що його зачепить'], ['avoid', 'Чого не казати'], ['quote', 'Як сказав би своїми словами'],
  ]],
];
const PROFILE_KEYS = PROFILE_GROUPS.flatMap(([, list]) => list.map(([k]) => k));
const PROFILE_LABELS = Object.fromEntries(PROFILE_GROUPS.flatMap(([, list]) => list));

/** Лише відомі ключі, тексти обрізані. */
function cleanProfile(p) {
  const out = {};
  if (!p || typeof p !== 'object') return out;
  for (const k of PROFILE_KEYS) { const v = String(p[k] ?? '').trim().slice(0, 1500); if (v) out[k] = v; }
  return out;
}

const filled = (v) => v !== null && v !== undefined && String(v).trim() !== '';

/**
 * Злиття двох версій одного аватара. Порожнє ніколи не затирає заповнене; якщо обидві сторони заповнені й різні,
 * перемагає та, яку міняли пізніше. Повертає, що треба дописати тут (pull) і там (push).
 */
function merge(local, remote) {
  const pull = {}; const push = {};
  const remoteNewer = new Date(remote.updatedAt || 0) > new Date(local.updatedAt || 0);
  for (const k of ALL_FIELDS) {
    const l = local[k]; const r = remote[k];
    if (!filled(l) && !filled(r)) continue;
    if (!filled(l)) pull[k] = r;
    else if (!filled(r)) push[k] = l;
    else if (String(l).trim() !== String(r).trim()) { if (remoteNewer) pull[k] = r; else push[k] = l; }
  }
  return { pull, push };
}

/** Короткий опис одним текстом: для замовлення креативів і старих місць, що читають description. */
const describe = (a) => ['pains', 'goals', 'triggers', 'objections', 'language']
  .filter((k) => filled(a[k]))
  .map((k) => `${{ pains: 'Болі', goals: 'Цілі', triggers: 'Що штовхає до покупки', objections: 'Заперечення', language: 'Як говорять' }[k]}: ${a[k]}`)
  .join('\n');

/** Картка текстом для моделі. */
function cardText(a) {
  const head = [`Ім'я: ${a.name}`, a.age && `Вік: ${a.age}`, a.gender && `Стать: ${a.gender}`].filter(Boolean);
  const body = Object.entries(LABELS).filter(([k]) => filled(a[k])).map(([k, label]) => `${label}:\n${a[k]}`);
  if (!body.length && filled(a.description)) body.push(a.description);
  const prof = Object.entries(PROFILE_LABELS).filter(([k]) => filled(a.profile?.[k])).map(([k, label]) => `${label}:\n${a.profile[k]}`);
  return [...head, ...body, ...prof].join('\n\n');
}

/** Назовні: без байтів фото й внутрішніх ключів. */
function publicAvatar(a) {
  if (!a) return null;
  const out = { id: a.id, linked: !!a.content2PersonaId, updatedAt: a.updatedAt, description: a.description };
  for (const k of ALL_FIELDS) out[k] = a[k] ?? null;
  out.product = a.product ?? null;
  out.profile = cleanProfile(a.profile);
  out.complete = ['bio', 'habits', 'emotions', 'objections'].every((k) => filled(a[k]));
  return out;
}

module.exports = { PROFILE_GROUPS, PROFILE_KEYS, PROFILE_LABELS, cleanProfile, TEXT_FIELDS, ALL_FIELDS, LABELS, filled, merge, describe, cardText, publicAvatar };
