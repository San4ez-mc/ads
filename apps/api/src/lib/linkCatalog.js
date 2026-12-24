// Каталог посилань для сторінки «Посилання»: продукт → аватар → лендінг, воронка, креатив, оголошення в Meta.
// Живий стан оголошення (статус, витрати) береться з бази за externalId; тут лише те, що бази ще не знає
// (чернетки Meta, номери креативів, адреси лендінгів і воронок). Правити через git.
const C2 = 'https://content2.fineko.space';
const AM = 'https://adsmanager.facebook.com/adsmanager/manage';
const ACT = '586304527644088';

const kiroLanding = (av) => `https://kiro-lp.fineko.space/?av=${av}`;
const kiroGet = (content) => `https://kiro.fineko.space/get?utm_source=facebook&utm_medium=paid_social&utm_campaign=kiro_direct&utm_content=${content}`;
const PLAY = 'https://play.google.com/store/apps/details?id=space.fineko.kiro';
const instaLanding = (av) => `https://insta-lp.fineko.space/?av=${av}`;
const bot = (av) => `https://t.me/den_fineko_bot?start=insta-qual__${av}`;

const kiroAd = (code, creative, image, liveAd, directAd) => ({
  creative: { number: creative, imageUrl: `${C2}${image}` },
  ads: [
    { id: liveAd, kind: 'Через лендінг', campaignId: '120253162735600776', state: 'live' },
    { id: directAd, kind: 'Напряму в Google Play', campaignId: '120253162880990776', state: 'draft', note: 'Meta не публікує: потрібен застосунок у Meta for Developers' },
  ],
});

const PRODUCTS = [
  {
    key: 'kiro', name: 'Kiro (застосунок подій)',
    notes: 'Реклама лише на Android, Україна. Кнопки лендінгу й QR ведуть у Google Play через /get з міткою.',
    avatars: [
      { code: 'KS1', title: 'Шукачі · «П\'ятниця є, плану нема»', landing: kiroLanding('ks1'), funnel: { label: 'Google Play через /get', url: kiroGet('ks1-direct') }, ...kiroAd('KS1', 2722, '/uploads/media/cmxqcy5ya004yzwcleeii17rs/generated_1797525883213-6y2ymoyvbax.png', '120253162741060776', '120253162885810776') },
      { code: 'KS4', title: 'Шукачі · «Кіно, концерт чи гра на вихідні?»', landing: kiroLanding('ks4'), funnel: { label: 'Google Play через /get', url: kiroGet('ks4-direct') }, ...kiroAd('KS4', 2725, '/uploads/media/cmxqcy5z40057zwcl9ren7btu/generated_1797526107804-jlhpsjbc4op.png', '120253162741380776', '120253162885860776') },
      { code: 'KO5', title: 'Організатори · «Подія є. Де нові люди?»', landing: kiroLanding('ko5'), funnel: { label: 'Google Play через /get', url: kiroGet('ko5-direct') }, ...kiroAd('KO5', 2727, '/uploads/media/cmxqcyjnk005dzwcl8sbetzxb/generated_1797526141833-uk4mz2oa7ak.png', '120253162741500776', '120253162886090776') },
      { code: 'KO7', title: 'Організатори · «Нова аудиторія для ваших заходів»', landing: kiroLanding('ko7'), funnel: { label: 'Google Play через /get', url: kiroGet('ko7-direct') }, ...kiroAd('KO7', 2729, '/uploads/media/cmxqcyjo4005jzwclzwgzw9e8/generated_1797526245421-8pwiesanjg7.png', '120253162741520776', '120253162886210776') },
      ...['ks2', 'ks3', 'ks5', 'ks6', 'ks7', 'ks8', 'ko1', 'ko2', 'ko3', 'ko4', 'ko6', 'ko8'].map((av) => ({ code: av.toUpperCase(), title: 'Лендінг є, реклами ще нема', landing: kiroLanding(av), funnel: { label: 'Google Play', url: PLAY }, ads: [] })),
    ],
  },
  {
    key: 'insta', name: 'FINEKO Insta Seller (ШІ-продавець в Instagram)',
    notes: 'Воронка: бот Ден у Telegram. Кампанія в Meta поки чернетка: чекаємо перевірки бота людиною й вашого «так».',
    avatars: [
      { code: 'I1', title: 'Інста-бот · аватар 1', landing: instaLanding('i1'), funnel: { label: 'Бот Ден', url: bot('i1') }, creative: { number: 2744 }, ads: [{ id: '120253151714090776', kind: 'Meta', campaignId: '120253151704060776', state: 'draft' }] },
      { code: 'I2', title: 'Інста-бот · аватар 2 («Клієнтки пишуть увечері…»)', landing: instaLanding('i2'), funnel: { label: 'Бот Ден', url: bot('i2') }, creative: { number: 2771, note: 'перерендер чекає (баланс fal)' }, ads: [] },
      { code: 'I3', title: 'Інста-бот · аватар 3', landing: instaLanding('i3'), funnel: { label: 'Бот Ден', url: bot('i3') }, creative: { number: 2746 }, ads: [{ id: '120253151714450776', kind: 'Meta', campaignId: '120253151704060776', state: 'draft' }] },
      { code: 'I4', title: 'Інста-бот · аватар 4', landing: instaLanding('i4'), funnel: { label: 'Бот Ден', url: bot('i4') }, creative: { number: 2747 }, ads: [{ id: '120253151714610776', kind: 'Meta', campaignId: '120253151704060776', state: 'draft' }] },
      { code: 'I5', title: 'Інста-бот · аватар 5', landing: instaLanding('i5'), funnel: { label: 'Бот Ден', url: bot('i5') }, creative: { number: 2748 }, ads: [{ id: '120253151714800776', kind: 'Meta', campaignId: '120253151704060776', state: 'draft' }] },
      { code: 'I6', title: 'Інста-бот · аватар 6', landing: instaLanding('i6'), funnel: { label: 'Бот Ден', url: bot('i6') }, creative: { number: 2749 }, ads: [{ id: '120253151714890776', kind: 'Meta', campaignId: '120253151704060776', state: 'draft' }] },
    ],
  },
];

const adsManagerAd = (id) => `${AM}/ads?act=${ACT}&selected_ad_ids=${id}`;
const adsManagerCampaign = (id) => `${AM}/campaigns?act=${ACT}&selected_campaign_ids=${id}`;

module.exports = { PRODUCTS, adsManagerAd, adsManagerCampaign };
