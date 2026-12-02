(function () {
  'use strict';

  var player = document.getElementById('player');
  var input = document.getElementById('url');
  var select = document.getElementById('jk');
  var hint = document.getElementById('hint');
  var defaultHint = hint.textContent;

  function message(text, kind) {
    hint.textContent = text;
    hint.className = 'hint' + (kind ? ' ' + kind : '');
  }

  function targetUrl() {
    var address = input.value.trim();
    if (!address) {
      message('请先粘贴视频地址。', 'error');
      input.focus();
      return null;
    }
    if (!/^https?:\/\//i.test(address)) {
      message('地址格式不正确，请以 http:// 或 https:// 开头。', 'error');
      input.focus();
      return null;
    }
    return select.value + address;
  }

  function dihejk() {
    var url = targetUrl();
    if (!url) return;
    player.src = url;
    message('已提交解析，请稍候…', 'success');
  }

  function dihejk2() {
    var url = targetUrl();
    if (!url) return;
    window.open(url, '_blank', 'noopener');
    message('已在新窗口打开解析地址。', 'success');
  }

  document.getElementById('bf').addEventListener('click', dihejk);
  document.getElementById('bf2').addEventListener('click', dihejk2);

  input.addEventListener('keydown', function (event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      dihejk();
    }
  });

  input.addEventListener('input', function () {
    if (!input.value.trim()) message(defaultHint);
  });
})();
