import { icon } from './icons.js?v=lens6';
import { DemoDirector } from './demo.js?v=lens6';

import { createWalkthrough, walkthroughFor } from './walkthrough.js?v=lens6';
import { hostOf } from '../engine/external.js?v=lens6';
import { ORIGINS } from '../engine/questions.js?v=lens6';

const $ = (id) => document.getElementById(id);
const labels = { hongyuan: '호텔 다이닝', travel: '여행', dental: '병원', gunsan: '관광지', palace: '호텔' };
const format = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 });

// This player uses the same parsed documents, evidence and playback clock as the full report.
export function createTour(state, presets, selectExample, inspect, retryCapture) {
  const player = $('player'),
    toggle = $('tourPlay');
  let movie;
  const clock = new DemoDirector(update);
  const sides = [$('leftWeb'), $('rightWeb')].map((el) => ({
    el,
    pane: el.querySelector('.tour-window'),
    status: el.querySelector('.tour-label span'),
    value: el.querySelector('strong'),
    tokens: el.querySelector('.tour-data span'),
  }));
  let cue = '',
    running = '',
    phase = -2;
  for (const p of presets) {
    const tab = document.createElement('button');
    tab.textContent = labels[p.id];
    tab.dataset.example = p.id;
    tab.onclick = () => selectExample(p.id);
    $('tourTabs').append(tab);
  }
  function drawDocument(side, parsed, agent) {
    const rows = document.createElement('div');
    rows.className = 'tour-rows';
    const first = agent.evidence[0]?.id;
    const start = Math.max(0, (first || 1) - 5);
    const visible = [...new Set([...parsed.rows.slice(0, 4), ...parsed.rows.slice(start, start + 9)])];
    for (const row of visible) {
      const item = document.createElement('div');
      const line = document.createElement('small');
      const text = document.createElement('span');
      line.textContent = String(row.id).padStart(2, '0');
      text.textContent = row.text;
      if (row.id === first) item.classList.add('tour-hit');
      item.append(line, text);
      rows.append(item);
    }
    side.pane.replaceChildren(rows);
    side.hit = rows.querySelector('.tour-hit');
    side.rows = rows;
  }
  function paintScene(scene, index) {
    const pane = sides[0].pane;
    const img = pane.querySelector('img');
    if (img.getAttribute('src') !== scene.image) {
      img.src = scene.image;
      img.alt = scene.title;
      pane.querySelector('button').dataset.frame = scene.index - 1;
      if (scene.captured && !matchMedia('(prefers-reduced-motion: reduce)').matches)
        img.animate(
          [
            { transform: 'translateY(4%)', opacity: 0.65 },
            { transform: 'none', opacity: 1 },
          ],
          { duration: 240 },
        );
    }
    const box = pane.querySelector('.tour-focus'),
      item = scene.items[index];
    box.hidden = !item;
    if (!item) return;
    const [x, y, w, h] = item.box;
    Object.assign(box.style, {
      left: (x / scene.width) * 100 + '%',
      top: (y / scene.height) * 100 + '%',
      width: (w / scene.width) * 100 + '%',
      height: (h / scene.height) * 100 + '%',
    });
  }
  function enlarge(start) {
    if (clock.running) clock.pause();
    const frames = state.scenes;
    let current = start;
    const dialog = document.createElement('dialog');
    dialog.className = 'frame-viewer';
    dialog.setAttribute('aria-label', '기존 웹 화면 확대');
    dialog.innerHTML =
      '<div><strong></strong><button aria-label="닫기">' +
      icon('x', 21) +
      '</button></div><img alt=""/><div><button aria-label="이전 화면">' +
      icon('chevron-left', 18) +
      '</button><span></span><button aria-label="다음 화면">' +
      icon('chevron-right', 18) +
      '</button></div>';
    dialog.querySelector('strong').textContent = new URL(state.docA.url).hostname;
    const [close, prev, next] = dialog.querySelectorAll('button');
    function draw() {
      const frame = frames[current],
        img = dialog.querySelector('img');
      img.src = frame.image;
      img.alt = frame.title;
      dialog.querySelector('span').textContent = current + 1 + ' / ' + frames.length;
      prev.disabled = current === 0;
      next.disabled = current === frames.length - 1;
    }
    prev.onclick = () => {
      current--;
      draw();
    };
    next.onclick = () => {
      current++;
      draw();
    };
    close.onclick = () => dialog.close();
    dialog.onkeydown = (e) => {
      if (e.key === 'ArrowLeft') prev.click();
      if (e.key === 'ArrowRight') next.click();
    };
    dialog.onclose = () => dialog.remove();
    draw();
    document.body.append(dialog);
    dialog.showModal();
  }
  function unavailable(left) {
    const pane = left.pane;
    pane.innerHTML = '<div class="no-frame"><span role="status"></span><button>캡처 재시도</button></div>';
    const btn = pane.querySelector('button'),
      msg = pane.querySelector('span');
    msg.textContent = state.captureIssue;
    btn.onclick = async () => {
      msg.textContent = '다시 캡처하고 있습니다…';
      btn.disabled = true;
      try {
        await retryCapture();
      } catch (error) {
        msg.textContent = error.name === 'AbortError' ? '요청을 중단했습니다.' : error.message;
      } finally {
        btn.disabled = false;
      }
    };
  }
  function button(label, glyph) {
    if (running === label) return;
    running = label;
    toggle.innerHTML = icon(glyph, 15) + label;
  }
  function prepare() {
    clock.stop();
    movie?.pause();
    movie = null;
    const clip = walkthroughFor(state, presets);
    phase = -2;
    cue = '';
    const live = state.isLive;
    $('demoTitle').textContent = live ? '내 사이트 분석 결과' : 'AI가 답을 찾는 과정';
    const source = (doc) => {
      const url = new URL(doc.url);
      const page = url.pathname.split('/').filter(Boolean).pop();
      return url.host + (page ? '/' + page : '');
    };
    $('tourLead').textContent = live
      ? source(state.docA) + (state.docB.supplied ? '  ·  ' + source(state.docB) : '')
      : '기존 웹과 AI 최적화 웹을 비교해 보세요.';
    $('tourQuestion').textContent = state.agentA.task.replace(/ 근거와 함께 알려 주세요\.$/, '');
    $('tourTabs').hidden = live;
    for (const item of $('tourTabs').children)
      item.setAttribute('aria-pressed', item.dataset.example === state.presetId);
    $('tourNote').textContent =
      (live
        ? state.scenes?.length
          ? '실제 화면 캡처 ' + state.scenes.length + '장'
          : '텍스트 분석'
        : (clip?.label ?? '예시 · ' + presets.find((p) => p.id === state.presetId)?.name)) +
      (live && ORIGINS[state.questionOrigin] ? '  ·  질문 ' + ORIGINS[state.questionOrigin] : '') +
      '  ·  탐색은 시뮬레이션이며 시간과 토큰은 추정치입니다.';
    $('tourAnswer').textContent = '';
    $('tourTime').style.transform = 'scaleX(0)';
    player.dataset.state = 'idle';
    button('비교 시작', 'play');
    const [left, right] = sides;
    left.el.querySelector('h4').textContent = state.documentOnly ? '원문 문서' : '기존 웹';
    right.el.querySelector('h4').textContent = state.docB.supplied ? '비교 문서' : 'AI 최적화 웹';
    for (const side of sides) {
      side.el.classList.remove('found');
      side.rows = side.hit = null;
      side.value.textContent = '0초';
      side.tokens.textContent = '0 토큰';
      side.status.textContent = '대기 중';
    }
    left.pane.classList.toggle('has-scene', !!state.scenes?.length);
    left.pane.scrollTop = 0;
    right.pane.scrollTop = 0;
    if (state.scenes?.length) {
      left.pane.innerHTML =
        '<img alt=""/><div class="tour-focus" hidden></div><div class="tour-scan"></div><button class="open-frame" aria-label="기존 웹 화면 확대"><i>' +
        icon('expand', 15) +
        '</i></button>';
      const expand = left.pane.querySelector('button');
      paintScene(state.scenes[0], -1);
      if (clip) {
        movie = createWalkthrough(clip, state.scenes[0].image);
        movie.mount(left.pane);
        expand.setAttribute('aria-label', '기존 웹 영상 확대');
      }
      expand.onclick = () => {
        if (!movie?.available) return enlarge(Number(expand.dataset.frame));
        if (clock.running) clock.pause();
        movie.enlarge();
      };
    } else if (state.captureIssue) {
      unavailable(left);
    } else if (live && state.documentOnly) drawDocument(left, state.parsedA, state.agentA);
    else unavailable(left);
    drawDocument(right, state.parsedB, state.agentB);
  }
  function update(ds) {
    movie?.sync(sides[0].pane, ds);
    if (!ds.active) return;
    const done = ds.progress === 1;
    button(
      ds.running ? '일시정지' : done ? '다시 재생' : '계속 재생',
      ds.running ? 'pause' : done ? 'rotate-ccw' : 'play',
    );
    $('tourTime').style.transform = 'scaleX(' + ds.progress + ')';
    const scene = state.scenes?.[ds.sceneIndex],
      key = ds.sceneIndex + '-' + ds.itemIndex;
    if (scene && key !== cue) {
      cue = key;
      paintScene(scene, ds.itemIndex);
    }
    if (scene)
      sides[0].pane.style.setProperty('--scanY', ((ds.aRatio * state.scenes.length) % 1) * 100 + '%');
    const mode = done ? 'done' : ds.running ? 'playing' : 'paused';
    if (player.dataset.state !== mode) player.dataset.state = mode;
    sides.forEach((s, i) => {
      const a = i === 0,
        agent = a ? state.agentA : state.agentB,
        ratio = a ? ds.aRatio : ds.bRatio;
      const amount = a ? state.tokens.primary.aRaw : state.tokens.primary.bRaw;
      const seconds = a ? ds.clockA : ds.clockB;
      s.value.textContent = seconds.toFixed(agent.projectedAgentSec < 1 ? 2 : 1) + '초';
      s.tokens.textContent = format.format(ratio * amount) + ' 토큰';
      if (phase !== ds.step) {
        s.el.classList.toggle('found', ratio === 1);
        s.status.textContent = ratio === 1 ? (agent.evidence.length ? '근거 확인' : '근거 없음') : '탐색 중';
      }
      if (a && scene && !done && scene.captured)
        s.status.textContent = '화면 ' + scene.index + ' / ' + state.scenes.length;
      if (s.rows) {
        const end = s.hit
          ? s.hit.offsetTop - s.pane.clientHeight / 2 + s.hit.clientHeight / 2
          : s.rows.offsetHeight - s.pane.clientHeight;
        s.pane.scrollTop = Math.max(0, end) * ratio;
      }
    });
    if (ds.step !== phase) {
      const a = state.agentA,
        b = state.agentB;
      $('tourAnswer').textContent =
        ds.step === 2
          ? a.answer === b.answer
            ? b.answer
            : a.evidence.length && b.evidence.length
              ? '두 문서에서 답변 근거를 찾았습니다. 상세 분석에서 원문을 대조해 보세요.'
              : !a.evidence.length && !b.evidence.length
                ? a.near?.length || b.near?.length
                  ? '답을 확정할 근거를 찾지 못했습니다. 상세 분석에서 가까운 구절을 확인해 보세요.'
                  : '근거를 찾지 못했습니다. 다른 질문을 입력해 보세요.'
                : '한쪽 문서에서만 답변 근거를 찾았습니다.'
          : ds.step === 1
            ? (state.docB.supplied ? '비교 문서' : 'AI 최적화 웹') +
              ' 탐색을 마쳤습니다. 기존 웹을 읽고 있어요.'
            : ds.step === -1
              ? '기존 웹 탐색을 마쳤습니다. 비교 문서를 읽고 있어요.'
              : '두 문서를 함께 읽고 있습니다.';
      // The original page does not have this information, so say where B got it.
      const outside = ds.step === 2 && b.evidence.find((row) => row.external)?.external;
      if (outside) {
        const link = document.createElement('a');
        Object.assign(link, { href: outside.url, target: '_blank', rel: 'noopener noreferrer' });
        link.textContent = outside.same ? outside.title : hostOf(outside.url);
        $('tourAnswer').replaceChildren(
          outside.same
            ? 'AI 최적화 웹은 같은 사이트의 다른 페이지 정보까지 모아 답했습니다. 출처 '
            : 'AI 최적화 웹의 근거에 기존 웹에 없는 외부 출처 정보가 포함되어 있습니다. 출처 ',
          link,
        );
      }
      phase = ds.step;
    }
  }
  function play() {
    if (clock.active) clock.play();
    else clock.start(state);
  }
  toggle.onclick = () => (clock.running ? clock.pause() : play());
  $('tourDetails').onclick = () => {
    clock.stop();
    inspect();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && clock.running) clock.pause();
  });
  new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting && clock.running) clock.pause();
      if (
        entry.intersectionRatio >= 0.55 &&
        movie &&
        player.dataset.state === 'idle' &&
        !document.hidden &&
        !document.querySelector('dialog[open]') &&
        !matchMedia('(prefers-reduced-motion: reduce)').matches &&
        !navigator.connection?.saveData
      )
        play();
    },
    { threshold: [0, 0.55] },
  ).observe(player);
  return {
    prepare,
    play,
    finish: () => {
      clock.start(state);
      clock.seek(8000);
    },
    stop: () => clock.stop(),
    pause: () => {
      if (clock.running) clock.pause();
    },
  };
}
