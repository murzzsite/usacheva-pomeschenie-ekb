const LEAD_ENDPOINT = 'https://lead-relay.leestygpt.workers.dev/lead/HQ7UDRJ9N8';

// Add the label of the published link, never raw visitor parameters.
function withChecklistSource(lead) {
  if (typeof URLSearchParams !== 'function') return lead;
  const params = new URLSearchParams(location.search);
  const one = key => params.getAll(key).length === 1 ? params.get(key) : '';
  if (one('utm_campaign') !== 'start27') return lead;
  const labels = new Map([
    ["max_1/channel", "MAX · ЕКАТЕРИНБУРГ"],
    ["max_2/channel", "MAX · ЕКАТЕРИНБУРГ НОВОСТИ"],
    ["max_3/channel", "MAX · ЕКАТЕРИНБУРГ ✓"],
    ["max_4/channel", "MAX · Клуб директоров: бизнес, маркетинг и менеджмент"],
    ["qr/offline", "QR-код"],
    ["vk/post", "ВКонтакте"],
    ["partner/referral", "Партнёр"],
    ["maps/profile", "Карты"],
    ["message/reply", "Личное сообщение"],
    ["checklist/referral", "Памятка без метки площадки"]
  ]);
  const channel = labels.get(one('utm_source') + '/' + one('utm_medium'));
  return channel ? { ...lead, 'Метка источника': channel } : lead;
}

