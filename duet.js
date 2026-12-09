(() => {
  'use strict';

  const poster = document.querySelector('.canvas');
  if (!poster || !window.IntersectionObserver) return;

  const desktop = matchMedia('(min-width: 880px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const spriteFolder = new URL('art/cover-motion/', document.currentScript.src);
  const scenes = [
    {name: 'denis', label: 'Перелистнуть страницу', width: 306, height: 660},
    {name: 'ivan', label: 'Повторить жест Вани', width: 437, height: 676},
    {name: 'robot', label: 'Подпрыгнуть с агентом', width: 224, height: 295, baseWidth: 224, baseHeight: 251,
      left: 0, top: 44, columns: 5, frames: 21, duration: 820}
  ];
  const margin = 9;
  const columns = 6;
  const frames = 37;
  const duration = 1480;
  const [denis, ivan, robot] = scenes.map(art => {
    const image = poster.querySelector(`img.${art.name}`);
    if (!image) return null;
    const layer = document.createElement('canvas');
    layer.className = 'cover-action-frame';
    layer.dataset.actor = art.name;
    layer.hidden = true;
    layer.setAttribute('aria-hidden', 'true');
    const button = document.createElement('button');
    button.className = 'cover-action-hit';
    button.type = 'button';
    button.setAttribute('aria-label', art.label);
    return {image, art, layer, button, context: layer.getContext('2d'), atlas: null, loading: null, tick: 0, request: 0};
  });
  const people = [denis, ivan];
  if (people.some(actor => !actor?.context)) return;
  const actors = [...people];

  let showTimer = 0;
  let responseTimer = 0;
  let shown = Boolean(location.hash);
  let visible = false;

  function place(node, left, top, width, height) {
    Object.assign(node.style, {left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px`});
  }

  function layout() {
    const parent = poster.getBoundingClientRect();
    const boxes = actors.map(actor => actor.image.getBoundingClientRect());
    const split = (boxes[0].right + boxes[1].left) / 2;
    for (const [index, actor] of actors.entries()) {
      const box = boxes[index];
      const sx = box.width / (actor.art.baseWidth ?? actor.image.naturalWidth);
      const sy = box.height / (actor.art.baseHeight ?? actor.image.naturalHeight);
      place(actor.layer, box.left - parent.left - (actor.art.left ?? margin) * sx,
        box.top - parent.top - (actor.art.top ?? margin) * sy,
        actor.art.width * sx, actor.art.height * sy);
      actor.layer.style.transform = getComputedStyle(actor.image).transform;
      if (actor === robot) {
        place(actor.button, box.left - parent.left + box.width * .15,
          box.top - parent.top + box.height * .03, box.width * .73, box.height * .94);
      } else {
        const x = index ? split : box.left;
        place(actor.button, x - parent.left, box.top - parent.top, (index ? box.right : split) - x, box.height);
      }
    }
  }

  function load(actor, priority = 'low') {
    if (!actor.loading) {
      const atlas = new Image();
      atlas.fetchPriority = priority;
      atlas.src = new URL(`${actor.art.name}-action.webp?v=3`, spriteFolder).href;
      actor.loading = atlas.decode().then(() => {
        const rowWidth = actor.art.columns ?? columns;
        const rowCount = Math.ceil((actor.art.frames ?? frames) / rowWidth);
        // The atlas can have a smaller raster than the logical poster layout.
        actor.layer.width = atlas.naturalWidth / rowWidth;
        actor.layer.height = atlas.naturalHeight / rowCount;
        actor.atlas = atlas;
      }, () => { actor.loading = null; });
    }
    return actor.loading;
  }

  function restore(actor) {
    actor.request++;
    cancelAnimationFrame(actor.tick);
    actor.tick = 0;
    actor.layer.hidden = true;
    actor.image.classList.remove('cover-acting-original');
  }

  function draw(actor, index) {
    const {context, atlas, art, layer: {width, height}} = actor;
    context.clearRect(0, 0, width, height);
    const rowWidth = art.columns ?? columns;
    context.drawImage(atlas, (index % rowWidth) * width, Math.floor(index / rowWidth) * height, width, height,
      0, 0, width, height);
  }

  function act(actor) {
    if (!actor.atlas || reduced.matches || document.hidden || actor.tick) return;
    draw(actor, 0);
    actor.layer.hidden = false;
    actor.image.classList.add('cover-acting-original');
    const started = performance.now();
    const runningTime = actor.art.duration ?? duration;
    const frameCount = actor.art.frames ?? frames;
    let last = 0;
    function tick(now) {
      const elapsed = Math.max(0, now - started);
      if (elapsed >= runningTime) return restore(actor);
      const index = Math.floor(elapsed / runningTime * (frameCount - 1));
      if (index !== last) { draw(actor, index); last = index; }
      actor.tick = requestAnimationFrame(tick);
    }
    actor.tick = requestAnimationFrame(tick);
  }

  function stopGreeting() {
    clearTimeout(showTimer);
    showTimer = 0;
  }

  function stopTimers() {
    stopGreeting();
    clearTimeout(responseTimer);
  }

  function rest() {
    stopTimers();
    actors.forEach(restore);
  }

  async function activate(actor, hovered = false) {
    if (reduced.matches || document.hidden || actor.tick) return;
    stopTimers();
    shown = true;
    const request = ++actor.request;
    await load(actor, 'high');
    if (actor.request !== request || (hovered && !actor.button.matches(':hover'))) return;
    act(actor);
  }

  function canGreet() {
    return visible && !shown && !desktop.matches && !document.hidden && !reduced.matches;
  }

  async function greet() {
    if (!canGreet()) return;
    const timer = showTimer;
    await Promise.all(people.map(actor => load(actor)));
    if (showTimer !== timer || !canGreet()) return;
    shown = true;
    act(denis);
    responseTimer = setTimeout(() => act(ivan), 560);
  }

  function scheduleGreeting() {
    stopGreeting();
    if (!canGreet()) return;
    people.forEach(actor => load(actor));
    showTimer = setTimeout(greet, 1650);
  }

  function connect(actor) {
    actor.button.addEventListener('pointerenter', event => {
      if (desktop.matches && event.pointerType === 'mouse') activate(actor, true);
    });
    actor.button.addEventListener('click', () => activate(actor));
  }

  Promise.all(people.map(actor => actor.image.decode())).then(() => {
    for (const actor of actors) actor.image.after(actor.layer);
    actors[1].layer.after(...actors.map(actor => actor.button));
    layout();
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= .4;
      if (!entry.isIntersecting) rest();
      else scheduleGreeting();
    }, {threshold:[0,.4]});
    observer.observe(actors[1].image);
    people.forEach(connect);
    if (robot?.context) robot.image.decode().then(() => {
      actors.push(robot);
      robot.image.after(robot.layer);
      ivan.button.after(robot.button);
      connect(robot);
      layout();
    }, () => { /* The other characters stay available without the optional figure. */ });
    desktop.addEventListener('change', () => {stopTimers(); scheduleGreeting();});
    addEventListener('resize', layout);
    addEventListener('pagehide', rest);
    reduced.addEventListener('change', () => {rest(); scheduleGreeting();});
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) rest();
      else scheduleGreeting();
    });
  }).catch(() => { /* The original poster remains visible if its images cannot be decoded. */ });
})();
