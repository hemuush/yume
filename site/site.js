// The page's behaviour: the light and dark switch, the tour that changes the phone's screen, reveal on scroll and the
// checksum copy button. The page reads fine without any of it.
(function () {
  const root = document.documentElement;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (id) => document.getElementById(id);

  // ---------- light and dark ----------
  try {
    const saved = localStorage.getItem('yume-theme');
    if (saved) root.setAttribute('data-theme', saved);
  } catch {
    /* storage can be blocked: the phone's own light or dark setting still applies */
  }
  const siteDark = () =>
    root.getAttribute('data-theme') === 'dark' ||
    (!root.getAttribute('data-theme') && matchMedia('(prefers-color-scheme: dark)').matches);
  const toggle = $('theme');

  // ---------- the tour: one phone, seven screens ----------
  const phone = document.querySelector('.phone');
  if (toggle)
    toggle.addEventListener('click', function () {
      const next = siteDark() ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try {
        localStorage.setItem('yume-theme', next);
      } catch {
        /* the choice just lasts until the page closes */
      }
      if (phone) setScene(current);
    });

  if (!phone) return;
  const menu = $('menu');
  const closeMenu = () => menu.setAttribute('aria-expanded', 'false');
  menu.onclick = () =>
    menu.setAttribute('aria-expanded', String(menu.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('click', (event) => {
    if (!menu.contains(event.target)) closeMenu();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
      closeMenu();
      menu.focus();
    }
  });
  $('links').addEventListener('focusout', (event) => {
    if (!$('links').contains(event.relatedTarget) && event.relatedTarget !== menu) closeMenu();
  });
  const fit = $('phone-fit');
  const tabs = Array.from(document.querySelectorAll('.tour button'));
  const TOUR = [
    {
      s: 's-home',
      tab: 'home',
      title: 'Your day <em>at a glance.</em>',
      text: 'Check today’s spending, upcoming bills and your monthly balance.',
    },
    {
      s: 's-chat',
      tab: '',
      title: 'Add it in a <em>few taps.</em>',
      text: 'Repeat a usual entry or let Suu walk you through a new one.',
    },
    {
      s: 's-activity',
      tab: 'activity',
      title: 'Everything in <em>its day.</em>',
      text: 'Swipe between days, search by amount or filter your entries.',
    },
    {
      s: 's-sched',
      tab: '',
      title: 'See what is <em>due next.</em>',
      text: 'See bills, EMIs and subscriptions together, grouped by day.',
    },
    {
      s: 's-reports',
      tab: '',
      title: 'See where it <em>went.</em>',
      text: 'Spot spending trends and export a PDF or Excel report.',
    },
    {
      s: 's-you',
      tab: 'you',
      title: 'All your <em>accounts.</em>',
      text: 'Check balances across cash, cards, banks and investments.',
    },
    {
      s: 's-home',
      tab: 'home',
      flip: true,
      title: 'Light <em>and dark.</em>',
      text: 'Preview the other theme. Yume can follow your phone’s settings.',
    },
  ];
  let current = -1;
  let timer = null;
  function setScene(i) {
    const k = ((i % TOUR.length) + TOUR.length) % TOUR.length;
    const t = TOUR[k];
    const changed = current !== k;
    current = k;
    if (changed && !calm && $('tour-title').animate) {
      $('tour-title').parentElement.animate(
        [
          { opacity: 0.45, transform: 'translateY(4px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
        { duration: 220, easing: 'ease-out' }
      );
    }
    $('position').textContent = String(k + 1).padStart(2, '0') + ' / ' + String(TOUR.length).padStart(2, '0');
    tabs.forEach(function (b, n) {
      b.setAttribute('aria-selected', n === k ? 'true' : 'false');
      b.tabIndex = n === k ? 0 : -1;
    });
    if (changed) {
      const tab = tabs[k];
      const row = tab.parentElement;
      if (row.scrollWidth > row.clientWidth) {
        row.scrollTo({
          left: tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2,
          behavior: calm ? 'instant' : 'smooth',
        });
      }
    }
    $('tour-title').innerHTML = t.title;
    $('tour-p').textContent = t.text;
    document.querySelectorAll('.phone .screen').forEach(function (el) {
      el.classList.toggle('on', el.id === t.s);
      el.setAttribute('aria-hidden', String(el.id !== t.s));
    });
    document.querySelectorAll('.phone .tabx').forEach(function (x) {
      x.classList.toggle('on', x.dataset.go === t.tab);
      x.setAttribute('aria-pressed', String(x.dataset.go === t.tab));
    });
    phone.setAttribute('data-mode', siteDark() !== !!t.flip ? 'dark' : 'light');
  }
  const playback = $('play');
  playback.addEventListener('click', () => (timer ? stop() : play()));
  function move(step) {
    stop();
    setScene(current + step);
  }
  document.querySelector('.prev').addEventListener('click', () => move(-1));
  document.querySelector('.next').addEventListener('click', () => move(1));
  function swipe(element, change) {
    let start;
    element.addEventListener(
      'touchstart',
      (e) => {
        start = e.touches.length === 1 && !e.target.closest('button') ? e.touches[0] : null;
      },
      { passive: true }
    );
    element.addEventListener('touchend', (e) => {
      if (!start || e.touches.length) return;
      const dx = e.changedTouches[0].clientX - start.clientX;
      const dy = e.changedTouches[0].clientY - start.clientY;
      start = null;
      if (Math.abs(dx) > Math.max(42, Math.abs(dy) * 1.5)) change(dx < 0 ? 1 : -1);
    });
  }
  swipe(phone, move);
  const choices = Array.from(document.querySelectorAll('.widget-tabs button'));
  swipe(document.querySelector('.widgets'), (step) => {
    const index = choices.findIndex((button) => button.getAttribute('aria-pressed') === 'true');
    choices[(index + step + choices.length) % choices.length].click();
  });
  $('mask').onclick = () => {
    const hide = $('balance').textContent !== '••••••';
    $('balance').textContent = hide ? '••••••' : '₹42,140';
    $('mask').textContent = hide ? 'Show amount' : 'Hide amount';
  };
  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
    playback.textContent = 'Play tour';
  }
  function play() {
    if (timer) return;
    playback.textContent = 'Pause tour';
    timer = setInterval(function () {
      const rect = phone.getBoundingClientRect();
      if (!document.hidden && rect.bottom > 64 && rect.top < innerHeight) setScene(current + 1);
    }, 5500);
  }
  tabs.forEach(function (b, n) {
    b.addEventListener('click', function () {
      stop();
      setScene(n);
    });
    b.addEventListener('keydown', function (e) {
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      stop();
      const next = (n + step + tabs.length) % tabs.length;
      tabs[next].focus();
      setScene(next);
    });
  });
  // a tab on the phone works too
  const TAB_SCENE = { home: 0, activity: 2, you: 5 };
  document.querySelectorAll('.phone .tabx').forEach(function (x) {
    x.addEventListener('click', function () {
      stop();
      setScene(TAB_SCENE[x.dataset.go]);
    });
  });
  function sizePhone() {
    const box = document.querySelector('.hero-phone');
    if (!box || !fit) return;
    const h = Math.min(box.clientHeight, 24 + ((box.clientWidth - 96) * 620) / 300);
    fit.style.setProperty('--ps', Math.max(0.5, Math.min(1.08, (h - 24) / 620)).toFixed(3));
  }
  addEventListener('resize', sizePhone);

  sizePhone();
  setScene(0);
  // the phone's own light or dark setting can change while the page is open
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => setScene(current));

  // ---------- reveal on scroll ----------
  const reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !calm) {
    const io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (e) {
          if (e.isIntersecting) {
            e.target.classList.add('in-view');
            io.unobserve(e.target);
          }
        });
      },
      { rootMargin: '0px 0px 70px' }
    );
    reveals.forEach(function (el) {
      io.observe(el);
    });
  } else {
    reveals.forEach(function (el) {
      el.classList.add('in-view');
    });
  }

  const share = $('share');
  const url = new URL('#download', location.href).href;
  if (/Android/i.test(navigator.userAgent)) document.querySelector('.transfer').hidden = true;
  async function copy(button, value) {
    if (button.textContent === 'Copied') return;
    const label = button.textContent;
    try {
      await navigator.clipboard.writeText(value);
      button.textContent = 'Copied';
      setTimeout(() => {
        button.textContent = label;
      }, 2000);
    } catch {
      window.prompt('Copy this text', value);
    }
  }
  $('copy').onclick = () => copy($('copy'), $('hash').textContent.trim());
  if (navigator.share) share.textContent = 'Share page';
  share.onclick = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Yume', url });
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    await copy(share, url);
  };
})();
