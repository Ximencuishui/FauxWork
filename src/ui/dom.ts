const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(input: string): string {
  return input.replace(/[&<>"']/g, (character) => ESCAPES[character] ?? character);
}

export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  html = '',
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (html) node.innerHTML = html;
  return node;
}

export function formatDateLabel(key: string): string {
  const [year, month, day] = key.split('-');
  const weekday = new Date(Number(year), Number(month) - 1, Number(day)).toLocaleDateString('zh-CN', {
    weekday: 'long',
  });
  return `${Number(month)}月${Number(day)}日 · ${weekday}`;
}