(() => {
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* вкладки задач */
  $$('[data-tab]').forEach(b => b.addEventListener('click', () => {
    $$('[data-panel]').forEach(p => p.classList.toggle('is-on', p.dataset.panel === b.dataset.tab));
  }));

  /* кнопки «спросить» подставляют задачу в форму */
  const form = $('#leadForm');
  $$('[data-topic]').forEach(a => a.addEventListener('click', () => {
    form.elements.topic.value = a.dataset.topic;
    if (a.dataset.note) form.elements.comment.value = a.dataset.note;
  }));

  /* калькулятор */
  const num = el => +el.value.replace(/\D/g, '') || 0;
  const pct = v => (v * 100).toFixed(1).replace('.', ',').replace('-', '−') + '%';
  const rub = v => Math.round(v).toLocaleString('ru-RU') + ' ₽';
  const price = $('#cPrice'), fit = $('#cFit'), rent = $('#cRent'), cost = $('#cCost'), vac = $('#cVac');
  function calc() {
    const total = num(price) + num(fit), m = num(rent), v = +vac.value;
    const ideal = total ? m * 12 / total : 0;
    const left = m * (12 - v) - num(cost);
    const real = total ? left / total : 0;
    const max = Math.max(ideal, .01);
    $('#cVacOut').textContent = v;
    $('#rReal').textContent = $('#rReal2').textContent = total ? pct(real) : '0%';
    $('#rIdeal').textContent = pct(ideal);
    $('#rSum').textContent = rub(left).replace('-', '−');
    $('#bIdeal').style.transform = `scaleX(${ideal ? 1 : 0})`;
    $('#bReal').style.transform = `scaleX(${Math.max(0, Math.min(1, real / max))})`;
  }
  [price, fit, rent, cost].forEach(i => i.addEventListener('input', () => {
    const v = i.value.replace(/\D/g, '').slice(0, 11);
    i.value = v ? (+v).toLocaleString('ru-RU') : '';
    calc();
  }));
  vac.addEventListener('input', calc);
  calc();

  /* форма */
  const status = $('#status');
  const say = (t, err) => { status.textContent = t; status.classList.toggle('err', !!err); };
  let sendingLead = false;
  async function submitLead(options) {
    const request = new AbortController();
    const deadline = setTimeout(() => request.abort(), 15000);
    sendingLead = true;
    try {
      const response = await fetch(LEAD_ENDPOINT, { ...options, signal: request.signal });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const receipt = await response.json();
      if (!receipt || receipt.ok !== true) throw new Error('No delivery confirmation');
    } finally {
      clearTimeout(deadline);
      sendingLead = false;
    }
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (sendingLead) return;
    {
      const fields = e.currentTarget.elements;
      if (fields._gotcha.value || e.currentTarget.querySelector('button[type="submit"]').disabled) return;
      const feedback = document.getElementById('status');
      const contactField = fields.phone;
      const value = contactField.value.trim();
      const digits = value.replace(/\D/g, '');
      const phone = /^\+?[\d\s().–—-]+$/.test(value) && digits.length >= 8 && digits.length <= 15
        && (!/^\+7/.test(value) || digits.length === 11);
      const handle = /[\p{L}]/u.test(value) && value.length >= 3 && !/^(?:https?:\/\/)?t\.me\/?$/i.test(value);
      if (!fields.name.value.trim()) {
        feedback.textContent = 'Укажите, как к вам обращаться.';
        fields.name.focus();
        return;
      }
      if (!phone && !handle) {
        feedback.textContent = 'Укажите полный номер телефона или ник в Telegram.';
        contactField.focus();
        return;
      }
    }
    const f = form.elements;
    const bad = [f.name, f.phone, f.consent].filter(el => {
      const no = el.type === 'checkbox' ? !el.checked : el.value.trim().length < 2;
      el.setAttribute('aria-invalid', no);
      return no;
    });
    if (bad.length) { say('Заполните имя, контакт и отметьте согласие.', true); bad[0].focus(); return; }
    const btn = $('button[type=submit]', form);
    btn.disabled = true; say('Отправляю…');
    try {
      await submitLead({
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(withChecklistSource({
          name: f.name.value.trim(), phone: f.phone.value.trim(), topic: f.topic.value, comment: f.comment.value.trim(),
          'Согласие на обработку ПДн': 'да', _gotcha: f._gotcha.value
        }))
      });
      form.reset(); say('Заявка отправлена. Я свяжусь с вами.');
    } catch (err) {
      say('Не удалось подтвердить отправку. Данные остались в форме. Позвоните по номеру +7 922 292-23-95 или напишите в Telegram @Katusha_znaet.', true);
    } finally { btn.disabled = false; }
  });

  /* cookie */
  const bar = $('#cookie');
  let seen = false;
  try { seen = localStorage.getItem('usachevaCookieOk'); } catch (e) {}
  bar.hidden = !!seen;
  $('#cookieOk').addEventListener('click', () => {
    bar.hidden = true;
    try { localStorage.setItem('usachevaCookieOk', '1'); } catch (e) {}
  });

  model();

  /* объёмная схема помещения: своя проекция в SVG, поворот и подсветка по шагам */
  function model() {
    const svg = $('#model'), tagBox = $('#tags'), steps = $$('.step');
    const NS = 'http://www.w3.org/2000/svg';
    const C = { floor: '#DCE5DE', wall: '#F1F4F0', side: '#CBD7CF', glass: '#9CC7BC', ink: '#10261F', gold: '#C29A45', green: '#14503F', city: '#E9EEEA', street: '#EEF1ED' };
    const faces = []; // {p:[[x,y,z]], g:[шаги], fill, op, hi, layer}
    const face = (p, fill, o = {}) => faces.push(Object.assign({ p, fill, op: 1, g: [], layer: 1 }, o));
    const box = (x, y, z, w, h, d, fill, o = {}) => {
      const a = [x, y, z], b = [x + w, y, z], c = [x + w, y, z + d], e = [x, y, z + d];
      const up = q => [q[0], q[1] + h, q[2]];
      [[a, b, c, e], [a, b, up(b), up(a)], [b, c, up(c), up(b)], [c, e, up(e), up(c)], [e, a, up(a), up(e)], [up(a), up(b), up(c), up(e)]]
        .forEach(p => face(p, fill, o));
    };
    /* земля и пол */
    face([[-8, -.05, -6], [8, -.05, -6], [8, -.05, 6.6], [-8, -.05, 6.6]], C.street, { layer: -2, flat: true });
    face([[-4.5, 0, -3], [4.5, 0, -3], [4.5, 0, 3], [-4.5, 0, 3]], C.floor, { layer: -1, g: [4], hi: C.gold });
    /* площадь по документам */
    face([[-4.9, .02, -3.4], [4.9, .02, -3.4], [4.9, .02, 3.4], [-4.9, .02, 3.4]], 'none', { layer: 0, g: [7], only: true, dash: true });
    /* стены */
    face([[-4.5, 0, -3], [4.5, 0, -3], [4.5, 3, -3], [-4.5, 3, -3]], C.wall, { layer: 0 });
    face([[-4.5, 0, -3], [-4.5, 0, 3], [-4.5, 3, 3], [-4.5, 3, -3]], C.side, { layer: 0 });
    /* электрощит, вода, вытяжка */
    box(-1.6, 1.1, -3, .9, 1.1, .25, C.green, { g: [3], hi: C.gold });
    box(-4.5, 0, -1.8, .22, 2.2, .22, C.green, { g: [3], hi: C.gold });
    box(-4.5, .7, -1.8, .7, .35, .7, C.side, { g: [3], hi: C.gold });
    box(1.4, 2.45, -3, .7, .5, 2.6, C.side, { g: [3], hi: C.gold });
    /* стойка и стеллажи арендатора */
    box(1, 0, -.8, 2.6, 1, .8, '#FFFFFF', { g: [6], hi: C.gold });
    box(-3.6, 0, -2.9, 1.5, 1.8, .6, '#FFFFFF', { g: [6], hi: C.gold });
    box(3, 0, -2.9, 1.3, 1.8, .6, '#FFFFFF', { g: [6], hi: C.gold });
    /* витрина и вход */
    [[-4.5, -2.4], [-2.4, -.3], [-.3, 1.8]].forEach(([a, b]) =>
      face([[a, .45, 3], [b, .45, 3], [b, 2.5, 3], [a, 2.5, 3]], C.glass, { op: .3, g: [3], hi: C.gold, layer: 2, frame: true }));
    face([[2.4, 0, 3], [4, 0, 3], [4, 2.5, 3], [2.4, 2.5, 3]], C.glass, { op: .5, g: [3], hi: C.gold, layer: 2, frame: true });
    box(-4.5, 0, 2.9, 6.3, .45, .15, C.side, { layer: 2 });
    box(-4.5, 2.5, 2.9, 9, .65, .2, C.green, { layer: 3, g: [1] });
    box(2.2, -.05, 3.1, 2, .12, .6, C.side, { layer: 3, g: [3], hi: C.gold });
    /* окружение */
    box(-7.6, 0, -5.6, 2.2, 3.6, 2.2, C.city, { g: [2], hi: '#E5D3A8' });
    box(5.6, 0, -5.4, 2.2, 4.4, 2, C.city, { g: [2], hi: '#E5D3A8' });
    box(5.8, 0, -1.6, 2, 1.4, 3, '#D5DED8', { g: [2], hi: C.gold });
    box(-7.2, 1.3, 4.4, 1.8, .14, .9, C.green, { g: [2], hi: C.gold });
    box(-7.1, 0, 4.5, .12, 1.3, .12, C.green, { g: [2], hi: C.gold });
    box(-5.6, 0, 4.5, .12, 1.3, .12, C.green, { g: [2], hi: C.gold });
    /* прохожие */
    [-4, -2.2, -.6, 1.2, 3.2, 5].forEach((x, i) => box(x, 0, 4.6 + (i % 2) * .7, .22, .75, .22, C.ink, { g: [2], hi: C.gold, only: true, layer: 4 }));

    const views = [ // поворот, наклон, масштаб
      [-.62, .62, 44], [-.3, .72, 37], [-.5, .5, 49], [-.12, .98, 49], [.34, .66, 46], [.5, .56, 49], [.04, 1.12, 47]
    ];
    const tags = [
      [['цель и вся сумма вложений', [0, 3.2, 3]]],
      [['якорный магазин', [6.8, 1.4, -.1]], ['остановка', [-6.3, 1.5, 4.8]], ['поток людей', [1.2, .8, 4.6]]],
      [['мощность, кВт', [-1.1, 2.2, -2.8]], ['вода и слив', [-4.3, 1.1, -1.4]], ['вытяжка', [1.8, 2.9, -1]], ['вход', [3.2, 1.7, 3]], ['витрина', [-1.4, 1.2, 3]]],
      [['пример: 29,1 м² × ставка', [0, 0, .6]]],
      [['а если месяц пусто?', [0, 1.4, 0]]],
      [['арендатор и его договор', [2.2, 1, -.4]]],
      [['сверить с ЕГРН', [-4.9, 0, 3.4]], ['площадь и план', [3.4, 0, -1.5]]]
    ];

    faces.forEach(f => {
      f.el = document.createElementNS(NS, 'polygon');
      f.el.setAttribute('stroke-linejoin', 'round');
    });
    let step = 0, cur = views[0].slice(), raf = 0, order = '';

    function project([x, y, z], v) {
      const [a, t] = v, s = v[2] * .92;
      const X = x * Math.cos(a) - z * Math.sin(a), Z = x * Math.sin(a) + z * Math.cos(a);
      const Y = y * Math.cos(t) - Z * Math.sin(t), depth = y * Math.sin(t) + Z * Math.cos(t);
      return [320 + X * s, 285 - Y * s, depth];
    }
    function draw() {
      const n = step + 1;
      faces.forEach(f => {
        const pts = f.p.map(p => project(p, cur));
        f.d = pts.reduce((s, p) => s + p[2], 0) / pts.length;
        f.el.setAttribute('points', pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' '));
      });
      const sorted = faces.slice().sort((a, b) => a.layer - b.layer || a.d - b.d);
      const key = sorted.map(f => faces.indexOf(f)).join();
      if (key !== order) { order = key; sorted.forEach(f => svg.appendChild(f.el)); }
      faces.forEach(f => {
        const on = f.g.includes(n), empty = n === 5 && f.g.includes(6);
        const e = f.el;
        e.style.fill = on && f.hi ? f.hi : f.fill;
        e.style.fillOpacity = on && f.op < 1 ? .65 : f.op;
        e.style.stroke = f.flat ? 'none' : f.dash ? C.gold : C.ink;
        e.style.strokeWidth = f.dash ? 3 : f.frame ? 2 : .8;
        e.style.strokeDasharray = f.dash || empty ? '7 6' : 'none';
        e.style.opacity = f.only && !on ? 0 : empty ? .18 : 1;
      });
      tags[step].forEach(([, p], i) => {
        const [x, y] = project(p, cur), el = tagBox.children[i];
        const half = el.offsetWidth / 2, W = tagBox.clientWidth;
        el.style.left = Math.max(half + 2, Math.min(W - half - 2, x / 640 * W)) + 'px';
        el.style.top = y / 520 * 100 + '%';
      });
    }
    function tick() {
      let far = 0;
      views[step].forEach((t, i) => { const d = t - cur[i]; cur[i] += reduce ? d : d * .09; far += Math.abs(d); });
      draw();
      raf = far > .004 ? requestAnimationFrame(tick) : 0;
    }
    function go(i) {
      step = i;
      steps.forEach((s, k) => s.classList.toggle('is-on', k === i));
      $('#stageNo').textContent = i + 1;
      tagBox.textContent = '';
      tags[i].forEach(([text]) => {
        const s = document.createElement('span'); s.className = 'tag'; s.textContent = text; tagBox.appendChild(s);
      });
      if (!raf) raf = requestAnimationFrame(tick);
      draw();
    }
    let wait = false;
    function onScroll() {
      wait = false;
      const narrow = innerWidth <= 900;
      const line = narrow ? $('.stage').offsetHeight + (innerHeight - $('.stage').offsetHeight) * .45 : innerHeight * .55;
      let i = 0;
      steps.forEach((s, k) => { if (s.getBoundingClientRect().top < line) i = k; });
      if (i !== step) go(i);
    }
    const queue = () => { if (!wait) { wait = true; requestAnimationFrame(onScroll); } };
    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', () => { queue(); draw(); });
    go(0);
    onScroll();
    document.fonts && document.fonts.ready.then(draw);
  }
})();
