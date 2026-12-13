import { createView, environment } from './look.js';

// A capture can be requested while the lazy import for a mount is still in flight.
const plates = new WeakMap();
function plate(mount) {
  if (!mount) throw new Error('The requested 3D mount is unavailable.');
  if (!plates.has(mount)) plates.set(mount, { mount, waiters: [] });
  return plates.get(mount);
}
function named(name) {
  return plate(document.querySelector(`[data-3d="${CSS.escape(name)}"]`));
}

export function view(name, { yaw = 0, push = 0, tags = true } = {}) {
  const c = named(name);
  c.pose = { yaw, push: Math.max(0, Math.min(0.2, push)), tags };
  c.capture = true;
  c.invalidate?.();
}

export async function whenClean(name) {
  // Let the observers deliver a range, program or phase change from this task.
  await Promise.resolve();
  const c = named(name);
  if (c.refine === false) throw new Error('Full soft-light sampling is unavailable.');
  if (c.view && (!c.allocated || c.w !== c.mount.clientWidth || c.h !== c.mount.clientHeight)) c.invalidate();
  if (!c.pending && c.view?.light.clean && c.mount.hasAttribute('data-clean')) return;
  return new Promise((resolve, reject) => {
    c.waiters.push({ resolve, reject });
    c.scheduleSamples?.();
  });
}

function finish(c, error) {
  c.capture = false;
  for (const waiter of c.waiters.splice(0)) {
    if (error) waiter.reject(error);
    else waiter.resolve();
  }
}

