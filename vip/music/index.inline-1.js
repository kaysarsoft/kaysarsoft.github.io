(function () {
  'use strict';

  // 网易走 waveyo Meting：search / url / pic / lrc 均支持且带 CORS。
  // QQ 走官方 JSONP：搜索用 soso，播放地址用 vkey，歌词走 Meting。
  var NETEASE_API = 'https://music.waveyo.cn/api';
  var QQ_SEARCH = 'https://c.y.qq.com/soso/fcgi-bin/client_search_cp';
  var QQ_VKEY = 'https://u.y.qq.com/cgi-bin/musicu.fcg';
  var QQ_LYRICS = 'https://api.injahow.cn/meting/?server=tencent&type=lrc&id=';

  var form = document.getElementById('search-form');
  var keywordInput = document.getElementById('keyword');
  var submitBtn = document.getElementById('submit');
  var message = document.getElementById('message');
  var panel = document.getElementById('result-panel');
  var cover = document.getElementById('cover');
  var titleEl = document.getElementById('song-title');
  var authorEl = document.getElementById('song-author');
  var audio = document.getElementById('audio');
  var lrcEl = document.getElementById('lrc');
  var downloadBtn = document.getElementById('download-btn');
  var lrcBtn = document.getElementById('lrc-btn');
  var resultList = document.getElementById('result-list');

  var filter = 'name';
  var server = 'tencent';
  var jsonpId = 0;
  var currentItem = null;

  function setMessage(text, kind) {
    message.textContent = text;
    message.className = 'message' + (kind ? ' ' + kind : '');
  }

  function jsonp(url, callbackParam, timeout) {
    return new Promise(function (resolve, reject) {
      var name = '__musicCb' + (++jsonpId) + '_' + Date.now();
      var script = document.createElement('script');
      var timer = setTimeout(function () {
        cleanup();
        reject(new Error('请求超时'));
      }, timeout || 15000);
      var settled = false;

      function cleanup() {
        clearTimeout(timer);
        script.remove();
        try { delete window[name]; } catch (e) { window[name] = undefined; }
      }

      window[name] = function (data) {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(data);
      };
      script.onerror = function () {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error('网络请求失败'));
      };
      script.src = url + (url.indexOf('?') >= 0 ? '&' : '?') + callbackParam + '=' + name;
      document.head.appendChild(script);
    });
  }

  function fetchText(url) {
    return fetch(url).then(function (res) {
      if (!res.ok && res.status !== 302) throw new Error('HTTP ' + res.status);
      return res.text();
    });
  }

  function extractId(value, srcServer) {
    var text = String(value || '').trim();
    var match;
    if (/^\d+$/.test(text)) return text;
    if (/music\.163\.com/.test(text) || srcServer === 'netease') {
      match = text.match(/[?&#]id=(\d+)/) || text.match(/\/song\/(\d+)/);
      if (match) return match[1];
    }
    if (/y\.qq\.com|qq\.com/.test(text) || srcServer === 'tencent') {
      match = text.match(/\/([0-9A-Za-z]{10,})\.html/) || text.match(/[?&#](?:id|songmid|mid)=([0-9A-Za-z]+)/);
      if (match) return match[1];
    }
    return text;
  }

  function detectServer(value) {
    if (/music\.163\.com/.test(value)) return 'netease';
    if (/y\.qq\.com|qq\.com/.test(value)) return 'tencent';
    return null;
  }

  function neteaseApi(type, id) {
    return NETEASE_API + '?server=netease&type=' + type + '&id=' + encodeURIComponent(id);
  }

  function searchNetease(keyword) {
    return fetchText(neteaseApi('search', keyword)).then(function (text) {
      var data;
      try { data = JSON.parse(text); } catch (e) { throw new Error('搜索结果解析失败'); }
      if (!Array.isArray(data)) return [];
      return data.slice(0, 10).map(function (song) {
        var id = '';
        var urlField = song.url || '';
        var m = urlField.match(/[?&#]id=([^&]+)/);
        if (m) id = m[1];
        return {
          id: id,
          name: song.title || song.name || '未知歌曲',
          artist: song.author || song.artist || '未知歌手',
          pic: song.pic || '',
          server: 'netease',
          lrcUrl: song.lrc || neteaseApi('lrc', id)
        };
      }).filter(function (item) { return item.id; });
    });
  }

  function searchTencent(keyword) {
    var url = QQ_SEARCH + '?w=' + encodeURIComponent(keyword) +
      '&format=jsonp&jsonpCallback=cb&n=10&p=1';
    return jsonp(url, 'jsonpCallback').then(function (data) {
      var list = (data.data && data.data.song && data.data.song.list) || [];
      return list.map(function (song) {
        return {
          id: song.mid || song.songmid,
          name: song.songname || song.title,
          artist: (song.singer || []).map(function (a) { return a.name; }).join(' / '),
          pic: song.albummid ? 'https://y.qq.com/music/photo_new/T002R300x300M000' + song.albummid + '.jpg' : '',
          server: 'tencent'
        };
      });
    });
  }

  function search(keyword) {
    if (server === 'netease') return searchNetease(keyword);
    if (server === 'tencent') return searchTencent(keyword);
    return Promise.reject(new Error('不支持的平台'));
  }

  // 通过 QQ 官方 vkey JSONP 拿到可播放的 m4a 直链（带 CORS、支持 Range）。
  function tencentPlayUrl(mid) {
    var payload = {
      req_0: {
        module: 'vkey.GetVkeyServer',
        method: 'CgiGetVkey',
        param: { guid: '9429747', songmid: [mid], songtype: [0], uin: '0', loginflag: 1, platform: '20' }
      },
      comm: { uin: '0', format: 'json', ct: 19, cv: 0 }
    };
    var url = QQ_VKEY + '?format=jsonp&data=' + encodeURIComponent(JSON.stringify(payload));
    return jsonp(url, 'callback').then(function (res) {
      var d = res && res.req_0 && res.req_0.data;
      if (!d) throw new Error('播放地址解析失败');
      var host = (d.sip && d.sip[0]) || 'http://aqqmusic.tc.qq.com/';
      var file = d.testfile2g || d.testfilewifi;
      if (file) return host + file;
      var info = (d.midurlinfo && d.midurlinfo[0]) || {};
      if (info.purl) return host + info.purl;
      throw new Error('该歌曲暂无可用播放源（可能需要会员或已下架）');
    });
  }

  function resolvePlayUrl(item) {
    if (item.server === 'netease') return Promise.resolve(neteaseApi('url', item.id));
    return tencentPlayUrl(item.id);
  }

  function resolveLrcUrl(item) {
    return item.lrcUrl || (item.server === 'netease'
      ? neteaseApi('lrc', item.id)
      : QQ_LYRICS + encodeURIComponent(item.id));
  }

  function renderResultList(list) {
    resultList.innerHTML = '';
    list.forEach(function (item, index) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'result-item' + (index === 0 ? ' active' : '');
      btn.setAttribute('role', 'listitem');

      var idx = document.createElement('span');
      idx.className = 'result-index';
      idx.textContent = String(index + 1);

      var meta = document.createElement('span');
      meta.className = 'result-meta';
      var name = document.createElement('span');
      name.className = 'result-name';
      name.textContent = item.name || '未知歌曲';
      var artist = document.createElement('span');
      artist.className = 'result-artist';
      artist.textContent = item.artist || '未知歌手';
      meta.appendChild(name);
      meta.appendChild(artist);

      var tag = document.createElement('span');
      tag.className = 'result-tag';
      tag.textContent = item.server === 'tencent' ? 'QQ' : '网易';

      btn.appendChild(idx);
      btn.appendChild(meta);
      btn.appendChild(tag);
      btn.addEventListener('click', function () {
        document.querySelectorAll('.result-item').forEach(function (el) { el.classList.remove('active'); });
        btn.classList.add('active');
        play(item);
      });

      resultList.appendChild(btn);
    });
    resultList.hidden = false;
  }

  function play(item) {
    currentItem = item;
    titleEl.textContent = item.name || '未知歌曲';
    authorEl.textContent = (item.artist || '未知歌手') + ' · ' + (item.server === 'tencent' ? 'QQ 音乐' : '网易云音乐');
    cover.src = item.pic || '';
    cover.hidden = !item.pic;

    var lrcUrl = resolveLrcUrl(item);
    fetchText(lrcUrl).then(function (text) {
      lrcEl.textContent = text || '暂无歌词';
    }).catch(function () {
      lrcEl.textContent = '暂无歌词';
    });

    panel.hidden = false;
    setMessage('正在获取播放地址…');
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    lrcBtn.href = lrcUrl;
    lrcBtn.setAttribute('download', (item.name || 'music') + '.lrc');

    resolvePlayUrl(item).then(function (playUrl) {
      audio.src = playUrl;
      downloadBtn.href = playUrl;
      downloadBtn.setAttribute('download', (item.name || 'music') + '-' + (item.artist || 'unknown') + '.m4a');
      setMessage('已就绪，若未自动播放请点击播放器的播放按钮。', 'success');
      return audio.play();
    }).then(function () {}).catch(function (error) {
      setMessage('播放地址获取失败：' + error.message + '，可切换平台或稍后重试。', 'error');
    });
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var keyword = keywordInput.value.trim();
    if (!keyword) {
      setMessage('请输入搜索内容。', 'error');
      return;
    }

    submitBtn.disabled = true;
    setMessage('正在搜索…');

    var promise;
    if (filter === 'url') {
      var detected = detectServer(keyword);
      if (!detected) {
        submitBtn.disabled = false;
        setMessage('无法识别该链接的平台，请粘贴 QQ 音乐或网易云音乐链接。', 'error');
        return;
      }
      server = detected;
      updatePlatformButtons();
      promise = Promise.resolve([{
        id: extractId(keyword, detected),
        name: '链接解析',
        artist: detected === 'tencent' ? 'QQ 音乐' : '网易云音乐',
        server: detected
      }]);
    } else if (filter === 'id') {
      promise = Promise.resolve([{
        id: extractId(keyword, server),
        name: 'ID 解析',
        artist: server === 'tencent' ? 'QQ 音乐' : '网易云音乐',
        server: server
      }]);
    } else {
      promise = search(keyword);
    }

    promise.then(function (list) {
      submitBtn.disabled = false;
      if (!list || !list.length) {
        setMessage('没有找到相关歌曲，换个关键词或平台试试。', 'error');
        panel.hidden = true;
        resultList.hidden = true;
        resultList.innerHTML = '';
        return;
      }
      setMessage(list.length > 1
        ? '找到 ' + list.length + ' 首，点击列表可切换歌曲。'
        : '找到 1 首，正在加载。', 'success');
      renderResultList(list);
      play(list[0]);
    }).catch(function (error) {
      submitBtn.disabled = false;
      panel.hidden = true;
      resultList.hidden = true;
      resultList.innerHTML = '';
      setMessage('搜索失败：' + error.message + '。可尝试切换平台。', 'error');
    });
  });

  function updatePlatformButtons() {
    document.querySelectorAll('.platform').forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.server === server);
    });
  }

  document.querySelectorAll('.tab').forEach(function (btn) {
    btn.addEventListener('click', function () {
      filter = btn.dataset.filter;
      document.querySelectorAll('.tab').forEach(function (tab) {
        var active = tab === btn;
        tab.classList.toggle('active', active);
        tab.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      document.getElementById('platforms').hidden = filter === 'url';
      resultList.hidden = true;
      resultList.innerHTML = '';
      panel.hidden = true;
      keywordInput.placeholder = filter === 'name' ? '例如：晴天 周杰伦'
        : filter === 'id' ? 'QQ 填歌曲 MID，网易填数字 ID'
        : '例如：https://music.163.com/#/song?id=25906124';
      setMessage(filter === 'name' ? '输入歌名开始搜索。'
        : filter === 'id' ? '输入音乐 ID 直接解析。'
        : '粘贴音乐分享链接自动识别平台。');
    });
  });

  document.querySelectorAll('.platform').forEach(function (btn) {
    btn.addEventListener('click', function () {
      server = btn.dataset.server;
      updatePlatformButtons();
    });
  });

  audio.addEventListener('error', function () {
    setMessage('音频加载失败，该歌曲可能受平台限制，请换一首或切换平台。', 'error');
  });
})();
