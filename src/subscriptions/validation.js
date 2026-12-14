import { normalizeWebUrl } from '../catalog/services.js';

import { validInterval } from './interval.ts';
const needsInterval = (s) => s.period === 'other' && !validInterval(s.interval);
function checkedFields(item) {
  for (const [field, max] of Object.entries({
    name: 240,
    comment: 4096,
    url: 2048,
    catalogId: 200,
    icon: 100,
    logo: 100,
  })) {
    if (item[field] != null && (typeof item[field] !== 'string' || item[field].length > max))
      throw Error('Invalid field: ' + field);
  }
  const url = normalizeWebUrl(item.url);
  if (url === null || url.length > 2048) throw Error('Недопустимый адрес сервиса');
  const iconData = item.iconData ?? '';
  if (typeof iconData !== 'string' || iconData.length > 140000) throw Error('Недопустимый значок');
  if (iconData) {
    const match = /^data:image\/(png|jpeg|webp);base64,([a-z0-9+/]+={0,2})$/i.exec(iconData);
    if (!match) throw Error('Недопустимый значок');
    const bytes = atob(match[2]);
    const format = match[1].toLowerCase();
    if (!(
      (format === 'png' && bytes.startsWith('\x89PNG\r\n\x1a\n')) ||
      (format === 'jpeg' && bytes.startsWith('\xff\xd8\xff')) ||
      (format === 'webp' && bytes.startsWith('RIFF') && bytes.slice(8, 12) === 'WEBP')
    ))
      throw Error('Недопустимый значок');
  }
  return { url, iconData };
}

export { needsInterval, checkedFields, validInterval };
