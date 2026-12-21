import { icon } from './icons.js?v=lens6';

export function mountFilm() {
  const film = document.getElementById('film'),
    figure = document.getElementById('showreel');
  const seek = document.getElementById('filmSeek'),
    time = document.getElementById('filmTime');
  const toggle = document.getElementById('filmToggle'),
    expand = document.getElementById('filmExpand');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false,
    hold = reduced.matches || navigator.connection?.saveData;
  const format = (n) => '0:' + String(Math.floor(n)).padStart(2, '0');
  function paint() {
    const progress = film.currentTime;
    seek.value = progress;
    seek.style.setProperty('--played', (100 * progress) / 18 + '%');
    time.textContent = format(progress);
    seek.setAttribute('aria-valuetext', format(progress) + ' / 0:18');
  }
  function state() {
    toggle.setAttribute('aria-label', film.paused ? '영상 재생' : '영상 일시정지');
    toggle.innerHTML = icon(film.paused ? 'play' : 'pause', 17);
    figure.classList.toggle('film-paused', film.paused);
  }
  function run() {
    film.play().catch(() => {
      state();
    });
  }
  function sync() {
    const expanded =
      (!!document.fullscreenElement && figure.contains(document.fullscreenElement)) ||
      figure.classList.contains('film-large');
    if ((!visible && !expanded) || document.hidden || document.querySelector('dialog[open]')) film.pause();
    else if (!hold) run();
  }
  function manual() {
    hold = !film.paused;
    if (hold) film.pause();
    else run();
  }
  film.muted = true;
  film.controls = false;
  figure.querySelector('.film-tools').hidden = false;
  film.onplay = film.onpause = state;
  film.ontimeupdate = paint;
  toggle.onclick = film.onclick = manual;
  seek.oninput = () => {
    film.currentTime = Number(seek.value);
    paint();
  };
  function resized() {
    const large = document.fullscreenElement === figure || figure.classList.contains('film-large');
    expand.innerHTML = icon(large ? 'minimize' : 'maximize', 18);
    expand.setAttribute('aria-label', large ? '전체 화면 닫기' : '영상 전체 화면');
    sync();
  }
  expand.onclick = async () => {
    if (document.fullscreenElement === figure) await document.exitFullscreen();
    else if (figure.classList.contains('film-large')) figure.classList.remove('film-large');
    else if (figure.requestFullscreen)
      await figure.requestFullscreen().catch(() => figure.classList.add('film-large'));
    else if (film.webkitEnterFullscreen) film.webkitEnterFullscreen();
    else figure.classList.add('film-large');
    resized();
  };
  document.addEventListener('fullscreenchange', resized);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && figure.classList.contains('film-large')) {
      figure.classList.remove('film-large');
      resized();
    }
  });
  document.addEventListener('visibilitychange', sync);
  new MutationObserver(sync).observe(document.body, {
    attributes: true,
    attributeFilter: ['open'],
    subtree: true,
  });
  new IntersectionObserver(
    ([entry]) => {
      visible = entry.intersectionRatio >= 0.3;
      sync();
    },
    { threshold: [0, 0.3] },
  ).observe(figure);
  reduced.addEventListener('change', () => {
    hold = reduced.matches;
    if (hold) film.pause();
    else sync();
  });
  paint();
  state();
}
