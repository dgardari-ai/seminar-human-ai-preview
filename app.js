(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const draft = $('#draft'), result = $('#result'), status = draft.querySelector('[role=status]');
  const form = $('form'), share = $('.share'), copy = $('.copy');
  const title = $('h1').textContent.trim();
  const day = $('#join time').textContent;
  const authors = [...document.querySelectorAll('#authors article h3')]
    .map(heading => heading.textContent.trim()).join(' и ');
  const format = $('#join .where').textContent;
  const url = document.body.dataset.url;
  const invitation = [
    '«' + title + '»', 'Авторский семинар. ' + authors + '.',
    day + '. ' + format + '.'
  ].join('\n\n');
  const signal = () => document.dispatchEvent(new Event('seminar:dialog'));
  const telegram = () => {
    const app = window.Telegram?.WebApp;
    return app?.platform && app.platform !== 'unknown' && app.openTelegramLink &&
      app.isVersionAtLeast?.('6.1') ? app : null;
  };

  function show(title, explanation, text, isLink=false) {
    if (draft.open) return;
    $('#draft-title').textContent=title;
    $('.explanation').textContent=explanation;
    result.value=text;
    result.rows=isLink ? 2 : 5;
    copy.textContent=isLink ? 'Скопировать ссылку' : 'Скопировать текст';
    share.hidden=isLink || !navigator.share;
    status.textContent='';
    draft.showModal();
    draft.scrollTop=0;
    signal();
  }
  $('.close').onclick=()=>draft.close();
  draft.addEventListener('close',()=>{
    result.value='';
    status.textContent='';
    signal();
  });

  // Only the configured invitation URL belongs in a public share.
  // Never send the current WebView URL, Telegram launch parameters or the visitor's draft.
  async function shareInvitation() {
    if (!url) {
      show('Приглашение','Публичной ссылки пока нет. Можно поделиться текстом приглашения.',invitation);
      return;
    }
    const app=telegram();
    if (app) {
      try {
        app.openTelegramLink('https://t.me/share/url?'+new URLSearchParams({url,text:invitation}));
        return;
      } catch { /* Continue with the system share sheet or a copyable link. */ }
    }
    if (navigator.share) {
      try {
        await navigator.share({title,text:invitation,url});
        return;
      } catch (error) {
        if (error.name==='AbortError') return;
      }
    }
    show('Ссылка на семинар','Скопируйте ссылку и отправьте её в удобном мессенджере.',url,true);
  }
  for (const link of document.querySelectorAll('.invite')) {
    link.onclick=event=>{event.preventDefault();shareInvitation();};
  }
  document.addEventListener('click',event=>{
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const link=event.target.closest('a');
    if (!link) return;
    if (link.classList.contains('enroll') && link.hostname==='t.me' && telegram()) {
      try { telegram().openTelegramLink(link.href); event.preventDefault(); }
      catch { /* Ordinary HTTPS navigation remains available. */ }
      return;
    }
    if (!link.getAttribute('href').startsWith('#')) return;
    const target=document.getElementById(link.hash.slice(1));
    if (target) { target.tabIndex=-1; target.focus({preventScroll:true}); }
  });

  // Before an organiser supplies a booking destination, prepare a message only.
  if (form) {
    form.onsubmit=event=>{
      event.preventDefault();
      if (!form.reportValidity()) return;
      const greeting='Хочу участвовать '+form.elements.format.value+' в семинаре «'+title+'» '+day+
        '. Подскажите, пожалуйста, условия участия.';
      show('Сообщение авторам','Для записи отправьте это сообщение авторам самостоятельно.',
        [greeting,$('#question').value.trim()].filter(Boolean).join('\n\n'));
    };
    form.hidden=false;
  }
  copy.onclick=async()=>{
    try {
      await navigator.clipboard.writeText(result.value);
      status.textContent='Скопировано.';
    } catch {
      result.focus();result.select();result.setSelectionRange(0,result.value.length);
      status.textContent='Текст выделен. Выберите «Копировать».';
    }
  };
  share.onclick=async()=>{
    try { await navigator.share({text:result.value}); }
    catch (err) {
      if (err.name!=='AbortError') status.textContent='Скопируйте текст и отправьте его вручную.';
    }
  };
  const video=$('video');
  if (video) {
    const fail=()=>{ $('.video-error').hidden=false; };
    video.addEventListener('error',fail);
    if (video.error) fail();
  }
})();
