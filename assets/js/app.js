/* =========================================================================
   app.js — вся интерактивность шаблона. Без зависимостей, работает по file://.
   Блоки: шапка при скролле → мобильное меню → карусель галереи → форма записи.
   Скрипт подключён с defer и ничего не блокирует.
   ========================================================================= */
(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* -------------------------------------------------- плавная прокрутка колесом */
  // Колесо перехватываем и «догоняем» позицию — страница едет мягко, без рывков.
  // Клавиатура, тач, полоса прокрутки и якорные ссылки работают как обычно.
  var SCROLL_TAU = 55;   // мс: меньше — резче, больше — «вязче»
  // Кастомное сглаживание по умолчанию выключено: нативный скролл браузера
  // обычно приятнее. Включить для сравнения: ?scroll=smooth
  var smoothMode = new URLSearchParams(window.location.search).get('scroll');
  var smooth = {
    enabled: smoothMode === 'smooth' && !reduceMotion.matches &&
      !('ontouchstart' in window) && window.matchMedia('(pointer: fine)').matches,
    target: 0,
    current: 0,
    running: false,
    last: 0,
  };

  if (smooth.enabled) {
    var maxScrollY = function () {
      return Math.max(0, root.scrollHeight - window.innerHeight);
    };
    var clampY = function (value) {
      return Math.min(maxScrollY(), Math.max(0, value));
    };

    smooth.target = window.pageYOffset || 0;
    smooth.current = smooth.target;

    var smoothStep = function (now) {
      var dt = Math.min(64, Math.max(1, now - smooth.last));
      smooth.last = now;

      var diff = smooth.target - smooth.current;
      if (Math.abs(diff) < 0.5) {
        smooth.current = smooth.target;
        window.scrollTo(0, smooth.current);
        smooth.running = false;
        return;
      }
      // догоняем по времени, а не по кадрам: на 60 и 144 Гц ощущается одинаково
      smooth.current += diff * (1 - Math.exp(-dt / SCROLL_TAU));
      window.scrollTo(0, smooth.current);
      window.requestAnimationFrame(smoothStep);
    };

    // если под курсором свой скролл (панель аккордеона, шторка меню) — не мешаем
    var hasInnerScroll = function (node) {
      while (node && node !== doc.body) {
        var style = window.getComputedStyle(node);
        if ((style.overflowY === 'auto' || style.overflowY === 'scroll') &&
            node.scrollHeight > node.clientHeight + 1) {
          return true;
        }
        node = node.parentElement;
      }
      return false;
    };

    window.addEventListener('wheel', function (event) {
      if (event.ctrlKey || event.metaKey) return; // масштаб не перехватываем
      if (hasInnerScroll(event.target)) return;   // внутренний скролл важнее

      var delta = event.deltaY;
      if (event.deltaMode === 1) delta *= 16;     // строки → пиксели
      // мелкие дельты = тачпад/плавное колесо: у них уже есть своя инерция
      if (Math.abs(delta) < 45) return;

      event.preventDefault();
      delta = Math.max(-200, Math.min(200, delta));

      smooth.target = clampY(smooth.target + delta);
      if (!smooth.running) {
        smooth.running = true;
        smooth.current = window.pageYOffset || 0;
        smooth.last = performance.now();
        window.requestAnimationFrame(smoothStep);
      }
    }, { passive: false });

    // клавиатура / полоса прокрутки: подхватываем новую позицию
    window.addEventListener('scroll', function () {
      if (smooth.running) return;
      smooth.target = window.pageYOffset || 0;
      smooth.current = smooth.target;
    }, { passive: true });

    window.addEventListener('resize', function () {
      smooth.target = clampY(smooth.target);
    });
  }

  /* ---------------------------------------------------------------- шапка */
  var header = doc.getElementById('header');
  if (header) {
    var lastY = -1;
    var onScroll = function (y) {
      var scrolled = y > 12;
      if (scrolled !== lastY) {
        header.classList.toggle('is-scrolled', scrolled);
        lastY = scrolled;
      }
    };
    onScroll(window.pageYOffset || 0);
    window.addEventListener('scroll', function () {
      onScroll(window.pageYOffset || 0);
    }, { passive: true });
  }

  /* -------------------------------------------------------- мобильное меню */
  var burger = doc.querySelector('.burger');
  var nav = doc.getElementById('primary-nav');
  var isMenuOpen = false;

  function setMenu(open) {
    if (!burger || !nav) return;
    isMenuOpen = open;
    burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    burger.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
    nav.classList.toggle('is-open', open);
    doc.body.classList.toggle('is-locked', open);
    if (open) {
      var first = nav.querySelector('a, button');
      if (first) first.focus({ preventScroll: true });
    } else if (doc.activeElement && nav.contains(doc.activeElement)) {
      burger.focus({ preventScroll: true });
    }
  }

  if (burger && nav) {
    burger.addEventListener('click', function () {
      setMenu(!isMenuOpen);
    });

    nav.addEventListener('click', function (event) {
      if (event.target.closest('a')) setMenu(false);
    });

    doc.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape' || !isMenuOpen) return;
      setMenu(false);
    });

    doc.addEventListener('click', function (event) {
      if (!isMenuOpen) return;
      if (nav.contains(event.target) || burger.contains(event.target)) return;
      setMenu(false);
    });

    window.addEventListener('resize', function () {
      if (window.innerWidth >= 1024 && isMenuOpen) setMenu(false);
    });
  }

  /* -------------------------------------------- прайс-аккордеон */
  Array.prototype.forEach.call(doc.querySelectorAll('[data-accordion]'), function (box) {
    var triggers = box.querySelectorAll('.accordion__trigger');

    Array.prototype.forEach.call(triggers, function (trigger) {
      trigger.addEventListener('click', function () {
        var isOpen = trigger.getAttribute('aria-expanded') === 'true';
        var panel = doc.getElementById(trigger.getAttribute('aria-controls'));
        trigger.setAttribute('aria-expanded', isOpen ? 'false' : 'true');
        if (panel) panel.hidden = isOpen;
      });
    });
  });

  /* ----------------------------------------------- карусель галереи */
  function initCarousel(box) {
    var track = box.querySelector('[data-carousel-track]');
    var prev = box.querySelector('[data-carousel-prev]');
    var next = box.querySelector('[data-carousel-next]');
    if (!track || !prev || !next) return;

    function step() {
      var slide = track.querySelector('.carousel__slide');
      if (!slide) return track.clientWidth;
      var styles = window.getComputedStyle(track);
      var gap = parseFloat(styles.columnGap || styles.gap || '0') || 0;
      return slide.getBoundingClientRect().width + gap;
    }

    function sync() {
      var max = track.scrollWidth - track.clientWidth - 1;
      prev.disabled = track.scrollLeft <= 1;
      next.disabled = track.scrollLeft >= max;
    }

    function go(direction) {
      track.scrollBy({
        left: step() * direction,
        behavior: reduceMotion.matches ? 'auto' : 'smooth'
      });
    }

    prev.addEventListener('click', function () { go(-1); });
    next.addEventListener('click', function () { go(1); });

    track.addEventListener('keydown', function (event) {
      if (event.key === 'ArrowRight') { event.preventDefault(); go(1); }
      if (event.key === 'ArrowLeft') { event.preventDefault(); go(-1); }
    });

    track.addEventListener('scroll', function () {
      window.clearTimeout(track._syncTimer);
      track._syncTimer = window.setTimeout(sync, 90);
    }, { passive: true });

    window.addEventListener('resize', sync);
    sync();
  }

  Array.prototype.forEach.call(doc.querySelectorAll('[data-carousel]'), initCarousel);

  /* --------------------------------------------------------- форма записи */
  var form = doc.getElementById('booking-form');
  if (!form) return;

  var statusEl = form.querySelector('[data-form-status]');
  var submitBtn = form.querySelector('[type="submit"]');
  var fields = Array.prototype.slice.call(form.querySelectorAll('.field__input'));
  var messages = {
    sending: form.dataset.msgSending || 'Отправляем…',
    success: form.dataset.msgSuccess || 'Заявка отправлена.',
    demo: form.dataset.msgDemo || 'Демо-режим: заявка не отправлена.',
    error: form.dataset.msgError || 'Не удалось отправить. Позвоните нам.',
    invalid: form.dataset.msgInvalid || 'Проверьте выделенные поля.',
    phone: form.dataset.msgPhone || 'Укажите телефон: минимум 10 цифр.'
  };

  function setStatus(text, state) {
    if (!statusEl) return;
    statusEl.textContent = text;
    if (state) statusEl.setAttribute('data-state', state);
    else statusEl.removeAttribute('data-state');
  }

  function errorEl(field) {
    var id = field.getAttribute('aria-describedby');
    return id ? doc.getElementById(id) : null;
  }

  function showError(field, text) {
    field.setAttribute('aria-invalid', 'true');
    var box = errorEl(field);
    if (!box) return;
    box.textContent = text;
    box.hidden = false;
  }

  function clearError(field) {
    field.removeAttribute('aria-invalid');
    var box = errorEl(field);
    if (box) box.hidden = true;
  }

  function digitsOnly(value) {
    return (value || '').replace(/\D+/g, '');
  }

  function validate(field) {
    if (field.type === 'checkbox') {
      if (!field.checked) {
        showError(field, messages.invalid);
        return false;
      }
      clearError(field);
      return true;
    }

    if (field.name === 'phone') {
      var digits = digitsOnly(field.value);
      if (digits.length < 10 || digits.length > 15) {
        showError(field, messages.phone);
        return false;
      }
    }

    if (!field.checkValidity()) {
      showError(field, field.validationMessage || messages.invalid);
      return false;
    }

    clearError(field);
    return true;
  }

  function firstInvalid() {
    for (var i = 0; i < fields.length; i += 1) {
      if (!validate(fields[i])) return fields[i];
    }
    return null;
  }

  fields.forEach(function (field) {
    field.addEventListener('input', function () {
      if (field.getAttribute('aria-invalid') === 'true') validate(field);
    });
    field.addEventListener('blur', function () {
      if (field.value) validate(field);
    });
  });

  var dateInput = form.querySelector('input[type="date"]');
  if (dateInput) {
    var today = new Date();
    var iso = new Date(today.getTime() - today.getTimezoneOffset() * 60000)
      .toISOString().slice(0, 10);
    dateInput.min = iso;
    dateInput.dataset.min = iso;
  }

  function collect() {
    var data = {};
    fields.forEach(function (field) {
      if (field.type === 'checkbox') data[field.name] = field.checked;
      else data[field.name] = field.value.trim();
    });
    data.page = window.location.href;
    data.sent_at = new Date().toISOString();
    return data;
  }

  function done(text) {
    setStatus(text, 'ok');
    form.reset();
    fields.forEach(clearError);
    if (dateInput) dateInput.min = dateInput.dataset.min || '';
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();

    var invalid = firstInvalid();
    if (invalid) {
      setStatus(messages.invalid, 'error');
      invalid.focus({ preventScroll: false });
      return;
    }

    var endpoint = (form.dataset.endpoint || '').trim();
    var payload = collect();

    if (!endpoint) {
      setStatus(messages.sending, 'pending');
      if (submitBtn) submitBtn.disabled = true;
      window.setTimeout(function () {
        if (submitBtn) submitBtn.disabled = false;
        done(messages.demo);
      }, 550);
      return;
    }

    setStatus(messages.sending, 'pending');
    if (submitBtn) submitBtn.disabled = true;

    window.fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      done(messages.success);
    }).catch(function () {
      setStatus(messages.error, 'error');
    }).then(function () {
      if (submitBtn) submitBtn.disabled = false;
    });
  });

  /* Возврат к началу страницы при клике по логотипу (#top) — без ошибок в консоли. */
  Array.prototype.forEach.call(doc.querySelectorAll('a[href="#top"]'), function (link) {
    link.addEventListener('click', function (event) {
      event.preventDefault();
      window.scrollTo({ top: 0, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
      if (header) header.classList.remove('is-scrolled');
      lastY = -1;
    });
  });

  if (root.classList.contains('no-js')) root.classList.remove('no-js');
})();
