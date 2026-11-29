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
    box.style.cssText = 'position:fixed;top:20px;right:20px;width:340px;background:rgba(255,255,255,.97);backdrop-filter:blur(12px);border:1px solid rgba(226,232,240,.9);border-radius:16px;box-shadow:0 14px 44px rgba(15,23,42,.18),0 2px 8px rgba(15,23,42,.06);z-index:2147483647;font-family:-apple-system,BlinkMacSystemFont,"Microsoft YaHei",sans-serif;color:#1f2937;font-size:13px;line-height:1.55;overflow:hidden;';
    box.innerHTML =
      '<div id="__sp_head" style="padding:12px 16px;background:linear-gradient(135deg,#2563eb,#4f46e5);color:#fff;font-weight:700;cursor:move;display:flex;justify-content:space-between;align-items:center;letter-spacing:.3px;">' +
        '<span>📚 教材下载助手111</span><span id="__sp_close" style="cursor:pointer;font-size:20px;line-height:1;opacity:.85;">×</span>' +
      '</div>' +
      '<div style="padding:16px;">' +
        '<div style="display:flex;align-items:center;gap:8px;padding:9px 11px;background:#f8fafc;border-radius:9px;margin-bottom:10px;">' +
          '<span style="font-size:12px;color:#64748b;flex-shrink:0;">Token</span>' + (token ? '<span style="color:#059669;font-weight:700;font-size:12px;">✓ 已自动获取</span><button id="__sp_copytoken" style="margin-left:auto;background:#fff;border:1px solid #dbe3ef;border-radius:5px;padding:2px 8px;font-size:11px;cursor:pointer;color:#475569;">复制</button>' : '<span style="color:#dc2626;font-weight:700;font-size:12px;">未获取到，请登录并刷新</span>') + '</div>' +
        '<div style="font-size:11.5px;color:#94a3b8;margin-bottom:10px;word-break:break-all;">contentId：' + (cid ? '<span style="color:#475569;font-family:Consolas,monospace;">' + esc(cid) + '</span>' : '<span style="color:#d97706;">未识别到</span>') + '</div>' +
        '<label style="display:block;font-size:12px;font-weight:700;margin-bottom:5px;color:#334155;">contentId（可修改）</label>' +
        '<input id="__sp_id" value="' + esc(cid) + '" placeholder="粘贴 contentId" style="width:100%;box-sizing:border-box;border:1px solid #dbe3ef;border-radius:8px;padding:9px 11px;font-size:12px;font-family:Consolas,monospace;outline:none;background:#fff;">' +
        '<button id="__sp_dl" style="width:100%;margin-top:12px;background:linear-gradient(135deg,#2563eb,#4f46e5);color:#fff;border:none;border-radius:9px;padding:10px;font-size:13.5px;font-weight:700;cursor:pointer;box-shadow:0 4px 12px rgba(37,99,235,.25);">开始下载</button>' +
        '<button id="__sp_verify" style="width:100%;margin-top:8px;background:#f1f5f9;color:#1e40af;border:1px solid #dbe3ef;border-radius:8px;padding:8px;font-size:12px;cursor:pointer;font-weight:600;">验证 Token 是否有效</button>' +
        '<div id="__sp_msg" style="margin-top:11px;font-size:12px;color:#64748b;word-break:break-all;"></div>' +
        '<div style="margin-top:11px;padding-top:9px;border-top:1px solid #eef2f7;text-align:center;font-size:11px;color:#94a3b8;">by 夜狼 · <a href="https://kaysar.top" target="_blank" rel="noopener" style="color:#2563eb;text-decoration:none;">kaysar.top</a></div>' +
      '</div>';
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
