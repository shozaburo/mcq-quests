/* Shared navigation for the AI school quest site. No member API or writes. */
(function () {
  'use strict';
  if (document.getElementById('school-footer')) return;
  /* T0092 案3：script.google.com を直接開かせない（/u/N/ 対策）。re-gi.jp/my/ が枠で開く。 */
  var mypage = 'https://re-gi.jp/my/';
  var nav = document.createElement('nav');
  nav.id = 'school-footer';
  nav.setAttribute('aria-label', 'みんなのAI実践塾のページ切り替え');
  var style = document.createElement('style');
  style.textContent = '#school-footer{position:fixed;left:0;right:0;bottom:0;z-index:40;display:flex;background:rgba(255,255,255,.97);border-top:1px solid #e8e2f2;box-shadow:0 -2px 12px #1b104012;padding-bottom:env(safe-area-inset-bottom);backdrop-filter:blur(8px);font-family:"Yu Gothic",sans-serif}'
    + '#school-footer a{flex:1;min-width:0;min-height:52px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:9px 2px 8px;text-decoration:none;color:#8b82a0;font-size:11px;font-weight:700;line-height:1.3;border-top:2.5px solid transparent;box-sizing:border-box}'
    + '#school-footer .ti{font-size:21px;line-height:1}#school-footer a[aria-current=page]{color:#5e35b1;border-top-color:#f5a623;background:#faf7ff}'
    + '#school-footer a:focus-visible{outline:3px solid #937323;outline-offset:-4px}'
    + '@media(min-width:620px){#school-footer{max-width:560px;margin:auto;border-radius:18px 18px 0 0;border:1px solid #e8e2f2;border-bottom:0}}'
    + '@media(max-width:720px){#action .btn-primary{bottom:calc(var(--school-footer-height,64px) + 10px + env(safe-area-inset-bottom,0px))!important}}'
    + '@media print{#school-footer{display:none}}';
  document.head.appendChild(style);
  var originalPadding = parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
  document.body.appendChild(nav);
  function token() {
    var tk = new URLSearchParams(location.search).get('token') || '';
    if (!tk) { try { tk = localStorage.getItem('mcq_member_token') || ''; } catch (e) {} }
    return tk;
  }
  function draw() {
    var tk = token(), q = tk ? '?t=' + encodeURIComponent(tk) : '';
    var links = [
      ['⚔️', 'クエスト', '/mcq-site/?start=1' + (tk ? '&token=' + encodeURIComponent(tk) : '')],
      ['🦊', 'マイページ', mypage + q],
      ['💌', 'サンクス', mypage + (q ? q + '&' : '?') + 'section=members'],
      ['💬', 'ヘルプ', 'https://chat.google.com/app/home']
    ];
    nav.replaceChildren();
    links.forEach(function (item, i) {
      var a = document.createElement('a'), icon = document.createElement('span'), label = document.createElement('span');
      a.href = item[2];
      if (i === 0) a.setAttribute('aria-current', 'page');
      if (i === 3) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
      icon.className = 'ti'; icon.setAttribute('aria-hidden', 'true'); icon.textContent = item[0];
      label.textContent = item[1]; a.append(icon, label); nav.appendChild(a);
    });
    reserve();
  }
  function reserve() {
    var height = Math.ceil(nav.getBoundingClientRect().height);
    document.documentElement.style.setProperty('--school-footer-height', height + 'px');
    document.body.style.paddingBottom = (originalPadding + height + 16) + 'px';
  }
  window.addEventListener('resize', reserve);
  window.addEventListener('storage', draw);
  window.addEventListener('focus', draw);
  draw();
})();
