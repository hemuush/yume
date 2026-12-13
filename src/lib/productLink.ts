export function validProductUrl(value: string): boolean {
  if (value.length > 2048 || !/^https:\/\/[^\s\\]+$/i.test(value) || /[\u0000-\u001f\u007f]/.test(value))
    return false;
  try {
    const url = new URL(value);
    return !!url.hostname && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function sharedProduct(text: string) {
  const raw = text.slice(0, 8192);
  const link = raw.match(/https:\/\/[^\s<>"']+/i)?.[0];
  if (!link) return null;
  const url = link.replace(/[.,;!]+$/, '');
  if (!validProductUrl(url)) return null;
  const name = raw
    .slice(0, raw.indexOf(link))
    .replace(/\s+/g, ' ')
    .replace(/[\s:|-]+$/, '')
    .trim()
    .slice(0, 80);
  return { url, name };
}
