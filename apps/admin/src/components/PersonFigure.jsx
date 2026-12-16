// Чоловічок для аватара: вигляд залежить від опису (стать, ніша, посада) та імені. Малюється як SVG, без картинок.
const SKIN = ['#f2c9a5', '#e8b88f', '#d9a07a', '#f6d7bd', '#c98e66'];
const HAIR = ['#2b1d14', '#5a3a22', '#8a5a2b', '#c9a15a', '#1a1a1f', '#7a2e1f', '#9a9aa5'];
const CLOTH = ['#7c3aed', '#0ea5e9', '#10b981', '#f43f5e', '#f59e0b', '#6366f1', '#14b8a6', '#d946ef', '#ef4444', '#3b82f6'];
const PANTS = ['#1e293b', '#334155', '#3f3f5a', '#27374d'];

// Імена на -а/-я, які в нас чоловічі
const MALE_A = /^(микита|нікіта|гліб|ілля|данило|кузьма|сашко|дима|костя|женя|льова)$/i;

const hashOf = (s) => { let h = 0; for (const ch of String(s || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };

export function isFemale(a) {
  const g = String(a?.gender || '').toLowerCase();
  if (/жін|female|woman/.test(g)) return true;
  if (/чол|male|man/.test(g)) return false;
  const first = String(a?.name || '').trim().split(/[\s·,-]+/)[0] || '';
  return /[ая]$/i.test(first) && !MALE_A.test(first);
}

// Прикраси за описом людини
function traits(a) {
  const p = a?.profile || {};
  const hay = `${a?.name || ''} ${p.niche || ''} ${a?.occupation || ''} ${a?.product || ''} ${p.ownerRole || ''}`.toLowerCase();
  return {
    glasses: /директор|власник|фінанс|юрист|адвокат|бухгалт|аналіт|керівник|тендер/.test(hay),
    tie: /директор|юрист|адвокат|фінанс|керівник|оптов|виробнич/.test(hay),
    hardhat: /будівел|ремонт|бригад|виїзн/.test(hay),
    headset: /продаж|менеджер|дзвін|колл/.test(hay),
    apron: /кафе|кондит|свічк|кераміка|пекарн|ресторан/.test(hay),
    beauty: /косметик|салон|б'юті|манікюр|барбер|клінік|краси/.test(hay),
    kid: /дитяч|школ|садок/.test(hay),
    sport: /спортив|фітнес|тренер/.test(hay),
  };
}

export default function PersonFigure({ person, name, color, width = 48, height = 72, className = '' }) {
  const a = person || { name };
  const nm = a.name || name || '';
  const h = hashOf(nm);
  const fem = isFemale(a);
  const t = traits(a);
  const skin = SKIN[h % SKIN.length];
  const hair = HAIR[(h >> 3) % HAIR.length];
  const cloth = color || CLOTH[(h >> 5) % CLOTH.length];
  const pants = PANTS[(h >> 7) % PANTS.length];
  const longHair = fem && (h >> 9) % 3 !== 0;
  const bun = fem && !longHair;
  const beard = !fem && (h >> 11) % 4 === 0;
  const mid = (h >> 13) % 2 === 0;
  const shoes = '#111827';

  return (
    <svg viewBox="0 0 60 96" width={width} height={height} aria-hidden="true" className={`shrink-0 ${className}`}>
      {/* волосся ззаду */}
      {longHair && <path d="M17 24c-2-13 6-19 13-19s15 6 13 19c1 8 3 14 4 20-4 2-8 1-9-1V28H19v15c-1 2-5 3-9 1 1-6 6-12 7-20z" fill={hair} />}
      {bun && <circle cx="30" cy="5" r="5" fill={hair} />}
      {/* ноги */}
      {fem
        ? <><rect x="23" y="76" width="5" height="16" rx="2" fill={skin} /><rect x="32" y="76" width="5" height="16" rx="2" fill={skin} /><rect x="21" y="90" width="9" height="5" rx="2.5" fill={shoes} /><rect x="30" y="90" width="9" height="5" rx="2.5" fill={shoes} /></>
        : <><rect x="21" y="62" width="8" height="30" rx="3" fill={pants} /><rect x="31" y="62" width="8" height="30" rx="3" fill={pants} /><rect x="19" y="90" width="11" height="5" rx="2.5" fill={shoes} /><rect x="30" y="90" width="11" height="5" rx="2.5" fill={shoes} /></>}
      {/* руки */}
      <rect x="11" y="37" width="6" height="26" rx="3" fill={fem ? skin : cloth} />
      <rect x="43" y="37" width="6" height="26" rx="3" fill={fem ? skin : cloth} />
      {fem && <><rect x="11" y="37" width="6" height="9" rx="3" fill={cloth} /><rect x="43" y="37" width="6" height="9" rx="3" fill={cloth} /></>}
      {!fem && <><circle cx="14" cy="64" r="3" fill={skin} /><circle cx="46" cy="64" r="3" fill={skin} /></>}
      {/* тулуб */}
      {fem
        ? <path d="M21 36h18c3 0 4 3 5 8l6 34H10l6-34c1-5 2-8 5-8z" fill={cloth} />
        : <path d="M19 36h22c3 0 4 2 4 6v24H15V42c0-4 1-6 4-6z" fill={cloth} />}
      {fem && <path d="M20 56h20" stroke="rgba(255,255,255,.35)" strokeWidth="2" />}
      {!fem && t.tie && <><path d="M30 37l-3 5 3 3 3-3z" fill="#fff" /><path d="M30 44l-2 14 2 3 2-3z" fill="#1e1b4b" /></>}
      {!fem && !t.tie && <path d="M26 36l4 6 4-6z" fill="rgba(255,255,255,.55)" />}
      {t.apron && <path d="M22 48h16l2 28H20z" fill="rgba(255,255,255,.85)" />}
      {/* шия й голова */}
      <rect x="26" y="29" width="8" height="9" rx="3" fill={skin} />
      <circle cx="30" cy="21" r="11" fill={skin} />
      {/* волосся спереду */}
      {fem
        ? <path d="M19 21c-1-9 5-13 11-13s12 4 11 13c-4-1-9-4-11-8-2 4-6 7-11 8z" fill={hair} />
        : mid
          ? <path d="M19 20c-1-9 5-13 11-13s12 4 11 13c-2-4-6-6-11-6s-9 2-11 6z" fill={hair} />
          : <path d="M19 19c0-8 5-12 11-12 7 0 12 4 11 12-1-3-3-5-6-6-4 3-10 4-16 6z" fill={hair} />}
      {beard && <path d="M20 24c1 8 5 12 10 12s9-4 10-12c-3 3-6 4-10 4s-7-1-10-4z" fill={hair} opacity=".9" />}
      {/* обличчя */}
      <circle cx="26" cy="22" r="1.3" fill="#1f2937" />
      <circle cx="34" cy="22" r="1.3" fill="#1f2937" />
      <path d={t.kid || t.beauty ? 'M26 27q4 4 8 0' : 'M27 27q3 2 6 0'} stroke="#7f1d1d" strokeWidth="1.2" fill="none" strokeLinecap="round" />
      {fem && <><circle cx="22.5" cy="26" r="2" fill="#f472b6" opacity=".35" /><circle cx="37.5" cy="26" r="2" fill="#f472b6" opacity=".35" /></>}
      {/* прикраси */}
      {t.glasses && <g fill="none" stroke="#111827" strokeWidth="1.3"><circle cx="26" cy="22" r="3.6" /><circle cx="34" cy="22" r="3.6" /><path d="M29.6 22h.8" /></g>}
      {fem && <><circle cx="19.5" cy="27" r="1.4" fill="#fbbf24" /><circle cx="40.5" cy="27" r="1.4" fill="#fbbf24" /><path d="M24 37q6 5 12 0" stroke="#fbbf24" strokeWidth="1" fill="none" /></>}
      {fem && t.beauty && <path d="M36 9l3-3 3 3-3 3z" fill="#f472b6" />}
      {t.hardhat && <><path d="M18 16c0-7 5-11 12-11s12 4 12 11z" fill="#fbbf24" /><rect x="16" y="15" width="28" height="3" rx="1.5" fill="#f59e0b" /></>}
      {t.headset && <g fill="none" stroke="#e2e8f0" strokeWidth="1.6" strokeLinecap="round"><path d="M18 22c0-10 6-14 12-14s12 4 12 14" /><path d="M42 24v4q0 3-5 3" /></g>}
      {t.sport && <rect x="19" y="12" width="22" height="3" rx="1.5" fill="#ef4444" />}
    </svg>
  );
}
