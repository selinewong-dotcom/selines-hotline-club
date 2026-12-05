import { card } from './card.js';

const byId = id => document.getElementById(id);
const form = byId('gate');
const feedback = byId('feedback');
const submit = form.querySelector('button');
const rotary = 'ring ring!';
const stages = {
  home: null,
  letter: rotary,
  birthday: rotary,
  success: 'hi, you!'
};
let link = '';
let revision = 0;

for (const [index, name] of ['January','February','March','April','May','June','July','August','September','October','November','December'].entries()) {
  byId('month').add(new Option(name, String(index + 1).padStart(2, '0')));
}

function showPage(focus) {
  let page = location.hash.slice(1);
  if (page === 'success' && !link) {
    history.replaceState(null, '', '#birthday');
    page = 'birthday';
  }
  if (!Object.hasOwn(stages, page)) page = 'home';
  revision++;
  if (page !== 'success') {
    link = '';
    byId('whatsapp').removeAttribute('href');
  }
  for (const id of Object.keys(stages)) byId(id).hidden = id !== page;
  resetEnvelope();
  document.body.dataset.stage = page;
  document.body.classList.toggle('rotary-page', stages[page] === rotary);
  byId('rotary-phone').hidden = page === 'success';
  byId('connected-phone').hidden = page !== 'success';
  byId('bubble').textContent = stages[page] || '';
  document.querySelector('.sticker').hidden = stages[page] !== rotary;
  feedback.textContent = '';
  if (focus) {
    const target = page === 'home' ? handle : byId(page).querySelector('h1');
    target.focus({preventScroll:true});
    window.scrollTo(0, 0);
  }
}
const packet = byId('packet');
const handle = byId('letter-handle');
let gesture = null;
let openTimer = null;
let dragFrame = 0;

function resetEnvelope() {
  clearTimeout(openTimer);
  openTimer = null;
  gesture = null;
  packet.classList.remove('is-dragging', 'opening');
  cancelAnimationFrame(dragFrame);
  dragFrame = 0;
  handle.style.removeProperty('transform');
}

function openLetter() {
  if (openTimer !== null || document.body.dataset.stage !== 'home') return;
  packet.classList.add('opening');
  const delay = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 240;
  openTimer = setTimeout(() => { location.hash = 'letter'; }, delay);
}

packet.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0 || openTimer !== null) return;
  gesture = {
    id: event.pointerId, x: event.clientX, y: event.clientY,
    height: packet.offsetHeight, pull: 0, moved: false
  };
  packet.setPointerCapture(event.pointerId);
  packet.classList.add('is-dragging');
});
function paintDrag() {
  dragFrame = 0;
  if (gesture) handle.style.transform = `translate3d(0, ${-gesture.pull}px, 0) rotate(2deg)`;
}
packet.addEventListener('pointermove', event => {
  if (event.pointerId !== gesture?.id) return;
  const distance = gesture.y - event.clientY;
  gesture.moved ||= Math.hypot(event.clientX - gesture.x, distance) > 7;
  gesture.pull = Math.min(Math.max(distance, 0), gesture.height * .63);
  if (!dragFrame) dragFrame = requestAnimationFrame(paintDrag);
});
packet.addEventListener('pointerup', event => {
  if (event.pointerId !== gesture?.id) return;
  const distance = gesture.y - event.clientY;
  const wasTap = !gesture.moved && Math.hypot(event.clientX - gesture.x, distance) <= 7;
  const shouldOpen = wasTap || distance >= Math.min(90, gesture.height * .19);
  packet.releasePointerCapture(event.pointerId);
  resetEnvelope();
  if (shouldOpen) openLetter();
});
function cancelDrag(event) {
  if (event.pointerId === gesture?.id) resetEnvelope();
}
packet.addEventListener('lostpointercapture', cancelDrag);
packet.addEventListener('pointercancel', cancelDrag);
handle.addEventListener('click', event => { if (event.detail === 0) openLetter(); });
window.addEventListener('hashchange', () => showPage(true));
showPage(false);

const decode = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));
form.addEventListener('input', () => { revision++; feedback.textContent = ''; });
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submit.disabled) return;
  const attempt = ++revision;
  const day = +byId('day').value;
  const month = +byId('month').value;
  const year = +byId('year').value;
  const date = new Date(Date.UTC(year, month-1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month-1 || date.getUTCDate() !== day) {
    feedback.textContent = 'That date doesn’t exist. Try again?';
    return;
  }
  submit.disabled = true;
  feedback.textContent = '';
  form.setAttribute('aria-busy', 'true');
  try {
    const answer = [byId('year').value, byId('month').value, String(day).padStart(2, '0')].join('-');
    const seed = await crypto.subtle.importKey('raw', new TextEncoder().encode(answer), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({name:'PBKDF2', salt:decode(card.salt), iterations:250000, hash:'SHA-256'}, seed, {name:'AES-GCM', length:256}, false, ['decrypt']);
    const plain = await crypto.subtle.decrypt({name:'AES-GCM', iv:decode(card.iv)}, key, decode(card.sealed));
    // Prepare the black phone before revealing its larger layout.
    await byId('connected-phone').decode().catch(() => {});
    if (attempt !== revision) return;
    link = new TextDecoder().decode(plain);
    byId('whatsapp').href = link;
    history.pushState(null, '', '#success');
    showPage(true);
    form.reset();
  } catch (error) {
    if (attempt === revision) feedback.textContent = error.name === 'OperationError' ? 'Wrong birthday. Give it another go!' : 'The line didn’t connect. Refresh and try again.';
  } finally {
    form.removeAttribute('aria-busy');
    submit.disabled = false;
  }
});
