export const $ = (id) => document.getElementById(id);

/** Make an element. Text only ever goes in as text. */
export function make(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

/** A row of buttons where one is pressed. Returns a function that presses one. */
export function choices(box, items, onPick) {
  const buttons = items.map(({ id, name, label }) => {
    const button = make('button', '', name);
    button.type = 'button';
    if (label) button.setAttribute('aria-label', label);
    button.addEventListener('click', () => onPick(id));
    box.append(button);
    return button;
  });
  return (id) => buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(items[k].id === id)));
}

/** Paint the filled part of a range input. */
export const fill = (range) => range.style.setProperty('--fill', `${((range.value - range.min) / (range.max - range.min)) * 100}%`);

/** Size a canvas for the screen and give back its context in CSS pixels. */
export function paper(canvas) {
  const { clientWidth: w, clientHeight: h } = canvas;
  const dense = Math.min(devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(w * dense) || canvas.height !== Math.round(h * dense)) {
    canvas.width = Math.round(w * dense);
    canvas.height = Math.round(h * dense);
  }
  const c = canvas.getContext('2d');
  c.setTransform(dense, 0, 0, dense, 0, 0);
  c.clearRect(0, 0, w, h);
  return { c, w, h };
}
