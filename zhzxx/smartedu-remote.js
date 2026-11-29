/* 智慧中小学教材下载 - 远程脚本
   放在你的服务器（如 https://kaysar.top/smartedu-remote.js），更新此文件即可让所有书签生效 */
(function(){
"use strict";
function bookmarkletMain() {
    var old = document.getElementById('__smartedu_panel');
    if (old) { old.remove(); return; }

    var HOSTS = ['s-file-2', 's-file-1', 's-file-3', 's-file'];
    var RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    async function fetchMetaBm(id) {
      var lastErr = null;
      for (var h = 0; h < HOSTS.length; h++) {
        try {
          var r = await fetch('https://' + HOSTS[h] + '.ykt.cbern.com.cn/zxx/ndrv2/resources/tch_material/details/' + id + '.json', { cache: 'no-store' });
          if (!r.ok) { lastErr = new Error('HTTP ' + r.status); continue; }
          return await r.json();
        } catch (e) { lastErr = e; }
      }
      throw lastErr || new Error('接口连接失败');
    }

    function tokenList() {
      var out = [];
      var keys = Object.keys(localStorage).filter(function (k) { return /ND_UC_AUTH|nd_uc_auth/i.test(k); });
      keys.forEach(function (k) {
        try {
          var o = JSON.parse(localStorage.getItem(k));
          var v = o && o.value ? o.value : o;
          var p = v;
          if (typeof v === 'string') { try { p = JSON.parse(v); } catch (e) {} }
          if (p && typeof p === 'object') {
            ['access_token', 'accessToken', 'mac_id', 'macId', 'MAC_id'].forEach(function (f) {
              if (typeof p[f] === 'string' && p[f]) {
                out.push({ key: k, field: f, value: p[f], exp: p.expires_at || p.expiresAt || p.expiry || p.exp || 0 });
              }
            });
          }
        } catch (e) {}
      });
      var seen = {}, uniq = [];
      out.forEach(function (x) { if (!seen[x.value]) { seen[x.value] = 1; uniq.push(x); } });
      return uniq;
    }
    function getToken() {
      var list = tokenList();
      var best = null;
      list.forEach(function (x) { if (!best || x.exp > best.exp) best = x; });
      return best ? best.value : '';
    }
    function currentId() {
      try {
        var id = new URLSearchParams(location.search).get('contentId');
        return id && RE.test(id) ? id : '';
      } catch (e) { return ''; }
    }
    function buildPdfInfo(data) {
      var items = data && data.ti_items;
      var s = Array.isArray(items) && items.find(function (i) { return i.ti_file_flag === 'source'; });
      if (!s || !Array.isArray(s.ti_storages)) throw new Error('未找到有效的教材存储信息');
      var parts = [];
      s.ti_storages.forEach(function (st) {
        String(st).split('`').forEach(function (p) {
          var t = p.replace(/\s+/g, ' ').trim();
          if (t) parts.push(t);
        });
      });
      var cur = '', cands = [];
      parts.forEach(function (p) {
        if (/^https?:\/\//i.test(p)) { if (cur) cands.push(cur); cur = p; }
        else { cur += p; }
      });
      if (cur) cands.push(cur);
      var pdf = cands.find(function (u) { return u.toLowerCase().endsWith('.pdf'); });
      if (!pdf) throw new Error('未找到 PDF 下载链接');
      return { name: s.ti_file_name || '教材.pdf', url: pdf };
    }
    function esc(s) {
      return String(s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    }

    var token = getToken();
    var cid = currentId();
    var box = document.createElement('div');
    box.id = '__smartedu_panel';
    box.innerHTML =
      '<div id="__sp_head" class="__sp-head">' +
        '<span class="__sp-title"><span class="__sp-logo">📚</span>教材下载助手</span>' +
        '<span id="__sp_close" class="__sp-close" title="关闭">×</span>' +
      '</div>' +
      '<div class="__sp-body">' +
        '<div class="__sp-status">' +
          '<span class="__sp-tag">Token</span>' +
          (token ? '<span class="__sp-state ok">✓ 已自动获取</span><button id="__sp_copytoken" class="__sp-copy" type="button">复制</button>' : '<span class="__sp-state bad">未获取到，请登录并刷新</span>') +
        '</div>' +
        '<div class="__sp-meta">contentId：' + (cid ? '<code>' + esc(cid) + '</code>' : '<span class="__sp-warn">未识别到</span>') + '</div>' +
        '<label class="__sp-label" for="__sp_id">contentId（可修改）</label>' +
        '<input id="__sp_id" class="__sp-input" value="' + esc(cid) + '" placeholder="粘贴 contentId" spellcheck="false">' +
        '<button id="__sp_dl" class="__sp-btn __sp-primary" type="button">开始下载</button>' +
        '<button id="__sp_verify" class="__sp-btn __sp-ghost" type="button">验证 Token 是否有效</button>' +
        '<div id="__sp_msg" class="__sp-msg"></div>' +
        '<div class="__sp-foot">by 夜狼 · <a href="https://kaysar.top" target="_blank" rel="noopener">kaysar.top</a></div>' +
      '</div>';

    var css = [
      '#__smartedu_panel{position:fixed;top:20px;right:20px;width:340px;max-width:calc(100vw - 32px);box-sizing:border-box;background:rgba(255,255,255,.98);backdrop-filter:blur(14px);border:1px solid rgba(226,232,240,.9);border-radius:16px;box-shadow:0 18px 50px rgba(15,23,42,.2),0 2px 8px rgba(15,23,42,.06);z-index:2147483647;font-family:-apple-system,BlinkMacSystemFont,"Microsoft YaHei",sans-serif;color:#1f2937;font-size:13px;line-height:1.55;overflow:hidden;animation:__spIn .28s ease both;}',
      '@keyframes __spIn{from{opacity:0;transform:translateY(-8px) scale(.98)}to{opacity:1;transform:none}}',
      '#__smartedu_panel *{box-sizing:border-box;}',
      '#__smartedu_panel .__sp-head{padding:13px 16px;background:linear-gradient(135deg,#2563eb,#4f46e5);color:#fff;font-weight:700;cursor:move;display:flex;justify-content:space-between;align-items:center;letter-spacing:.3px;}',
      '#__smartedu_panel .__sp-title{display:flex;align-items:center;gap:8px;font-size:14px;}',
      '#__smartedu_panel .__sp-logo{font-size:15px;}',
      '#__smartedu_panel .__sp-close{cursor:pointer;font-size:22px;line-height:1;opacity:.8;transition:opacity .2s,transform .2s;}',
      '#__smartedu_panel .__sp-close:hover{opacity:1;transform:rotate(90deg);}',
      '#__smartedu_panel .__sp-body{padding:16px;}',
      '#__smartedu_panel .__sp-status{display:flex;align-items:center;gap:8px;padding:9px 11px;background:#f8fafc;border:1px solid #eef2f7;border-radius:10px;margin-bottom:10px;}',
      '#__smartedu_panel .__sp-tag{font-size:12px;color:#64748b;flex-shrink:0;}',
      '#__smartedu_panel .__sp-state{font-size:12px;font-weight:700;}',
      '#__smartedu_panel .__sp-state.ok{color:#059669;}',
      '#__smartedu_panel .__sp-state.bad{color:#dc2626;}',
      '#__smartedu_panel .__sp-copy{margin-left:auto;background:#fff;border:1px solid #dbe3ef;border-radius:6px;padding:3px 9px;font-size:11px;cursor:pointer;color:#475569;transition:.2s;}',
      '#__smartedu_panel .__sp-copy:hover{border-color:#2563eb;color:#2563eb;}',
      '#__smartedu_panel .__sp-meta{font-size:11.5px;color:#94a3b8;margin-bottom:12px;word-break:break-all;}',
      '#__smartedu_panel .__sp-meta code{color:#475569;font-family:Consolas,Monaco,monospace;background:#f1f5f9;padding:1px 5px;border-radius:4px;}',
      '#__smartedu_panel .__sp-warn{color:#d97706;}',
      '#__smartedu_panel .__sp-label{display:block;font-size:12px;font-weight:700;margin-bottom:6px;color:#334155;}',
      '#__smartedu_panel .__sp-input{width:100%;border:1px solid #dbe3ef;border-radius:9px;padding:10px 11px;font-size:12px;font-family:Consolas,Monaco,monospace;outline:none;background:#fff;color:#1f2937;transition:border-color .2s,box-shadow .2s;}',
      '#__smartedu_panel .__sp-input:focus{border-color:#2563eb;box-shadow:0 0 0 3px rgba(37,99,235,.12);}',
      '#__smartedu_panel .__sp-btn{width:100%;border-radius:10px;padding:11px 12px;font-size:13.5px;font-weight:700;cursor:pointer;transition:transform .18s,box-shadow .18s,background .18s,border-color .18s;}',
      '#__smartedu_panel .__sp-btn:hover{transform:translateY(-1px);}',
      '#__smartedu_panel .__sp-btn:active{transform:translateY(0);}',
      '#__smartedu_panel .__sp-btn:disabled{opacity:.6;cursor:not-allowed;transform:none;}',
      '#__smartedu_panel .__sp-primary{margin-top:12px;background:linear-gradient(135deg,#2563eb,#4f46e5);color:#fff;border:none;box-shadow:0 6px 16px rgba(37,99,235,.28);}',
      '#__smartedu_panel .__sp-primary:hover{box-shadow:0 9px 22px rgba(37,99,235,.34);}',
      '#__smartedu_panel .__sp-ghost{margin-top:8px;background:#f1f5f9;color:#1e40af;border:1px solid #e2e8f0;font-size:12px;padding:9px;}',
      '#__smartedu_panel .__sp-ghost:hover{background:#e8eef7;border-color:#cbd5e1;}',
      '#__smartedu_panel .__sp-msg{margin-top:12px;min-height:18px;padding:9px 11px;border-radius:9px;background:#f8fafc;font-size:12px;color:#64748b;word-break:break-all;}',
      '#__smartedu_panel .__sp-foot{margin-top:12px;padding-top:10px;border-top:1px solid #eef2f7;text-align:center;font-size:11px;color:#94a3b8;}',
      '#__smartedu_panel .__sp-foot a{color:#2563eb;text-decoration:none;}',
      '@media(max-width:420px){#__smartedu_panel{top:12px;right:12px;width:calc(100vw - 24px);}}'
    ].join('');
    var style = document.createElement('style');
    style.textContent = css;
    box.insertBefore(style, box.firstChild);
    document.body.appendChild(box);

    document.getElementById('__sp_close').onclick = function () { box.remove(); };
    if (token) {
      document.getElementById('__sp_copytoken').onclick = function () {
        var btn = this;
        var ok = function () { btn.textContent = '已复制 ✓'; setTimeout(function () { btn.textContent = '复制'; }, 1500); };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(token).then(ok, function () { prompt('请手动复制 Token：', token); });
        } else {
          var ta = document.createElement('textarea');
          ta.value = token; document.body.appendChild(ta); ta.select();
          try { document.execCommand('copy'); } catch (e) {}
          ta.remove(); ok();
        }
      };
    }
    document.getElementById('__sp_verify').onclick = async function () {
      var btn = this, msg = document.getElementById('__sp_msg');
      var id = document.getElementById('__sp_id').value.trim();
      if (!RE.test(id)) { msg.innerHTML = '<span style="color:#dc2626;">contentId 无效</span>'; return; }
      if (!token) { msg.innerHTML = '<span style="color:#dc2626;">未获取到 Token，请先登录智慧中小学并刷新页面</span>'; return; }
      btn.disabled = true; btn.textContent = '验证中…';
      msg.textContent = '正在验证 Token…';
      try {
        var data = await fetchMetaBm(id);
        var info = buildPdfInfo(data);
        var url = info.url + (info.url.indexOf('?') >= 0 ? '&' : '?') + 'accessToken=' + encodeURIComponent(token);
        var r2 = await fetch(url, { headers: { Range: 'bytes=0-0' } });
        if (r2.status === 200 || r2.status === 206) {
          msg.innerHTML = '<span style="color:#059669;font-weight:700;">✓ Token 有效（HTTP ' + r2.status + '），可以下载</span>';
          if (r2.body && r2.body.cancel) r2.body.cancel();
        } else if (r2.status === 401 || r2.status === 403) {
          msg.innerHTML = '<span style="color:#dc2626;font-weight:700;">✗ Token 无效或已过期（HTTP ' + r2.status + '）。请重新登录智慧中小学、刷新页面后再点书签</span>';
        } else {
          msg.innerHTML = '<span style="color:#d97706;">收到 HTTP ' + r2.status + '，状态异常</span>';
        }
      } catch (e) {
        msg.innerHTML = '<span style="color:#dc2626;">验证失败：' + esc(e.message) + '</span>';
      }
      btn.disabled = false; btn.textContent = '验证 Token 是否有效';
    };

    document.getElementById('__sp_dl').onclick = async function () {
      var btn = this, msg = document.getElementById('__sp_msg');
      var id = document.getElementById('__sp_id').value.trim();
      if (!RE.test(id)) { msg.innerHTML = '<span style="color:#dc2626;">contentId 无效</span>'; return; }
      if (!token) { msg.innerHTML = '<span style="color:#dc2626;">未获取到 Token，请先登录智慧中小学并刷新页面</span>'; return; }
      btn.disabled = true; btn.textContent = '处理中...';
      msg.textContent = '正在获取教材信息...';
      try {
        var data;
        try { data = await fetchMetaBm(id); }
        catch (e) { throw new Error('网络或跨域失败，请确认是在智慧中小学页面上点击的书签：' + e.message); }
        var info = buildPdfInfo(data);
        var url = info.url + (info.url.indexOf('?') >= 0 ? '&' : '?') + 'accessToken=' + encodeURIComponent(token);
        var a = document.createElement('a');
        a.href = url; a.download = info.name;
        document.body.appendChild(a); a.click(); a.remove();
        msg.innerHTML = '<span style="color:#059669;">✓ 已触发下载：' + esc(info.name) + '</span>';
        btn.textContent = '再次下载';
      } catch (e) {
        msg.innerHTML = '<span style="color:#dc2626;">失败：' + esc(e.message) + '</span>';
        btn.textContent = '重试';
      }
      btn.disabled = false;
    };

    var head = document.getElementById('__sp_head');
    var dragging = false, sx = 0, sy = 0, ox = 0, oy = 0;
    head.addEventListener('mousedown', function (e) {
      dragging = true; sx = e.clientX; sy = e.clientY;
      ox = box.offsetLeft; oy = box.offsetTop;
    });
    document.addEventListener('mousemove', function (e) {
      if (!dragging) return;
      box.style.left = Math.max(0, Math.min(ox + e.clientX - sx, innerWidth - box.offsetWidth)) + 'px';
      box.style.top = Math.max(0, Math.min(oy + e.clientY - sy, innerHeight - 50)) + 'px';
      box.style.right = 'auto';
    });
    document.addEventListener('mouseup', function () { dragging = false; });
  }
bookmarkletMain();
})();
