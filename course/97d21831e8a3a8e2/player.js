/* The AI Academy — course audio player (v1, 2026-12-21)
 * Config comes from the page's listen pill:
 *   <div class="listen-pill" data-audio data-title data-next data-next-title>
 * Features: sticky bar, 15s skips, speed, seek, MediaSession (car steering-wheel
 * controls), position resume, auto-advance to the next module, offline download.
 */
(function () {
  'use strict';
  var pill = document.querySelector('.listen-pill');
  if (!pill || !pill.dataset.audio) return;

  var cfg = pill.dataset;
  var KEY = 'academy-audio:';
  var SPEEDS = [1, 1.25, 1.5, 1.75, 2];
  var NEXT_DELAY = 8; // seconds before auto-advance

  var audio = new Audio();
  audio.preload = 'none';
  audio.src = cfg.audio;
  var rate = parseFloat(localStorage.getItem(KEY + 'rate') || '1');
  if (SPEEDS.indexOf(rate) === -1) rate = 1;
  audio.playbackRate = rate;

  /* ---- build the sticky bar ---- */
  var bar = document.createElement('div');
  bar.className = 'player-bar';
  bar.hidden = true;
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Audio player');
  bar.innerHTML =
    '<div class="pl-upnext" hidden>' +
    '<span class="pl-un-text"></span>' +
    '<button class="pl-un-cancel" type="button">Cancel</button>' +
    '<button class="pl-un-now" type="button">Play now</button>' +
    '</div>' +
    '<div class="pl-inner">' +
    '<button class="pl-btn pl-play" type="button" aria-label="Play">▶</button>' +
    '<button class="pl-btn pl-skip" data-s="-15" type="button" aria-label="Back 15 seconds">−15s</button>' +
    '<button class="pl-btn pl-skip" data-s="15" type="button" aria-label="Forward 15 seconds">15s</button>' +
    '<div class="pl-mid">' +
    '<div class="pl-toprow"><span class="pl-title"></span><span class="pl-time">0:00</span></div>' +
    '<div class="pl-track" role="slider" aria-label="Seek" tabindex="0"><div class="pl-fill"></div></div>' +
    '</div>' +
    '<button class="pl-btn pl-speed" type="button" aria-label="Playback speed">1×</button>' +
    '<a class="pl-btn pl-dl" href="' + cfg.audio + '" download aria-label="Download audio for offline">⬇</a>' +
    '<button class="pl-btn pl-close" type="button" aria-label="Close player">✕</button>' +
    '</div>';
  document.body.appendChild(bar);

  var $ = function (s) { return bar.querySelector(s); };
  var el = {
    play: $('.pl-play'), title: $('.pl-title'), time: $('.pl-time'),
    track: $('.pl-track'), fill: $('.pl-fill'), speed: $('.pl-speed'),
    upnext: $('.pl-upnext'), unText: $('.pl-un-text'),
    unCancel: $('.pl-un-cancel'), unNow: $('.pl-un-now'),
    close: $('.pl-close')
  };
  el.title.textContent = cfg.title || 'The AI Academy';
  el.speed.textContent = rate + '×';

  function fmt(s) {
    if (!isFinite(s) || s < 0) return '–:––';
    s = Math.round(s);
    var m = Math.floor(s / 60), sec = s % 60;
    return m + ':' + (sec < 10 ? '0' : '') + sec;
  }

  var nextTimer = null, nextTick = null;
  function clearNext() {
    clearTimeout(nextTimer); clearInterval(nextTick);
    el.upnext.hidden = true;
  }
  function openBar() {
    bar.hidden = false;
    document.body.classList.add('has-player');
    if (audio.preload === 'none') audio.preload = 'metadata';
  }
  function closeBar() {
    audio.pause(); clearNext();
    bar.hidden = true;
    document.body.classList.remove('has-player');
    savePos();
  }
  function tryPlay() {
    openBar();
    var p = audio.play();
    if (p && p.catch) p.catch(function () { /* autoplay blocked — button stays ▶ */ });
  }
  function goNext() {
    clearNext();
    if (cfg.next) {
      try { sessionStorage.setItem(KEY + 'auto', '1'); } catch (e) {}
      location.href = cfg.next;
    }
  }

  /* ---- pill + controls ---- */
  pill.addEventListener('click', function () {
    if (pill.classList.contains('unavailable')) return;
    if (audio.paused) tryPlay(); else audio.pause();
  });
  el.play.addEventListener('click', function () { audio.paused ? tryPlay() : audio.pause(); });
  Array.prototype.forEach.call(bar.querySelectorAll('.pl-skip'), function (b) {
    b.addEventListener('click', function () {
      var d = audio.duration || 1e9;
      audio.currentTime = Math.min(Math.max(0, audio.currentTime + parseInt(b.dataset.s, 10)), d);
    });
  });
  el.speed.addEventListener('click', function () {
    var i = SPEEDS.indexOf(audio.playbackRate);
    if (i === -1) i = 0;
    rate = SPEEDS[(i + 1) % SPEEDS.length];
    audio.playbackRate = rate;
    try { localStorage.setItem(KEY + 'rate', String(rate)); } catch (e) {}
    el.speed.textContent = rate + '×';
    positionState();
  });
  el.close.addEventListener('click', closeBar);
  el.unCancel.addEventListener('click', clearNext);
  el.unNow.addEventListener('click', goNext);

  /* ---- seek (click + drag) ---- */
  function seekAt(e) {
    var r = el.track.getBoundingClientRect();
    var ratio = Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1);
    if (isFinite(audio.duration)) audio.currentTime = ratio * audio.duration;
  }
  var dragging = false;
  el.track.addEventListener('pointerdown', function (e) {
    dragging = true; el.track.setPointerCapture(e.pointerId); seekAt(e);
  });
  el.track.addEventListener('pointermove', function (e) { if (dragging) seekAt(e); });
  el.track.addEventListener('pointerup', function () { dragging = false; });

  /* ---- audio events ---- */
  var lastSave = 0;
  function savePos() {
    try { localStorage.setItem(KEY + 'pos:' + cfg.audio, String(audio.currentTime)); } catch (e) {}
  }
  audio.addEventListener('loadedmetadata', function () {
    var arriving = false;
    try { arriving = sessionStorage.getItem(KEY + 'auto') === '1'; sessionStorage.removeItem(KEY + 'auto'); } catch (e) {}
    if (!arriving) {
      var pos = parseFloat(localStorage.getItem(KEY + 'pos:' + cfg.audio) || '0');
      if (pos > 10 && isFinite(audio.duration) && pos < audio.duration - 15) audio.currentTime = pos;
    }
    el.time.textContent = '0:00 / ' + fmt(audio.duration);
    positionState();
  });
  audio.addEventListener('timeupdate', function () {
    if (dragging) return;
    var d = audio.duration;
    el.time.textContent = fmt(audio.currentTime) + (isFinite(d) ? ' / ' + fmt(d) : '');
    if (isFinite(d) && d > 0) el.fill.style.width = (100 * audio.currentTime / d) + '%';
    var now = Date.now();
    if (now - lastSave > 5000 && !audio.paused) { lastSave = now; savePos(); }
    positionState();
  });
  audio.addEventListener('play', function () { el.play.textContent = '⏸'; el.play.setAttribute('aria-label', 'Pause'); clearNext(); mediaState('playing'); });
  audio.addEventListener('pause', function () { el.play.textContent = '▶'; el.play.setAttribute('aria-label', 'Play'); savePos(); mediaState('paused'); });
  audio.addEventListener('ended', function () {
    savePos();
    if (!cfg.next) return;
    var left = NEXT_DELAY;
    el.unText.innerHTML = 'Up next: <b>' + (cfg.nextTitle || 'the next module') + '</b> — playing in ' + left + 's';
    el.upnext.hidden = false;
    clearInterval(nextTick);
    nextTick = setInterval(function () {
      left--;
      el.unText.innerHTML = 'Up next: <b>' + (cfg.nextTitle || 'the next module') + '</b> — playing in ' + left + 's';
    }, 1000);
    nextTimer = setTimeout(goNext, NEXT_DELAY * 1000);
  });
  audio.addEventListener('error', function () {
    pill.classList.add('unavailable');
    pill.innerHTML = '🔊 Audio unavailable';
    closeBar();
  });

  /* ---- arrived via auto-advance: start immediately ---- */
  var autoArrive = false;
  try { autoArrive = sessionStorage.getItem(KEY + 'auto') === '1'; } catch (e) {}
  if (autoArrive) tryPlay();

  /* ---- MediaSession: lock-screen + car controls ---- */
  function abs(p) { return new URL(p, location.href).href; }
  function mediaState(s) {
    if ('mediaSession' in navigator) {
      try { navigator.mediaSession.playbackState = s; } catch (e) {}
    }
  }
  function positionState() {
    if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState) return;
    if (!isFinite(audio.duration)) return;
    try {
      navigator.mediaSession.setPositionState({
        duration: audio.duration, playbackRate: audio.playbackRate, position: audio.currentTime
      });
    } catch (e) {}
  }
  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: cfg.title || 'The AI Academy',
        artist: 'The AI Academy',
        album: 'The Living Course',
        artwork: [
          { src: abs('../../ai-academy/assets/logo-192.png'), sizes: '192x192', type: 'image/png' },
          { src: abs('../../ai-academy/assets/logo-512.png'), sizes: '512x512', type: 'image/png' }
        ]
      });
      var ms = navigator.mediaSession;
      ms.setActionHandler('play', function () { tryPlay(); });
      ms.setActionHandler('pause', function () { audio.pause(); });
      ms.setActionHandler('seekbackward', function () { audio.currentTime = Math.max(0, audio.currentTime - 15); });
      ms.setActionHandler('seekforward', function () { audio.currentTime = audio.currentTime + 15; });
      ms.setActionHandler('previoustrack', function () { audio.currentTime = 0; });
      ms.setActionHandler('nexttrack', function () { goNext(); });
      ms.setActionHandler('seekto', function (d) { if (d.seekTime != null && isFinite(audio.duration)) audio.currentTime = Math.min(d.seekTime, audio.duration); });
    } catch (e) { /* older browsers */ }
  }
})();
