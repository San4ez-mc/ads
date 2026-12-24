// Мініатюра креативу: оригінали з контент-платформи важать кілька мегабайтів, тому через /api/thumb (стиснене на сервері й закешоване).
export function thumb(url, w = 240) {
  if (!url || typeof url !== 'string') return url;
  if (!/^https?:\/\/[^/]*content2\.fineko\.space\/uploads\//.test(url)) return url;
  return `/api/thumb?u=${encodeURIComponent(url)}&w=${w}`;
}
