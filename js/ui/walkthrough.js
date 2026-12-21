import { clips } from '../data/walkthroughs.js?v=lens6';
import { icon } from './icons.js?v=lens6';

// Never pair a recording with an unrelated URL or a different question.
export function walkthroughFor(state, presets) {
  if (state.isLive || !state.scenes?.length || state.scenes[0].captured) return null;
  const preset = presets.find((p) => p.id === state.presetId);
  return preset && preset.defaultTask === state.agentA.task ? clips[preset.id] : null;
}

function makeVideo(clip, poster) {
  const v = document.createElement('video');
  v.className = 'walkthrough';
  v.setAttribute('aria-label', clip.label);
  v.playsInline = true;
  v.defaultMuted = v.muted = true;
  v.preload = 'auto';
  v.poster = poster;
  for (const ext of ['mp4', 'webm']) {
    const src = document.createElement('source');
    src.type = 'video/' + ext;
    src.src = clip[ext];
    v.append(src);
  }
  return v;
}

// Keep one media element across report redraws. The comparison's clock also
// handles scrubbing, speed changes and browsers that restrict autoplay.
export function createWalkthrough(clip, poster) {
  const video = makeVideo(clip, poster);
  let failed = false,
    pending = false,
    blocked = false,
    target = 0,
    running = false;
  const sources = video.querySelectorAll('source');
  sources[sources.length - 1].onerror = video.onerror = () => {
    failed = true;
    video.remove();
  };
  function seekableAt(player, time) {
    for (let i = 0; i < player.seekable.length; i++) {
      if (player.seekable.start(i) <= time && player.seekable.end(i) >= time) return true;
    }
    return false;
  }
  function align(force = false) {
    if (!video.readyState || failed) return;
    const time = Math.min(video.duration - 0.04, target * video.duration);
    if (!Number.isFinite(time) || time < 0) return;
    // A static host without byte ranges may rewind on any seek, including pause.
    if (!seekableAt(video, time)) {
      if (force && target < 0.02 && video.currentTime > 0.25) video.currentTime = 0;
      return;
    }
    const drift = Math.abs(video.currentTime - time);
    if (drift > (force || !running ? 0.012 : blocked ? 0.085 : 0.24) && (!video.seeking || force || !running))
      video.currentTime = time;
  }
  video.onloadeddata = () => align();
  function pause() {
    running = false;
    video.pause();
  }
  function sync(pane, ds, speed = 1) {
    if (!pane || !ds.active || failed) {
      pause();
      return;
    }
    if (video.parentElement !== pane) pane.append(video);
    const restart = target > ds.progress + 0.01;
    target = ds.progress;
    running = ds.running;
    if (video.playbackRate !== speed) video.playbackRate = speed;
    if (!running) video.pause();
    align(restart);
    if (!running || !video.paused || blocked || pending || (video.ended && target > 0.96)) return;
    pending = true;
    video
      .play()
      .catch((e) => {
        if (e.name !== 'AbortError') blocked = true;
      })
      .finally(() => {
        pending = false;
      });
  }
  function enlarge() {
    const dialog = document.createElement('dialog');
    dialog.className = 'frame-viewer';
    dialog.setAttribute('aria-label', clip.label);
    dialog.innerHTML = '<div><strong></strong><button aria-label="닫기">' + icon('x', 21) + '</button></div>';
    dialog.querySelector('strong').textContent = clip.label;
    dialog.querySelector('button').onclick = () => dialog.close();
    const player = makeVideo(clip, poster);
    player.controls = true;
    player.onloadedmetadata = () => {
      if (target < 0.94 && seekableAt(player, target * player.duration))
        player.currentTime = target * player.duration;
    };
    dialog.append(player);
    dialog.onclose = () => {
      player.pause();
      dialog.remove();
    };
    document.body.append(dialog);
    dialog.showModal();
    player.play().catch(() => {});
  }
  function mount(pane) {
    video.preload = 'none';
    pane.append(video);
  }
  return {
    sync,
    pause,
    enlarge,
    mount,
    get available() {
      return !failed;
    },
  };
}
