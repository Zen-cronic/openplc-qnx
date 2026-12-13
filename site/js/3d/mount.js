// Keep the renderer and all of its dependencies out of the initial module graph.
function start() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.querySelectorAll('[data-3d="line"], [data-3d="bench"]').forEach(mount => mount.remove());
  }
  const mounts = document.querySelectorAll('[data-3d]');
  if (!window.IntersectionObserver || !window.ResizeObserver) {
    mounts.forEach(mount => mount.remove());
    return;
  }
  let shared;
  const near = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      near.unobserve(target);
      shared ??= Promise.all([import('three'), import('./stage.js'), document.fonts.ready])
        .then(([THREE, { createStage }]) => createStage(THREE))
        .catch(error => {
          near.disconnect();
          mounts.forEach(mount => mount.remove());
          console.warn('The page will use the flat drawings.', error);
        });
      Promise.all([shared, import(`./${target.dataset['3d']}3d.js`)]).then(([stage, component]) => {
        stage?.attach(target, component.connect);
      }).catch(error => {
        target.remove();
        console.warn('The page will use the flat drawing.', error);
      });
    }
  }, { rootMargin: '300px' });
  mounts.forEach(mount => near.observe(mount));
}

if (document.readyState === 'complete') start();
else addEventListener('load', start, { once: true });
