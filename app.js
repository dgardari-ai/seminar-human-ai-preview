(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const draft = $('#draft'), result = $('#result'), status = draft.querySelector('[role=status]');
  const compose = $('#compose'), form = compose.querySelector('form');
  const format = form.querySelector('fieldset'), question = $('#question');
  const share = draft.querySelector('.share'), copy = draft.querySelector('.copy');
  const title = $('h1').textContent.trim();
  const day = $('#join time').dataset.longDate;
  const authors = [...document.querySelectorAll('#authors article h3')]
    .map(heading => heading.textContent.trim()).join(' и ');
  const url = document.body.dataset.url;
  const invitation = [
    '«' + title + '»', 'Авторский семинар. ' + authors + '.',
    day + '. Очно и онлайн.'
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
  for (const dialog of [compose, draft]) {
    dialog.querySelector('.close').onclick=()=>dialog.close();
    dialog.addEventListener('close',signal);
  }
  draft.addEventListener('close',()=>{
    result.value='';
    status.textContent='';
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

  for (const action of document.querySelectorAll('[data-compose]')) {
    action.onclick=()=>{
      const questionOnly = action.dataset.compose==='question';
      $('#compose-title').textContent=questionOnly ? 'Задать вопрос' : 'Записаться';
      format.hidden=questionOnly;
      format.disabled=questionOnly;
      question.required=questionOnly;
      question.setCustomValidity('');
      $('.optional-question').hidden=questionOnly;
      compose.showModal();
      if (questionOnly) question.focus();
      signal();
    };
    action.hidden=false;
  }
  question.oninput=()=>question.setCustomValidity('');
  form.onsubmit=event=>{
    event.preventDefault();
    const note=question.value.trim();
    if (question.required && !note) question.setCustomValidity('Введите вопрос.');
    if (!form.reportValidity()) return;
    const greeting=question.required
      ? 'Вопрос о семинаре «'+title+'» '+day+'.'
      : 'Хочу участвовать '+form.elements.format.value+' в семинаре «'+title+'» '+day+
        '. Подскажите, пожалуйста, как записаться.';
    compose.close();
    show('Сообщение авторам','Скопируйте сообщение и отправьте его авторам.',
      [greeting,note].filter(Boolean).join('\n\n'));
  };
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
