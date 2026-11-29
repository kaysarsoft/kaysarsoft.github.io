
(function () {
  'use strict';

  // 远程书签脚本：更新该文件即可让所有已拖入的书签生效
  var REMOTE_JS = 'https://cdn.jsdmirror.com/gh/kaysarsoft/kaysarsoft.github.io@master/zhzxx/smartedu-remote.js';
  var bmHref = 'javascript:(function(){var s=document.createElement("script");s.src="' + REMOTE_JS + '";s.onerror=function(){alert("远程脚本加载失败，请稍后重试");};document.body.appendChild(s);})()';
  document.getElementById('bmLink').href = bmHref;

  function toast(msg) {
    var d = document.createElement('div');
    d.textContent = msg;
    d.style.cssText = 'position:fixed;top:20px;right:20px;background:#2563eb;color:#fff;padding:10px 18px;border-radius:8px;z-index:9999;font-size:14px;box-shadow:0 4px 14px rgba(0,0,0,.18)';
    document.body.appendChild(d);
    setTimeout(function () { d.remove(); }, 1800);
  }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    var ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    ta.remove();
    return Promise.resolve();
  }
  document.getElementById('copyBm').addEventListener('click', function () {
    copyText(bmHref).then(function () { toast('书签代码已复制'); });
  });
})();