export function createStage(THREE) {
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  const supports = name => renderer.extensions.has(name);
  if (!supports('EXT_color_buffer_float') && !supports('EXT_color_buffer_half_float')) {
    renderer.dispose();
    throw new Error('Floating point render targets are unavailable.');
  }
  // createLight accumulates its longer exposure into a full float target.
  const refine = supports('EXT_color_buffer_float') && supports('EXT_float_blend') && supports('OES_texture_float_linear');
  const env = environment(renderer);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => reduced.matches || document.documentElement.classList.contains('still');
  const idle = window.requestIdleCallback?.bind(window) ?? (fn => setTimeout(fn, 48));
  const components = new Map();
  let frame = 0, sampling = false, next = 0;

  function dirty(c) {
    c.mount.removeAttribute('data-clean');
    c.pending = true;
    if (c.visible && !document.hidden && !frame) frame = requestAnimationFrame(draw);
  }

  function fallback(c, error) {
    finish(c, error);
    components.delete(c.mount);
    visible.unobserve(c.mount);
    resize.unobserve(c.mount);
    clearTimeout(c.timer);
    c.observers.forEach(o => o.disconnect());
    c.view?.release();
    c.view?.clear();
    const refit = c.label && c.mount.hasAttribute('data-live');
    for (const el of c.flat) {
      el.classList.remove('sr-only');
      if (el.id === 'times') el.hidden = false;
    }
    c.mount.remove();
    // A resize or a mark during the 3D view can leave the hidden chart at zero
    // pixels. Reuse the page's layout handler if the context was lost later.
    if (refit) window.dispatchEvent(new Event('resize'));
    console.warn('The page will use the flat drawing.', error);
  }

  function render(c, now, sample) {
    const { mount, canvas, view } = c;
    const { camera, light } = view;
    const w = mount.clientWidth, h = mount.clientHeight;
    if (!w || !h || !c.ready()) return;
    const ratio = Math.min(devicePixelRatio || 1, innerWidth < 721 ? 1.5 : 2);
    const width = Math.round(w * ratio), height = Math.round(h * ratio);
    const layout = !c.sync || c.w !== w || c.h !== h;
    if (layout) {
      c.sync = c.build(view.build(w, h));
      c.w = w;
      c.h = h;
    }
    // Measure the default label layout before applying a film camera.
    if (c.pose && (layout || c.applied !== c.pose)) view.pose(c.pose);
    c.applied = c.pose;
    if (!c.allocated || canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      light.resize(width, height);
      c.allocated = true;
      sample = false;
    }
    if (renderer.domElement.width !== width || renderer.domElement.height !== height) {
      renderer.setSize(width, height, false);
    }
    const shift = (x, y) => camera.setViewOffset(width, height, x, y, width, height);
    if (sample && !layout) {
      light.still(camera, shift);
    } else {
      const paused = still();
      const again = c.sync(now, paused || layout || c.jump);
      c.jump = false;
      const samples = paused || !refine ? 6 : 2;
      if (light.samples !== samples) light.samples = samples;
      light.moving(camera, shift);
      if (again && !paused) dirty(c);
    }
    camera.clearViewOffset();
    c.context.drawImage(renderer.domElement, 0, 0);
    if (!mount.hasAttribute('data-live')) {
      for (const el of c.flat) {
        if (el.id === 'times') el.hidden = true;
        else el.classList.add('sr-only');
      }
      mount.setAttribute('data-live', '');
    }
    if (!c.pending && light.clean) {
      mount.setAttribute('data-clean', '');
      finish(c);
    }
  }

  // One still() call adds four samples. Share idle slots between visible scenes
  // and let a pending state change supersede an unfinished exposure.
  function scheduleSamples() {
    if (!refine || sampling || document.hidden) return;
    // A film request can finish one exposure with the page motion paused.
    const waiting = () => {
      const paused = still();
      return [...components.values()].filter(c =>
        c.visible && c.allocated && !c.pending && !c.view.light.clean &&
        (!paused || c.capture || c.waiters.length));
    };
    if (!waiting().length) return;
    sampling = true;
    idle(() => {
      sampling = false;
      if (document.hidden) return;
      const list = waiting();
      if (!list.length) return;
      const c = list[next++ % list.length];
      try { render(c, performance.now(), true); }
      catch (error) { fallback(c, error); }
      scheduleSamples();
    });
  }
  function draw(now) {
    frame = 0;
    if (document.hidden) return;
    for (const c of components.values()) {
      if (!c.visible || !c.pending) continue;
      c.pending = false;
      try { render(c, now, false); }
      catch (error) { fallback(c, error); }
    }
    scheduleSamples();
  }

  // The import margin is for fetching modules. Use the actual viewport for drawing.
  const visible = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const c = components.get(entry.target);
      if (!c) continue;
      c.visible = entry.isIntersecting;
      clearTimeout(c.timer);
      if (c.visible) {
        if (c.pending) dirty(c);
        else scheduleSamples();
      } else {
        if (c.pending) c.jump = true;
        c.timer = setTimeout(() => {
          if (!c.allocated) return;
          c.view.release();
          c.allocated = false;
          if (c.capture || c.waiters.length) dirty(c);
        }, 30000);
      }
    }
  });
  const resize = new ResizeObserver(entries => {
    for (const { target } of entries) {
      const c = components.get(target);
      if (c && (c.w !== target.clientWidth || c.h !== target.clientHeight)) dirty(c);
    }
  });
  function resume() {
    for (const c of components.values()) {
      if (c.pending && (document.hidden || still())) c.jump = true;
      if (c.pending) dirty(c);
    }
    scheduleSamples();
  }
  document.addEventListener('visibilitychange', resume);
  reduced.addEventListener('change', resume);
  new MutationObserver(resume).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  renderer.domElement.addEventListener('webglcontextlost', () => {
    for (const c of components.values()) fallback(c, 'WebGL context lost');
  });

  function attach(mount, connect) {
    const c = plate(mount);
    if (renderer.getContext().isContextLost()) {
      finish(c, new Error('WebGL context lost.'));
      return mount.remove();
    }
    const canvas = document.createElement('canvas'), layer = document.createElement('div');
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      finish(c, new Error('Canvas is unavailable.'));
      return mount.remove();
    }
    layer.className = 'labels-3d';
    layer.setAttribute('aria-hidden', 'true');
    const invalidate = () => {
      if (!c.visible || document.hidden || still()) c.jump = true;
      dirty(c);
    };
    Object.assign(c, { canvas, context, observers: [], flat: [], ready: () => true, jump: true,
      refine, invalidate, scheduleSamples });
    if (!refine && c.waiters.length) finish(c, new Error('Full soft-light sampling is unavailable.'));
    const rebuild = () => { c.sync = null; dirty(c); };
    function watch(el, options, callback = invalidate) {
      const observer = new MutationObserver(callback);
      observer.observe(el, options);
      c.observers.push(observer);
    }
    try {
      Object.assign(c, connect({ mount, watch, dirty: invalidate, rebuild }));
      if (c.label) {
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', c.label);
      } else canvas.setAttribute('aria-hidden', 'true');
      mount.append(canvas, layer);
      c.view = createView(renderer, env, layer, c.light);
      components.set(mount, c);
      resize.observe(mount);
      visible.observe(mount);
      dirty(c);
    } catch (error) { fallback(c, error); }
  }
  return { attach, dirty };
}
