// Only request the bundled Telegram SDK for a Mini App launch. No identity or permissions.
(() => {
  function attach() {
    const app = window.Telegram?.WebApp;
    if (!app || !app.platform || app.platform === 'unknown') return;
    const root = document.documentElement;
    const optional = fn => { try { fn(); } catch { /* Older clients retain the web UI. */ } };
    const insets = () => {
      for (const edge of ['top','right','bottom','left']) {
        const size = [app.safeAreaInset,app.contentSafeAreaInset]
          .reduce((n,area) => n + Math.max(0,Number(area?.[edge]) || 0),0);
        root.style.setProperty('--safe-'+edge, size+'px');
      }
    };
    insets();
    for (const name of ['safeAreaChanged','contentSafeAreaChanged','viewportChanged'])
      optional(() => app.onEvent(name,insets));
    optional(() => app.ready());
    optional(() => app.expand());
    for (const [version,method] of [['6.1','setBackgroundColor'],['6.9','setHeaderColor'],['7.10','setBottomBarColor']])
      optional(() => { if (app.isVersionAtLeast(version)) app[method]('#ffffff'); });
    if (app.BackButton && app.isVersionAtLeast?.('6.1')) {
      const back = app.BackButton;
      const active = () => document.querySelector('dialog[open]');
      optional(() => back.onClick(() => active()?.close()));
      document.addEventListener('seminar:dialog',() => optional(() => active() ? back.show() : back.hide()));
    }
  }
  if (window.Telegram?.WebApp) attach();
  else if (new URLSearchParams(location.hash.slice(1)).has('tgWebAppVersion')) {
    const script = document.createElement('script');
    script.src = 'telegram-web-app.js';
    script.onload = attach;
    document.head.append(script);
  }
})();
