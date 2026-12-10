// Аватар клієнта: спільні поля з Persona контент-платформи, правило злиття і те, як аватар виглядає назовні.
// Список полів має збігатися з content2: src/app/api/webhooks/ads-sync/route.ts → PERSONA_TEXT.
const TEXT_FIELDS = ['gender', 'occupation', 'bio', 'habits', 'emotions', 'pains', 'goals', 'triggers', 'objections', 'language', 'photoUrl'];
const ALL_FIELDS = ['name', 'age', ...TEXT_FIELDS];
const LABELS = {
  occupation: 'Чим займається', bio: 'Хто це і як минає день', habits: 'Звички', emotions: 'Що відчуває',
  pains: 'Що болить', goals: 'Чого хоче', triggers: 'Що змусить заплатити', objections: 'Чому може не купити', language: 'Як говорить',
};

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
  return [...head, ...body].join('\n\n');
}

/** Назовні: без байтів фото й внутрішніх ключів. */
function publicAvatar(a) {
  if (!a) return null;
  const out = { id: a.id, linked: !!a.content2PersonaId, updatedAt: a.updatedAt, description: a.description };
  for (const k of ALL_FIELDS) out[k] = a[k] ?? null;
  out.complete = ['bio', 'habits', 'emotions', 'objections'].every((k) => filled(a[k]));
  return out;
}

module.exports = { TEXT_FIELDS, ALL_FIELDS, LABELS, filled, merge, describe, cardText, publicAvatar };
