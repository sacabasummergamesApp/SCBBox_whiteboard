export function h(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

export function chips(items, on, pick) {
  const c = h('div', 'chips');
  items.forEach(([l, v, has]) => {
    const b = h('button', 'chip' + (on(v) ? ' on' : '') + (has ? ' has' : ''), l);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(!!on(v)));
    b.onclick = () => pick(v);
    c.append(b);
  });
  return c;
}
