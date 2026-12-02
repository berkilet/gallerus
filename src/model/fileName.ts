/** File-system safe base name (Windows rules); keeps Turkish letters. Used for default save / export names. */
export function safeFileName(name: string, fallback = 'Taslak'): string {
  const clean = name
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
    .replace(/[. ]+$/, '')
    .slice(0, 80)
    .trim();
  return clean || fallback;
}
