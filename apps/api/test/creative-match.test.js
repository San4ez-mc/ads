// Пара «оголошення ↔ креатив контент-платформи»: без бази, лише сама функція.
const test = require('node:test');
const assert = require('node:assert');
const { makeMatcher } = require('../src/lib/creativeMatch');

const text = (primary, headline) => `Основний текст:\n${primary}\nЗаголовок: ${headline}\nКнопка: Дізнатися більше`;
const creatives = [
  { id: 'c1', number: 2544, text: text('Ви власник бізнесу і хочете ШІ, але не знаєте, з чого почати? Пройдіть квіз.', 'Не знаєте, з чого почати?'), mediaUrl: 'https://content2/x.png', mediaType: 'image' },
  { id: 'c2', number: 2545, text: text('Інший текст про консультацію на 30 хвилин для власника.', 'Ваш бізнес за 30 хвилин'), mediaUrl: 'https://content2/y.png', mediaType: 'image' },
];

test('записаний платформою креатив має перевагу', () => {
  const m = makeMatcher(creatives);
  assert.equal(m({ externalId: '1', content2PostId: 'c2', body: 'Ви власник бізнесу і хочете ШІ, але не знаєте' }).c.id, 'c2');
});

test('збіг за початком тексту, за запуском і за заголовком', () => {
  const m = makeMatcher(creatives, new Map([['9', 'c1']]));
  assert.equal(m({ externalId: '1', body: 'Ви власник бізнесу і хочете ШІ, але не знаєте, з чого почати?' }).c.id, 'c1');
  assert.equal(m({ externalId: '9' }).c.id, 'c1');
  assert.equal(m({ externalId: '2', title: 'Ваш бізнес за 30 хвилин' }).c.id, 'c2');
  assert.equal(m({ externalId: '1', creativeKey: 'ad:1', body: 'зовсім інше' }), null);
});
