(() => {
  'use strict';

  const preference = matchMedia('(prefers-reduced-motion: no-preference)');
  const forcedColors = matchMedia('(forced-colors: active)');
  if (!Element.prototype.animate || !window.IntersectionObserver) return;

  const select = (selector, root = document) => root.querySelector(selector);
  const selectAll = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const desktop = matchMedia('(min-width: 880px)');
  const easeOut = 'cubic-bezier(.16, 1, .3, 1)';
  const svgNamespace = 'http://www.w3.org/2000/svg';
  const active = new Map();
  const waiting = new Map();
  const outlines = new Map(selectAll('template[data-fold-art]').map(template => [
    template.dataset.foldArt, template.content.firstElementChild
  ]));
  let foldId = 0;

  function canMove() {
    return preference.matches && !forcedColors.matches && !document.hidden;
  }

  function finishActive() {
    for (const stop of active.values()) stop();
  }

  function animateGroup(node, animations, cleanUp = () => {}) {
    const stop = () => {
      if (active.get(node) !== stop) return;
      active.delete(node);
      animations.forEach(animation => animation.cancel());
      cleanUp();
    };
    active.set(node, stop);
    Promise.allSettled(animations.map(animation => animation.finished)).then(stop);
  }

  function appear(node, delay = 0, duration = 330) {
    active.get(node)?.();
    animateGroup(node, [node.animate([
      {opacity: 0},
      {opacity: 1}
    ], {duration, delay, easing: easeOut, fill: 'both'})]);
  }

  function svgElement(tag) {
    return document.createElementNS(svgNamespace, tag);
  }

  function fold(heading, delay) {
    const image = select('img', heading);
    if (!image) return appear(heading, delay);
    if (!image.complete) {
      const started = performance.now();
      image.decode().then(() => {
        const elapsed = performance.now() - started;
        const box = heading.getBoundingClientRect();
        if (canMove() && elapsed < 480 && box.bottom > 0 && box.top < innerHeight
            && !heading.closest('summary')?.matches(':focus-within')) {
          fold(heading, Math.max(0, delay - elapsed));
        }
      }, () => {});
      return;
    }
    const name = new URL(image.currentSrc || image.src).pathname.split('/').pop().replace(/\.svg$/, '');
    const source = outlines.get(name);
    const imageBox = image.getBoundingClientRect();
    if (!source || imageBox.width === 0 || imageBox.height === 0) return appear(heading, delay);

    const box = heading.getBoundingClientRect();
    const layer = document.createElement('span');
    layer.className = 'motion-fold-layer';
    layer.setAttribute('aria-hidden', 'true');
    Object.assign(layer.style, {
      left: `${imageBox.left - box.left}px`, top: `${imageBox.top - box.top}px`,
      width: `${imageBox.width}px`, height: `${imageBox.height}px`
    });

    const artwork = source.cloneNode(true);
    artwork.classList.add('motion-fold-source');
    const prefix = `seminar-fold-${++foldId}-`;
    const paths = Array.from(artwork.children);
    const groups = paths.map((path, index) => {
      const group = svgElement('g');
      group.id = `${prefix}letter-${index}`;
      group.append(path);
      return group;
    });
    artwork.append(...groups);
    layer.append(artwork);
    heading.append(layer);

    const view = artwork.viewBox.baseVal;
    // Measure the transformed outlines in one pass, then write the moving panes.
    const boxes = groups.map(group => group.getBBox());
    const definitions = svgElement('defs');
    definitions.append(...groups);
    artwork.append(definitions);
    const letters = [];
    for (const [index, bounds] of boxes.entries()) {
      if (!bounds.width || !bounds.height) continue;
      const letter = document.createElement('span');
      letter.className = 'motion-letter';
      Object.assign(letter.style, {
        left: `${100 * (bounds.x - view.x) / view.width}%`,
        top: `${100 * (bounds.y - view.y) / view.height}%`,
        width: `${100 * bounds.width / view.width}%`,
        height: `${100 * bounds.height / view.height}%`
      });
      const graphic = svgElement('svg');
      graphic.setAttribute('viewBox', `${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`);
      const outline = svgElement('use');
      outline.setAttribute('href', `#${groups[index].id}`);
      graphic.append(outline);
      letter.append(graphic);
      letters.push(letter);
    }
    if (letters.length === 0) {
      layer.remove();
      return appear(heading, delay);
    }

    layer.append(...letters);
    const hero = heading.id === 'title';
    const duration = hero ? 635 : 510;
    const stagger = (hero ? 390 : 230) / Math.max(letters.length - 1, 1);
    image.classList.add('motion-folding');
    const animations = letters.map((letter, index) => letter.animate([
      {transform: 'perspective(680px) rotateX(-89deg)', opacity: 0, filter: 'brightness(.52)'},
      {transform: 'perspective(680px) rotateX(-46deg)', opacity: .84, filter: 'brightness(.66)', offset: .36},
      {transform: 'perspective(680px) rotateX(0deg)', opacity: 1, filter: 'brightness(1)'}
    ], {duration, delay: delay + index * stagger, easing: easeOut, fill: 'both'}));
    animateGroup(heading, animations, () => {
      image.classList.remove('motion-folding');
      layer.remove();
    });
  }

  function reveal(anchor, instant = false) {
    const entries = waiting.get(anchor);
    if (!entries) return;
    waiting.delete(anchor);
    observer.unobserve(anchor);
    const move = !instant && canMove();
    for (const entry of entries) entry.node.classList.remove('motion-waiting');
    if (!move) return;
    for (const {node, delay, heading} of entries) {
      if (heading) fold(node, delay);
      else appear(node, delay);
    }
  }

  const observer = new IntersectionObserver(notices => {
    for (const notice of notices) {
      if (notice.isIntersecting) reveal(notice.target);
    }
  }, {threshold: 0.12});

  function watch(anchor, entries) {
    if (!anchor) return;
    const existing = entries.filter(({node}) => node);
    if (!existing.length) return;
    existing.forEach(({node}) => node.classList.add('motion-waiting'));
    waiting.set(anchor, existing);
    observer.observe(anchor);
  }

  function watchOne(selector, delay = 0, heading = false) {
    const node = select(selector);
    watch(node, [{node, delay, heading}]);
  }

  function releaseWaiting() {
    for (const anchor of waiting.keys()) reveal(anchor, true);
  }

  function start() {
    const h1 = select('#title');
    watch(h1, [{node: h1, delay: 50, heading: true}]);
    watchOne('.canvas .desktop-caption', 0, true);
    watchOne('.canvas .robot', 180);
    watchOne('.canvas .denis', 180);
    watchOne('.canvas .ivan', 255);
    watchOne('.canvas .label', 220);
    for (const [index, topic] of selectAll('.topic').entries()) {
      const title = select('.topic-title', topic);
      const insideFirstScreen = desktop.matches && title.getBoundingClientRect().top < innerHeight;
      const delay = insideFirstScreen ? 210 + index * 100 : 0;
      watch(title, [
        {node: title, delay, heading: true},
        {node: select('.topic-lead', topic), delay: delay + 185},
        {node: select('.topic-toggle', topic), delay: delay + 210}
      ]);
    }
    watchOne('.parts > .poster-action', 100);
    watchOne('#authors-title', 0, true);
    watchOne('.authors-portrait', 130);
    for (const [index, article] of selectAll('.authors article').entries()) {
      watch(article, [{node: article, delay: 100 + index * 55}]);
    }
    watchOne('#join-title', 0, true);
    watchOne('.participation-facts', 135);
    watchOne('.participation-actions', 155);
    watchOne('.video', 50);

    // Deep links can scroll before the observer's first delivery.
    if (location.hash) releaseWaiting();
  }

  for (const topic of selectAll('.topic')) {
    const points = select('.topic-points', topic);
    const figure = select('.topic-figure', topic);
    topic.addEventListener('toggle', () => {
      active.get(points)?.();
      active.get(figure)?.();
      if (topic.open && canMove()) {
        appear(points, 0, 215);
        appear(figure, 40, 260);
      }
    });
  }

  // Immediate activation takes precedence over a decorative delay.
  document.addEventListener('focusin', event => {
    for (const [anchor, entries] of waiting) {
      if (entries.some(({node}) => node.contains(event.target) || event.target.contains(node))) {
        reveal(anchor, true);
      }
    }
    finishActive();
  });
  addEventListener('hashchange', () => { releaseWaiting(); finishActive(); });
  addEventListener('resize', finishActive);
  addEventListener('pagehide', () => { releaseWaiting(); finishActive(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) finishActive(); });
  for (const media of [preference, forcedColors]) {
    media.addEventListener('change', () => {
      if (!canMove()) { releaseWaiting(); finishActive(); }
    });
  }
  if (canMove()) start();
})();
