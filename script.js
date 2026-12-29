(function () {
  const nav = document.querySelector('nav.top');
  const burger = nav.querySelector('.burger');
  burger.addEventListener('click', () => {
    burger.setAttribute('aria-expanded', nav.classList.toggle('open'));
  });

  // silent loops load and play only while they are on screen
  const loops = document.querySelectorAll('video[data-loop]');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) e.target.play().catch(() => {});
        else e.target.pause();
      });
    }, { rootMargin: '150px' });
    loops.forEach((v) => io.observe(v));
  } else {
    loops.forEach((v) => { v.autoplay = true; v.play(); });
  }

  // only one video with sound at a time
  document.addEventListener('play', (e) => {
    if (!e.target.controls) return;
    document.querySelectorAll('video[controls]').forEach((v) => { if (v !== e.target) v.pause(); });
  }, true);

  // the portrait blinks now and then: the closed-eyes photo flashes over the open one
  const blink = document.querySelector('.ring img.blink');
  if (blink) {
    const doBlink = () => {
      blink.classList.add('is-blinking');
      setTimeout(() => blink.classList.remove('is-blinking'), 130);
      setTimeout(doBlink, 2400 + Math.random() * 4200);
    };
    setTimeout(doBlink, 1800 + Math.random() * 1800);
  }

  const chips = document.querySelectorAll('.chips button');
  chips.forEach((chip) => chip.addEventListener('click', () => {
    chips.forEach((c) => c.classList.toggle('on', c === chip));
    document.querySelectorAll('.card[data-tags]').forEach((card) => {
      card.hidden = !!chip.dataset.filter && !card.dataset.tags.split(' ').includes(chip.dataset.filter);
    });
  }));

  // case pages: big round play button, then native controls
  document.querySelectorAll('.player').forEach((box) => {
    const video = box.querySelector('video');
    const button = box.querySelector('button');
    if (!video || !button) return;
    const start = () => { video.controls = true; video.play(); box.classList.add('playing'); };
    button.addEventListener('click', start);
    video.addEventListener('click', () => { if (!video.controls) start(); });
  });

  // episode films: gradient frame and a red play button in the middle until the film starts
  document.querySelectorAll('.va-ep .spot video, .nb-track .spot video, .op-intro .spot video').forEach((video) => {
    const frame = document.createElement('div');
    const button = document.createElement('button');
    frame.className = 'vframe';
    button.type = 'button';
    button.setAttribute('aria-label', 'Play with sound');
    video.replaceWith(frame);
    frame.append(video, button);
    video.controls = false;
    const start = () => { video.controls = true; video.play(); };
    button.addEventListener('click', start);
    video.addEventListener('click', () => { if (!video.controls) start(); });
    video.addEventListener('play', () => frame.classList.add('playing'));
    video.addEventListener('ended', () => frame.classList.remove('playing'));
  });

  // blocks rise into place as they scroll into view
  if ('IntersectionObserver' in window) {
    const rise = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('in'); rise.unobserve(e.target); }
    }), { rootMargin: '0px 0px -8% 0px' });
    document.querySelectorAll('.case .c-heading > div, .case .c-text p, .case .c-row > div, .case .flow-step, .case .c-brief')
      .forEach((el, i) => {
        el.classList.add('rv');
        if (el.parentElement.classList.contains('c-row')) el.style.transitionDelay = (i % 3) * 0.12 + 's';
        rise.observe(el);
      });
  }
  // About: each fact is a small slideshow (hover plays it, a tap steps through)
  document.querySelectorAll('.fact-media').forEach((box) => {
    const shots = box.querySelectorAll('img');
    if (shots.length < 2) return;
    let now = 0, timer = null;
    const dots = document.createElement('div');
    dots.className = 'fact-dots';
    const marks = Array.from(shots, (_, i) => {
      const mark = document.createElement('button');
      mark.type = 'button';
      mark.setAttribute('aria-label', 'Image ' + (i + 1));
      mark.addEventListener('click', (e) => { e.stopPropagation(); show(i); });
      dots.appendChild(mark);
      return mark;
    });
    const show = (i) => {
      shots[now].classList.remove('active'); marks[now].classList.remove('active');
      now = i;
      shots[now].classList.add('active'); marks[now].classList.add('active');
    };
    box.appendChild(dots);
    box.classList.add('ready');
    show(0);
    box.addEventListener('click', () => show((now + 1) % shots.length));
    box.addEventListener('mouseenter', () => { timer = setInterval(() => show((now + 1) % shots.length), 750); });
    box.addEventListener('mouseleave', () => { clearInterval(timer); show(0); });
  });
})();

(function () {
  var gate = document.querySelector('.age-gate');
  if (!gate || document.documentElement.classList.contains('age-ok')) return;
  var rest = Array.prototype.filter.call(document.body.children, function (el) { return el !== gate; });
  rest.forEach(function (el) { el.inert = true; });
  var yes = gate.querySelector('[data-age="yes"]');
  yes.addEventListener('click', function () {
    try { sessionStorage.setItem('age18', 'yes'); } catch (e) {}
    rest.forEach(function (el) { el.inert = false; });
    document.documentElement.classList.add('age-ok');
  });
  yes.focus();
})();

// A dot that trails the mouse (desktop only). It grows over links and says VIEW over project cards.
(function () {
  if (!window.matchMedia('(pointer: fine)').matches) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var dot = document.createElement('div');
  dot.className = 'cursor-dot';
  dot.setAttribute('aria-hidden', 'true');
  dot.innerHTML = '<span></span>';
  document.body.appendChild(dot);
  var label = document.createElement('div');
  label.className = 'cursor-label';
  label.setAttribute('aria-hidden', 'true');
  label.textContent = 'VIEW';
  document.body.appendChild(label);

  var mx = 0, my = 0, x = 0, y = 0, seen = false;

  function loop() {
    x += (mx - x) * 0.18;          // the small lag behind the pointer
    y += (my - y) * 0.18;
    var move = 'translate3d(' + x + 'px,' + y + 'px,0) translate(-50%,-50%)';
    dot.style.transform = move;
    label.style.transform = move;
    requestAnimationFrame(loop);
  }

  function show(on) {
    dot.classList.toggle('on', on);
    if (!on) label.classList.remove('on');
  }

  window.addEventListener('mousemove', function (e) {
    mx = e.clientX; my = e.clientY;
    if (!seen) { x = mx; y = my; seen = true; loop(); }
    show(true);
  });
  document.documentElement.addEventListener('mouseleave', function () { show(false); });
  window.addEventListener('blur', function () { show(false); });

  document.addEventListener('mouseover', function (e) {
    var card = e.target.closest('a.card');
    var link = e.target.closest('a, button');
    dot.classList.toggle('big', !!card);
    dot.classList.toggle('link', !card && !!link);
    label.classList.toggle('on', !!card);
  });
})();
