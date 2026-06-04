'use strict';

// Безопасная обёртка для вызовов window.api
// Если preload не загрузился — возвращает Promise.reject вместо краша
function invoke(method, ...args) {
  if (!window.api || typeof window.api[method] !== 'function') {
    const err = new Error('API not ready: ' + method);
    console.error(err.message);
    return Promise.reject(err);
  }
  try {
    return window.api[method](...args);
  } catch (e) {
    console.error('invoke error:', method, e);
    return Promise.reject(e);
  }
}

// ─── WINDOW CONTROLS ─────────────────────────────────────────
document.querySelector('.titlebar-btn.minimize')
  ?.addEventListener('click', () => invoke('winMinimize'));
document.querySelector('.titlebar-btn.maximize')
  ?.addEventListener('click', () => invoke('winMaximize'));
document.querySelector('.titlebar-btn.close')
  ?.addEventListener('click', () => invoke('winClose'));

// ─── NAVIGATION ──────────────────────────────────────────────
const navItems = document.querySelectorAll('.nav-item[data-tab]');

function switchTab(tab) {
  navItems.forEach(n => n.classList.remove('active'));
  document.querySelector('.nav-item[data-tab="' + tab + '"]')?.classList.add('active');
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
  const panel = document.getElementById(tab + '-panel');
  if (panel) panel.classList.add('active');
  if (tab === 'apps'    && !appsLoaded)   loadApps();
  if (tab === 'files'   && !drivesLoaded) loadDrives();
  if (tab === 'sounds')  loadSoundboard();
  if (tab === 'devices') { loadSoundboard(); setTimeout(sbLoadDevices, 200); }
  if (tab === 'audio')   loadAudio();
  if (tab === 'system')  loadSystemInfo();
  if (tab === 'scripts') loadSavedScripts();
  if (tab === 'power')   loadAutostart();
}

navItems.forEach(item => item.addEventListener('click', () => switchTab(item.dataset.tab)));

document.getElementById('refresh-btn')?.addEventListener('click', () => {
  const tab = document.querySelector('.nav-item.active')?.dataset.tab;
  if (tab === 'apps')  { appsLoaded = false; loadApps(); }
  if (tab === 'files') { drivesLoaded = false; loadDrives(); }
  if (tab === 'audio')  loadAudio();
  if (tab === 'system') loadSystemInfo();
});

// ─── CLOCK ───────────────────────────────────────────────────
function updateClock() {
  const el = document.getElementById('clock');
  if (!el) return;
  const d = new Date();
  el.textContent = String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0');
}
updateClock();
setInterval(updateClock, 10000);

// ─── TOAST ───────────────────────────────────────────────────
function toast(msg, type, ms) {
  type = type || 'info';
  ms   = ms   || 3000;
  const icons = { info:'ℹ️', success:'✅', error:'❌', warning:'⚠️' };
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.innerHTML = '<span>' + (icons[type]||'ℹ️') + '</span><span>' + msg + '</span>';
  document.getElementById('toast-container')?.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.3s';
    setTimeout(() => el.remove(), 300);
  }, ms);
}

// ─── MODAL ───────────────────────────────────────────────────
function showModal(title, body, buttons) {
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = body;
  const footer = document.getElementById('modal-footer');
  footer.innerHTML = '';
  buttons.forEach(function(b) {
    const btn = document.createElement('button');
    btn.className = 'btn ' + (b.cls || '');
    btn.textContent = b.label;
    btn.onclick = function() { hideModal(); if (b.action) b.action(); };
    footer.appendChild(btn);
  });
  document.getElementById('modal-overlay').style.display = 'flex';
}

function hideModal() {
  document.getElementById('modal-overlay').style.display = 'none';
}
document.getElementById('modal-overlay')?.addEventListener('click', function(e) {
  if (e.target.id === 'modal-overlay') hideModal();
});
document.addEventListener('keydown', function(e) {
  if (e.key === 'Escape') { hideModal(); hideCtxMenu(); }
});

// ─── LIVE STATS (заголовок) ───────────────────────────────────
window.addEventListener('DOMContentLoaded', function() {
  if (window.api && window.api.onSystemUpdate) {
    window.api.onSystemUpdate(function(data) {
      const cpu = Math.round((data.cpu && data.cpu.usage) || 0);
      const ram = (data.memory && data.memory.percent) || 0;
      const cpuBar = document.getElementById('tb-cpu');
      const cpuVal = document.getElementById('tb-cpu-val');
      const ramBar = document.getElementById('tb-ram');
      const ramVal = document.getElementById('tb-ram-val');
      if (cpuBar) cpuBar.style.width = cpu + '%';
      if (cpuVal) cpuVal.textContent  = cpu + '%';
      if (ramBar) ramBar.style.width  = ram + '%';
      if (ramVal) ramVal.textContent  = ram + '%';
      if (document.getElementById('system-panel')?.classList.contains('active')) {
        updateSystemUI(data);
      }
    });
  }
});

// ═══════════════════════════════════════════════════
// APPS
// ═══════════════════════════════════════════════════
var allApps   = [];
var appsLoaded = false;

var APP_ICONS = {
  chrome:'🌐', firefox:'🦊', edge:'🌐', opera:'🎭', brave:'🦁',
  steam:'🎮', epic:'🎮', origin:'🎮', gog:'🎮', uplay:'🕹️',
  discord:'💬', telegram:'✈️', whatsapp:'📱', slack:'💼', teams:'👥', skype:'📞', viber:'📞',
  vscode:'💻', 'visual studio':'🔧', rider:'🏇', pycharm:'🐍', idea:'💡',
  notepad:'📝', sublime:'✨', vim:'🔤',
  word:'📄', excel:'📊', powerpoint:'📑', outlook:'📧', onenote:'📓', office:'📎',
  photoshop:'🎨', illustrator:'🖌️', premiere:'🎬', lightroom:'📷', figma:'🎨',
  vlc:'🎥', spotify:'🎵', itunes:'🎵',
  '7-zip':'🗜️', winrar:'🗜️', winzip:'🗜️',
  defender:'🛡️', malware:'🛡️', antivirus:'🛡️',
  zoom:'📹', obs:'🎙️',
  minecraft:'⛏️', roblox:'🧱', valorant:'🎯',
  torrent:'⬇️', utorrent:'⬇️',
  powershell:'💻', terminal:'⌨️', cmd:'⌨️',
  python:'🐍', node:'💚', git:'🔀',
};

function getAppIcon(name) {
  var n = name.toLowerCase();
  for (var k in APP_ICONS) {
    if (n.indexOf(k) !== -1) return APP_ICONS[k];
  }
  return '📦';
}

async function loadApps() {
  appsLoaded = true;
  var body = document.getElementById('apps-panel-body');
  if (!body) return;
  body.innerHTML = '<div class="apps-loading"><div class="spinner"></div>' +
    '<div style="margin-top:16px;color:var(--text-muted)">Сканирование меню пуск...</div></div>';
  try {
    allApps = await invoke('getApps');
    var cnt = document.getElementById('apps-count');
    if (cnt) cnt.textContent = allApps.length + ' приложений найдено';
    renderApps(allApps);
  } catch (e) {
    body.innerHTML = '<div class="empty-state"><div class="empty-icon">⚠️</div>' +
      '<div class="empty-text">Ошибка: ' + e.message + '</div>' +
      '<button class="btn" style="margin-top:16px" onclick="appsLoaded=false;loadApps()">Повторить</button></div>';
  }
}

function renderApps(apps) {
  var body = document.getElementById('apps-panel-body');
  if (!body) return;
  if (!apps.length) {
    body.innerHTML = '<div class="empty-state"><div class="empty-icon">🔍</div><div class="empty-text">Ничего не найдено</div></div>';
    return;
  }
  var grid = document.createElement('div');
  grid.className = 'apps-grid';
  apps.forEach(function(app) {
    var card = document.createElement('div');
    card.className = 'app-card';
    card.innerHTML = '<div class="app-icon">' + getAppIcon(app.name) + '</div>' +
                     '<div class="app-name">' + app.name + '</div>';
    card.addEventListener('click', function() { launchApp(app.path, app.name); });
    grid.appendChild(card);
  });
  body.innerHTML = '';
  body.appendChild(grid);
}

document.getElementById('app-search')?.addEventListener('input', function() {
  var q = this.value.toLowerCase().trim();
  renderApps(q ? allApps.filter(function(a) { return a.name.toLowerCase().indexOf(q) !== -1; }) : allApps);
});

async function launchApp(appPath, name) {
  try {
    var r = await invoke('launchApp', appPath);
    if (r && r.ok === false) toast('Ошибка: ' + r.error, 'error');
    else toast('Запущено: ' + name, 'success');
  } catch (e) { toast('Ошибка: ' + e.message, 'error'); }
}

// ═══════════════════════════════════════════════════
// FILES
// ═══════════════════════════════════════════════════
var currentPath  = null;
var drivesLoaded = false;
var selectedFile = null;

async function loadDrives() {
  drivesLoaded = true;
  var panel = document.getElementById('drives-panel');
  if (!panel) return;
  panel.innerHTML = '<div style="font-size:10px;color:var(--text-muted);padding:4px 10px;text-transform:uppercase;letter-spacing:1px">Диски</div>';
  try {
    var drives = await invoke('getDrives');
    drives.forEach(function(d) {
      var root  = d.Root || (d.Name + ':\\');
      var used  = d.Used || 0, free = d.Free || 0;
      var total = used + free;
      var pct   = total > 0 ? Math.round(used / total * 100) : 0;
      var el    = document.createElement('div');
      el.className = 'drive-item';
      el.innerHTML = '<div class="drive-name">💾 ' + root + '</div>' +
        '<div class="drive-bar"><div class="drive-bar-fill" style="width:' + pct + '%"></div></div>' +
        '<div style="font-size:10px;color:var(--text-muted);margin-top:2px">' + pct + '% заполнен</div>';
      el.addEventListener('click', function() {
        panel.querySelectorAll('.drive-item').forEach(function(x) { x.classList.remove('active'); });
        el.classList.add('active');
        navigateTo(root);
      });
      panel.appendChild(el);
    });
  } catch (e) {
    panel.innerHTML += '<div style="padding:8px;color:var(--danger);font-size:12px">' + e.message + '</div>';
  }
}

async function navigateTo(dir) {
  currentPath = dir;
  var display = document.getElementById('files-path-display');
  if (display) display.textContent = dir;
  updateBreadcrumb(dir);
  var container = document.getElementById('file-list');
  if (!container) return;
  container.innerHTML = '<div class="apps-loading"><div class="spinner"></div></div>';
  try {
    var data = await invoke('getFiles', dir);
    if (data.error) {
      container.innerHTML = '<div class="empty-state"><div class="empty-icon">⚠️</div><div class="empty-text">' + data.error + '</div></div>';
      return;
    }
    if (!data.files.length) {
      container.innerHTML = '<div class="empty-state"><div class="empty-icon">📭</div><div class="empty-text">Папка пустая</div></div>';
      return;
    }
    container.innerHTML = '';
    data.files.forEach(function(f) {
      var el = document.createElement('div');
      el.className = 'file-item';
      el.innerHTML = '<span class="file-icon">' + getFileIcon(f) + '</span>' +
        '<span class="file-name">' + f.name + '</span>' +
        '<span class="file-size">' + (f.isDir ? '—' : formatSize(f.size)) + '</span>' +
        '<span class="file-date">' + (f.modified ? formatDate(f.modified) : '') + '</span>';
      el.addEventListener('click', function() {
        container.querySelectorAll('.file-item').forEach(function(x) { x.classList.remove('selected'); });
        el.classList.add('selected');
        selectedFile = { path: f.path, isDir: f.isDir };
      });
      el.addEventListener('dblclick', function() {
        if (f.isDir) navigateTo(f.path);
        else invoke('openFile', f.path);
      });
      el.addEventListener('contextmenu', function(e) {
        e.preventDefault();
        selectedFile = { path: f.path, isDir: f.isDir };
        showCtxMenu(e.clientX, e.clientY, f);
      });
      container.appendChild(el);
    });
  } catch (e) {
    container.innerHTML = '<div class="empty-state"><div class="empty-icon">⚠️</div><div class="empty-text">' + e.message + '</div></div>';
  }
}

var FILE_ICONS = {
  '.exe':'⚙️','.msi':'📦','.bat':'⌨️','.ps1':'💻','.cmd':'⌨️',
  '.mp3':'🎵','.mp4':'🎬','.wav':'🎵','.flac':'🎵','.avi':'🎬','.mkv':'🎬','.mov':'🎬',
  '.jpg':'🖼️','.jpeg':'🖼️','.png':'🖼️','.gif':'🎞️','.svg':'🎨','.webp':'🖼️','.bmp':'🖼️',
  '.pdf':'📄','.doc':'📝','.docx':'📝','.xls':'📊','.xlsx':'📊','.ppt':'📑','.pptx':'📑',
  '.txt':'📄','.md':'📝','.json':'🔧','.xml':'🔧','.yaml':'🔧','.yml':'🔧','.ini':'🔧',
  '.zip':'🗜️','.rar':'🗜️','.7z':'🗜️','.tar':'🗜️','.gz':'🗜️',
  '.js':'⚡','.ts':'💎','.py':'🐍','.cs':'💜','.cpp':'🔵','.html':'🌐','.css':'🎨',
  '.lnk':'🔗','.url':'🔗','.iso':'💿',
};

function getFileIcon(f) {
  if (f.isDir) return '📁';
  return FILE_ICONS[f.ext] || '📄';
}

function formatSize(b) {
  if (!b) return '0 B';
  var u = ['B','KB','MB','GB'], i = 0;
  while (b >= 1024 && i < 3) { b /= 1024; i++; }
  return b.toFixed(1) + ' ' + u[i];
}

function formatDate(iso) {
  return new Date(iso).toLocaleDateString('ru', { day:'2-digit', month:'2-digit', year:'2-digit' });
}

function updateBreadcrumb(dir) {
  var crumb = document.getElementById('breadcrumb');
  if (!crumb) return;
  var parts = dir.replace(/\//g,'\\').split('\\').filter(Boolean);
  var acc = '';
  crumb.innerHTML = parts.map(function(part, i) {
    acc += (i === 0 ? part + '\\' : part + '\\');
    var p = acc, last = (i === parts.length - 1);
    var safe = p.replace(/\\/g,'\\\\').replace(/'/g,"\\'");
    return '<span class="breadcrumb-item' + (last ? ' current' : '') + '"' +
      (last ? '' : ' onclick="navigateTo(\'' + safe + '\')"') + '>' + part + '</span>' +
      (last ? '' : '<span class="breadcrumb-sep">›</span>');
  }).join('');
}

document.getElementById('nav-up-btn')?.addEventListener('click', async function() {
  if (!currentPath) return;
  try {
    var data = await invoke('getFiles', currentPath);
    if (data.parent && data.parent !== currentPath) navigateTo(data.parent);
  } catch(e) {}
});

document.getElementById('new-folder-btn')?.addEventListener('click', function() {
  if (!currentPath) { toast('Сначала откройте папку', 'warning'); return; }
  showModal('Новая папка',
    '<input id="folder-name" placeholder="Название папки" style="width:100%;padding:8px 12px;margin-top:8px">',
    [{ label: 'Создать', cls: 'primary', action: async function() {
        var name = document.getElementById('folder-name')?.value?.trim();
        if (!name) return;
        try { await invoke('createFolder', currentPath + '\\' + name); toast('Папка создана', 'success'); navigateTo(currentPath); }
        catch(e) { toast(e.message, 'error'); }
      }},
     { label: 'Отмена' }]);
  setTimeout(function() { document.getElementById('folder-name')?.focus(); }, 100);
});

document.getElementById('open-explorer-btn')?.addEventListener('click', function() {
  if (currentPath) invoke('openInExplorer', currentPath);
});

function showCtxMenu(x, y, file) {
  var menu = document.getElementById('ctx-menu');
  menu.innerHTML =
    '<div class="ctx-item" id="ctx-open">📂 Открыть</div>' +
    (!file.isDir ? '<div class="ctx-item" id="ctx-show">🗂️ В проводнике</div>' : '') +
    '<div class="ctx-divider"></div>' +
    '<div class="ctx-item" id="ctx-rename">✏️ Переименовать</div>' +
    '<div class="ctx-item danger" id="ctx-delete">🗑️ Удалить</div>';
  menu.style.display = 'block';
  menu.style.left = Math.min(x, window.innerWidth  - 180) + 'px';
  menu.style.top  = Math.min(y, window.innerHeight - 160) + 'px';

  document.getElementById('ctx-open')?.addEventListener('click', function() {
    if (selectedFile) { selectedFile.isDir ? navigateTo(selectedFile.path) : invoke('openFile', selectedFile.path); }
    hideCtxMenu();
  });
  document.getElementById('ctx-show')?.addEventListener('click', function() {
    if (selectedFile) invoke('openInExplorer', selectedFile.path);
    hideCtxMenu();
  });
  document.getElementById('ctx-rename')?.addEventListener('click', function() {
    hideCtxMenu();
    if (!selectedFile) return;
    var oldName = selectedFile.path.split(/[\\/]/).pop();
    showModal('Переименовать',
      '<input id="rename-input" value="' + oldName + '" style="width:100%;padding:8px 12px;margin-top:8px">',
      [{ label: 'Переименовать', cls: 'primary', action: async function() {
          var newName = document.getElementById('rename-input')?.value?.trim();
          if (!newName || newName === oldName) return;
          var newPath = selectedFile.path.replace(/[^\\/]+$/, newName);
          try { await invoke('renameFile', selectedFile.path, newPath); toast('Переименовано', 'success'); navigateTo(currentPath); }
          catch(e) { toast(e.message, 'error'); }
        }},
       { label: 'Отмена' }]);
    setTimeout(function() { var i = document.getElementById('rename-input'); if(i){i.focus();i.select();} }, 100);
  });
  document.getElementById('ctx-delete')?.addEventListener('click', function() {
    hideCtxMenu();
    if (!selectedFile) return;
    var name = selectedFile.path.split(/[\\/]/).pop();
    showModal('Удаление', 'Удалить «<b>' + name + '</b>»? Необратимо.',
      [{ label: 'Удалить', cls: 'danger', action: async function() {
          try { await invoke('deleteFile', selectedFile.path); toast('Удалено', 'success'); navigateTo(currentPath); }
          catch(e) { toast(e.message, 'error'); }
        }},
       { label: 'Отмена' }]);
  });
}

function hideCtxMenu() { document.getElementById('ctx-menu').style.display = 'none'; }
document.addEventListener('click', hideCtxMenu);

// ═══════════════════════════════════════════════════
// AUDIO
// ═══════════════════════════════════════════════════
var currentVolume = 50;
var volTimer = null;
var eqTimer  = null;

async function loadAudio() {
  try {
    var data = await invoke('getVolume');
    currentVolume = (data.volume != null ? data.volume : 50);
    var numEl  = document.getElementById('vol-number');
    var slider = document.getElementById('vol-slider');
    var muteBtn = document.getElementById('mute-btn');
    var status  = document.getElementById('audio-status');
    if (numEl)  numEl.textContent   = currentVolume;
    if (slider) slider.value        = currentVolume;
    if (muteBtn) muteBtn.textContent = data.muted ? '🔇 Замьючен' : '🔇 Мут';
    if (status)  status.textContent  = data.muted ? '🔇 Замьючен' : ('🔊 Громкость: ' + currentVolume + '%');
  } catch(e) { toast('Громкость: ' + e.message, 'warning'); }

  try {
    var devices = await invoke('getAudioDevices');
    var el = document.getElementById('audio-devices');
    if (el && devices.length) {
      el.innerHTML = devices.map(function(d) {
        return '<div style="padding:8px 0;border-bottom:1px solid var(--border);display:flex;align-items:center;gap:10px">' +
          '<span>' + (d.Status === 'OK' ? '🟢' : '⚫') + '</span>' +
          '<span>' + (d.Name || d.FriendlyName || 'Устройство') + '</span></div>';
      }).join('');
    }
  } catch(e) {}
  initEQ();
}

function initEQ() {
  var container = document.getElementById('eq-bars');
  if (!container) return;
  container.innerHTML = '';
  for (var i = 0; i < 16; i++) {
    var b = document.createElement('div');
    b.className = 'eq-bar';
    b.style.height = '4px';
    container.appendChild(b);
  }
  if (eqTimer) clearInterval(eqTimer);
  eqTimer = setInterval(function() {
    container.querySelectorAll('.eq-bar').forEach(function(b) {
      b.style.height = Math.max(4, Math.random() * (currentVolume * 0.55)) + 'px';
    });
  }, 130);
}

document.getElementById('vol-slider')?.addEventListener('input', function() {
  currentVolume = parseInt(this.value);
  var el = document.getElementById('vol-number');
  if (el) el.textContent = currentVolume;
  clearTimeout(volTimer);
  volTimer = setTimeout(function() { invoke('setVolume', currentVolume); }, 200);
});

document.getElementById('mute-btn')?.addEventListener('click', async function() {
  try {
    var r = await invoke('toggleMute');
    var btn    = document.getElementById('mute-btn');
    var status = document.getElementById('audio-status');
    if (btn)    btn.textContent    = r.muted ? '🔇 Замьючен' : '🔇 Мут';
    if (status) status.textContent = r.muted ? '🔇 Замьючен' : ('🔊 Громкость: ' + currentVolume + '%');
    toast(r.muted ? 'Звук выключен' : 'Звук включён', 'info');
  } catch(e) { toast('Ошибка: ' + e.message, 'error'); }
});

function changeVol(delta) {
  currentVolume = Math.max(0, Math.min(100, currentVolume + delta));
  var numEl  = document.getElementById('vol-number');
  var slider = document.getElementById('vol-slider');
  if (numEl)  numEl.textContent = currentVolume;
  if (slider) slider.value      = currentVolume;
  invoke('setVolume', currentVolume);
  var status = document.getElementById('audio-status');
  if (status) status.textContent = '🔊 Громкость: ' + currentVolume + '%';
}

// ═══════════════════════════════════════════════════
// SCRIPTS
// ═══════════════════════════════════════════════════
var isRunning   = false;
var savedScripts = [];

var TEMPLATES = [
  { label: '📋 Топ процессы',    code: 'Get-Process | Sort-Object CPU -Descending | Select-Object -First 15 Name,Id,@{N="CPU(s)";E={[math]::Round($_.CPU,1)}},@{N="RAM(MB)";E={[math]::Round($_.WorkingSet/1MB,1)}} | Format-Table -AutoSize' },
  { label: '💾 Диски',           code: 'Get-PSDrive -PSProvider FileSystem | Format-Table Name,@{N="Used(GB)";E={[math]::Round($_.Used/1GB,1)}},@{N="Free(GB)";E={[math]::Round($_.Free/1GB,1)}},Root -AutoSize' },
  { label: '🌐 IP адреса',       code: 'Get-NetIPAddress | Where-Object {$_.AddressFamily -eq "IPv4" -and $_.IPAddress -notmatch "^169|^127"} | Select-Object IPAddress,InterfaceAlias | Format-Table -AutoSize' },
  { label: '⏱️ Аптайм',          code: '$u=(Get-Date)-(gcim Win32_OperatingSystem).LastBootUpTime; "$($u.Days)д $($u.Hours)ч $($u.Minutes)м"' },
  { label: '📦 Программы',       code: 'Get-Package | Select-Object Name,Version | Sort-Object Name | Format-Table -AutoSize' },
  { label: '🔌 Wi-Fi сети',      code: 'netsh wlan show networks mode=bssid | Select-String "SSID|Signal"' },
  { label: '🧹 Очистить Temp',   code: 'Remove-Item "$env:TEMP\\*" -Recurse -Force -ErrorAction SilentlyContinue; "Temp очищен."' },
  { label: '📊 Загрузка CPU',    code: 'Get-CimInstance Win32_Processor | Select-Object Name,@{N="Load%";E={$_.LoadPercentage}} | Format-Table -AutoSize' },
];

function loadSavedScripts() {
  invoke('getSavedScripts').then(function(scripts) {
    savedScripts = scripts || [];
    renderScriptList();
  }).catch(function() { savedScripts = []; renderScriptList(); });

  var tmpl = document.getElementById('quick-templates');
  if (tmpl) {
    tmpl.innerHTML = '';
    TEMPLATES.forEach(function(t, i) {
      var el = document.createElement('div');
      el.className = 'script-list-item';
      el.style.fontSize = '11px';
      el.textContent = t.label;
      el.addEventListener('click', function() { useTemplate(i); });
      tmpl.appendChild(el);
    });
  }
}

function renderScriptList() {
  var list = document.getElementById('script-list');
  if (!list) return;
  if (!savedScripts.length) {
    list.innerHTML = '<div style="padding:12px;font-size:12px;color:var(--text-muted)">Нет сохранённых скриптов</div>';
    return;
  }
  list.innerHTML = '';
  savedScripts.forEach(function(s) {
    var el = document.createElement('div');
    el.className = 'script-list-item';
    el.innerHTML = '<span>' + (s.type === 'batch' ? '⌨️' : '💻') + '</span>' +
      '<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1">' + s.name + '</span>' +
      '<span class="del-btn" title="Удалить">✕</span>';
    el.addEventListener('click', function() { loadScriptItem(s); });
    el.querySelector('.del-btn')?.addEventListener('click', function(e) {
      e.stopPropagation();
      deleteScriptItem(s.name);
    });
    list.appendChild(el);
  });
}

function useTemplate(i) {
  var t = TEMPLATES[i];
  var code = document.getElementById('script-code');
  var name = document.getElementById('script-name-input');
  if (code) code.value = t.code;
  if (name) name.value = t.label.replace(/^[^\s]+\s/, '');
  toast('Шаблон: ' + t.label, 'info');
}

function loadScriptItem(s) {
  var code = document.getElementById('script-code');
  var name = document.getElementById('script-name-input');
  var type = document.getElementById('script-type');
  if (code) code.value = s.code;
  if (name) name.value = s.name;
  if (type) type.value = s.type || 'powershell';
}

async function deleteScriptItem(name) {
  try { await invoke('deleteScript', name); toast('Удалено: ' + name, 'info'); loadSavedScripts(); }
  catch(e) { toast(e.message, 'error'); }
}

document.getElementById('new-script-btn')?.addEventListener('click', function() {
  var code = document.getElementById('script-code');
  var name = document.getElementById('script-name-input');
  var type = document.getElementById('script-type');
  if (code) code.value = '';
  if (name) name.value = '';
  if (type) type.value = 'powershell';
  clearOutput();
  code?.focus();
});

document.getElementById('save-script-btn')?.addEventListener('click', async function() {
  var name = document.getElementById('script-name-input')?.value?.trim();
  var code = document.getElementById('script-code')?.value?.trim();
  var type = document.getElementById('script-type')?.value;
  if (!name) { toast('Введите название', 'warning'); return; }
  if (!code) { toast('Скрипт пустой', 'warning');   return; }
  try { await invoke('saveScript', name, code, type); toast('Сохранено: ' + name, 'success'); loadSavedScripts(); }
  catch(e) { toast(e.message, 'error'); }
});

document.getElementById('clear-script-btn')?.addEventListener('click', function() {
  var code = document.getElementById('script-code');
  if (code) code.value = '';
  clearOutput();
});

document.getElementById('run-script-btn')?.addEventListener('click', runScript);

document.getElementById('script-code')?.addEventListener('keydown', function(e) {
  if (e.ctrlKey && e.key === 'Enter') { e.preventDefault(); runScript(); }
});

async function runScript() {
  if (isRunning) return;
  var code = document.getElementById('script-code')?.value?.trim();
  var type = document.getElementById('script-type')?.value || 'powershell';
  if (!code) { toast('Скрипт пустой', 'warning'); return; }

  isRunning = true;
  clearOutput();
  var dot    = document.getElementById('output-dot');
  var status = document.getElementById('output-status');
  var runBtn = document.getElementById('run-script-btn');
  if (dot)    dot.className      = 'output-dot running';
  if (status) status.textContent = 'Выполняется...';
  if (runBtn) { runBtn.textContent = '⏹ Стоп'; runBtn.className = 'btn danger'; }

  appendOutput({ type: 'sys', text: '▶ Запуск ' + type + ' скрипта...\n' });
  var start = Date.now();

  // слушаем потоковый вывод
  if (window.api && window.api.offScriptOutput) window.api.offScriptOutput();
  if (window.api && window.api.onScriptOutput)  window.api.onScriptOutput(appendOutput);

  try {
    var r = await invoke('runScript', code, type);
    var elapsed = ((Date.now() - start) / 1000).toFixed(2);
    if (dot)    dot.className      = r.ok ? 'output-dot' : 'output-dot error';
    if (status) status.textContent = 'Завершено за ' + elapsed + 's (код: ' + r.exitCode + ')';
    appendOutput({ type: r.ok ? 'ok' : 'err', text: r.ok ? '✓ Успешно\n' : '✗ Ошибка (код ' + r.exitCode + ')\n' });
  } catch(e) {
    if (dot)    dot.className      = 'output-dot error';
    if (status) status.textContent = 'Ошибка';
    appendOutput({ type: 'err', text: '✗ ' + e.message + '\n' });
  }
  isRunning = false;
  if (runBtn) { runBtn.textContent = '▶ Запустить'; runBtn.className = 'btn primary'; }
}

function appendOutput(data) {
  var out = document.getElementById('script-output');
  if (!out) return;
  var line = document.createElement('div');
  line.className = 'out-line ' + (data.type === 'stderr' ? 'err' : data.type === 'sys' ? 'sys' : data.type === 'ok' ? 'ok' : '');
  line.textContent = data.text;
  out.appendChild(line);
  out.scrollTop = out.scrollHeight;
}

function clearOutput() {
  var out = document.getElementById('script-output');
  var status = document.getElementById('output-status');
  var dot    = document.getElementById('output-dot');
  if (out)    out.innerHTML      = '';
  if (status) status.textContent = '';
  if (dot)    dot.className      = 'output-dot';
}

// ═══════════════════════════════════════════════════
// SYSTEM
// ═══════════════════════════════════════════════════
async function loadSystemInfo() {
  try {
    var data = await invoke('getSystemInfo');
    updateSystemUI(data);
  } catch(e) { toast('Системная инфо: ' + e.message, 'error'); }
  loadProcesses();
}

function updateSystemUI(data) {
  function set(id, val) { var el = document.getElementById(id); if (el) el.textContent = val; }
  function setW(id, w)  { var el = document.getElementById(id); if (el) el.style.width = w + '%'; }

  var cpu  = Math.round((data.cpu  && data.cpu.usage)     || 0);
  var ram  = (data.memory && data.memory.percent) || 0;
  var ramG = ((data.memory && data.memory.used   || 0) / 1073741824).toFixed(1);
  var totG = ((data.memory && data.memory.total  || 0) / 1073741824).toFixed(1);

  set('cpu-val',    cpu);    setW('cpu-bar', cpu);
  set('ram-val',    ram);    setW('ram-bar', ram);
  set('cpu-model',  (data.cpu && data.cpu.model) || '—');
  set('ram-detail', ramG + ' GB / ' + totG + ' GB');
  set('uptime-val', data.uptime  || '—');
  set('sys-platform', (data.platform || '') + ' • ' + (data.arch || ''));
  set('sys-hostname', (data.hostname || '') + ' — ' + (data.platform || '') + ' ' + (data.arch || ''));

  if (data.disks && data.disks.length) {
    var diskEl = document.getElementById('disk-cards');
    if (diskEl) {
      diskEl.innerHTML = data.disks.map(function(d) {
        var total = (d.Used || 0) + (d.Free || 0);
        var pct   = total > 0 ? Math.round((d.Used || 0) / total * 100) : 0;
        var usedG = ((d.Used || 0) / 1073741824).toFixed(1);
        var freeG = ((d.Free || 0) / 1073741824).toFixed(1);
        return '<div class="sys-card disk"><div class="sys-card-icon">💽</div>' +
          '<div class="sys-card-label">Диск ' + d.Name + ':</div>' +
          '<div><span class="sys-card-value" style="font-size:28px">' + pct + '</span><span class="sys-card-unit">%</span></div>' +
          '<div class="sys-card-sub">' + usedG + ' GB / ' + freeG + ' GB своб.</div>' +
          '<div class="sys-progress"><div class="sys-progress-fill disk" style="width:' + pct + '%"></div></div></div>';
      }).join('');
    }
  }
}

async function loadProcesses() {
  try {
    var procs = await invoke('getProcesses');
    var tbody = document.getElementById('process-list');
    if (!tbody) return;
    tbody.innerHTML = procs.map(function(p) {
      return '<tr><td>' + p.Name + '</td>' +
        '<td style="color:var(--text-muted)">' + p.Id + '</td>' +
        '<td style="color:var(--accent)">' + (p.CPU || 0) + '</td>' +
        '<td style="color:var(--accent2)">' + (p.RAM || 0) + '</td>' +
        '<td><button class="kill-btn" onclick="killProc(' + p.Id + ',\'' + p.Name.replace(/'/g,"\\'") + '\')">✕</button></td></tr>';
    }).join('');
  } catch(e) {}
}

document.getElementById('kill-all-btn')?.addEventListener('click', loadProcesses);

async function killProc(pid, name) {
  showModal('Завершить процесс', 'Завершить <b>' + name + '</b> (PID ' + pid + ')?', [
    { label: '✕ Завершить', cls: 'danger', action: async function() {
        try { await invoke('killProcess', pid); toast(name + ' завершён', 'success'); loadProcesses(); }
        catch(e) { toast(e.message, 'error'); }
      }},
    { label: 'Отмена' }]);
}

// ═══════════════════════════════════════════════════
// POWER / ACTIONS
// ═══════════════════════════════════════════════════
function confirmPower(action, title, msg) {
  showModal(title, msg, [
    { label: '✓ Да', cls: 'danger', action: function() { doPower(action); } },
    { label: 'Отмена' }]);
}

async function doPower(action) {
  try { await invoke('systemPower', action); toast('Выполняется: ' + action, 'info'); }
  catch(e) { toast(e.message, 'error'); }
}

async function doScreenshot() {
  try { var r = await invoke('takeScreenshot'); if (r.ok) toast('Скриншот: ' + r.path, 'success'); }
  catch(e) { toast(e.message, 'error'); }
}

function openTaskManager() { invoke('launchApp', 'taskmgr.exe'); }
function openCMD()         { invoke('launchApp', 'powershell.exe'); }
function openSettings()    { invoke('launchApp', 'ms-settings:'); }

// ═══════════════════════════════════════════════════
// AUTOSTART
// ═══════════════════════════════════════════════════
async function loadAutostart() {
  try {
    var r = await invoke('getAutostart');
    var chk = document.getElementById('autostart-toggle');
    var sub = document.getElementById('autostart-sub');
    if (chk) chk.checked = r.enabled;
    if (sub) sub.textContent = r.enabled
      ? '✅ Включено — запускается при входе в Windows'
      : 'Выключено — запускается только вручную';
  } catch(e) {}
}

document.getElementById('autostart-toggle')?.addEventListener('change', async function() {
  var enable = this.checked;
  var sub = document.getElementById('autostart-sub');
  try {
    var r = await invoke('setAutostart', enable);
    if (r.ok) {
      if (sub) sub.textContent = enable
        ? '✅ Включено — запускается при входе в Windows'
        : 'Выключено — запускается только вручную';
      toast(enable ? 'Автозагрузка включена' : 'Автозагрузка выключена',
            enable ? 'success' : 'info');
    } else {
      this.checked = !enable;
      toast('Ошибка: ' + r.error, 'error');
    }
  } catch(e) {
    this.checked = !enable;
    toast('Ошибка: ' + e.message, 'error');
  }
});

// ═══════════════════════════════════════════════════
// SOUNDBOARD + MIXER
// ═══════════════════════════════════════════════════
var sbSounds         = [];   // [{id,name,path,volume,color}]
var sbAudio          = {};   // id -> [Audio, Audio] (cable + monitor)
var sbMasterVol      = 0.8;
var sbSelectedDevice = '';   // CABLE Input deviceId (→ Discord)
var sbMonitorDevice  = '';   // Monitor speakers deviceId (→ user)
var sbMonitorVol     = 0.8;

// Микрофон → CABLE Input
var sbMicCtx         = null;
var sbMicStream      = null;
var sbMicGainNode    = null;
var sbMixerActive    = false;
var sbMicDeviceId    = '';
var sbMicVolume      = 1.0;  // 0–2

var SB_COLORS = [
  '#4fc3f7','#7c4dff','#69f0ae','#ffd740','#ff5252',
  '#f48fb1','#80cbc4','#ffab40','#b39ddb','#80deea',
];

function sbColorFor(idx) { return SB_COLORS[idx % SB_COLORS.length]; }

// ─── DEVICE SELECTION ────────────────────────────────────────

async function sbLoadDevices() {
  // Запрашиваем разрешение на микрофон чтобы получить метки устройств
  try {
    var s = await navigator.mediaDevices.getUserMedia({ audio: true });
    s.getTracks().forEach(function(t) { t.stop(); });
  } catch(e) {}

  var allDevices = [];
  try {
    allDevices = await navigator.mediaDevices.enumerateDevices();
  } catch(e) { return; }

  var inputs  = allDevices.filter(function(d) { return d.kind === 'audioinput'; });
  var outputs = allDevices.filter(function(d) { return d.kind === 'audiooutput'; });

  var hasVbCable = false;

  // Заполнить микрофоны
  var micSel = document.getElementById('sb-mic-select');
  if (micSel) {
    var prevMic = sbMicDeviceId;
    micSel.innerHTML = '<option value="">— Микрофон по умолчанию —</option>';
    inputs.forEach(function(d) {
      var lbl = d.label || ('Микрофон ' + d.deviceId.slice(0,6));
      var o = document.createElement('option');
      o.value = d.deviceId; o.textContent = lbl;
      if (d.deviceId === prevMic) o.selected = true;
      micSel.appendChild(o);
    });
    if (prevMic) micSel.value = prevMic;
  }

  // Заполнить выходы (CABLE + остальные)
  function fillOutputSelect(selId, prevVal, defaultLabel) {
    var sel = document.getElementById(selId);
    if (!sel) return;
    sel.innerHTML = '<option value="">' + defaultLabel + '</option>';
    outputs.forEach(function(d) {
      var lbl = d.label || ('Динамик ' + d.deviceId.slice(0,6));
      var o = document.createElement('option');
      o.value = d.deviceId; o.textContent = lbl;
      if (d.deviceId === prevVal) o.selected = true;
      sel.appendChild(o);
      if (lbl.toLowerCase().indexOf('cable input') !== -1) {
        hasVbCable = true;
        o.textContent = '🔌 ' + lbl + ' ← выбери для Discord';
      }
    });
    if (prevVal) sel.value = prevVal;
  }

  fillOutputSelect('sb-device-select',  sbSelectedDevice, '🔈 По умолчанию (системный)');
  fillOutputSelect('sb-monitor-select', sbMonitorDevice,  '🔉 По умолчанию (колонки/наушники)');

  // Авто-выбор CABLE Input если ещё не выбран
  if (!sbSelectedDevice && hasVbCable) {
    var cableOpt = document.querySelector('#sb-device-select option[textContent*="CABLE"]') ||
      Array.from(document.querySelectorAll('#sb-device-select option')).find(function(o) {
        return o.textContent.toLowerCase().indexOf('cable input') !== -1;
      });
    if (cableOpt) {
      document.getElementById('sb-device-select').value = cableOpt.value;
      sbSelectedDevice = cableOpt.value;
      try { localStorage.setItem('sb_device', sbSelectedDevice); } catch(e) {}
    }
  }

  sbUpdateVbStatus(hasVbCable);
}

function sbUpdateVbStatus(hasVbCable) {
  var status = document.getElementById('sb-vbcable-status');
  var hint   = document.getElementById('sb-discord-hint');
  if (!status) return;
  if (hasVbCable) {
    status.innerHTML = '<div class="sb-vbcable-ok">✅ VB-Cable найден</div>';
    if (hint) hint.style.display = 'flex';
  } else {
    status.innerHTML = '<a class="sb-vbcable-missing" id="sb-vbcable-link" href="#">' +
      '⚠️ VB-Audio Cable не найден — скачать бесплатно</a>';
    if (hint) hint.style.display = 'none';
    var lnk = document.getElementById('sb-vbcable-link');
    if (lnk) lnk.addEventListener('click', function(e) {
      e.preventDefault();
      invoke('launchApp', 'https://vb-audio.com/Cable/');
    });
  }
}

document.getElementById('sb-device-select')?.addEventListener('change', function() {
  sbSelectedDevice = this.value;
  try { localStorage.setItem('sb_device', sbSelectedDevice); } catch(e) {}
  // Если микшер активен — перенаправить mic на новое устройство
  if (sbMixerActive) { sbStopMicMix(); sbStartMicMix(); }
});

document.getElementById('sb-monitor-select')?.addEventListener('change', function() {
  sbMonitorDevice = this.value;
  try { localStorage.setItem('sb_monitor', sbMonitorDevice); } catch(e) {}
});

document.getElementById('sb-mic-select')?.addEventListener('change', function() {
  sbMicDeviceId = this.value;
  try { localStorage.setItem('sb_mic', sbMicDeviceId); } catch(e) {}
  if (sbMixerActive) { sbStopMicMix(); sbStartMicMix(); }
});

document.getElementById('sb-mic-vol')?.addEventListener('input', function() {
  sbMicVolume = parseInt(this.value) / 100;
  var el = document.getElementById('sb-mic-vol-val');
  if (el) el.textContent = this.value + '%';
  if (sbMicGainNode) sbMicGainNode.gain.value = sbMicVolume;
});

document.getElementById('sb-monitor-vol')?.addEventListener('input', function() {
  sbMonitorVol = parseInt(this.value) / 100;
  var el = document.getElementById('sb-monitor-val');
  if (el) el.textContent = this.value + '%';
});

document.getElementById('sb-refresh-devices')?.addEventListener('click', sbLoadDevices);

// ─── MIC MIXER ───────────────────────────────────────────────

async function sbStartMicMix() {
  if (!sbSelectedDevice) {
    toast('Сначала выбери выходное устройство (CABLE Input)', 'warning');
    return;
  }
  try {
    // Захватываем микрофон
    sbMicStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: sbMicDeviceId ? { exact: sbMicDeviceId } : undefined,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        latency: 0.01,
      }
    });

    // AudioContext → CABLE Input
    sbMicCtx = new (window.AudioContext || window.webkitAudioContext)();

    // setSinkId доступен в Chromium 110+
    if (typeof sbMicCtx.setSinkId === 'function') {
      await sbMicCtx.setSinkId(sbSelectedDevice);
    }

    var src = sbMicCtx.createMediaStreamSource(sbMicStream);
    sbMicGainNode = sbMicCtx.createGain();
    sbMicGainNode.gain.value = sbMicVolume;
    src.connect(sbMicGainNode);
    sbMicGainNode.connect(sbMicCtx.destination);

    sbMixerActive = true;
    sbUpdateMixerBtn();
    toast('Микрофон подключён к миксеру!', 'success');
  } catch(e) {
    toast('Ошибка микрофона: ' + e.message, 'error');
    sbStopMicMix();
  }
}

function sbStopMicMix() {
  if (sbMicStream) { sbMicStream.getTracks().forEach(function(t) { t.stop(); }); sbMicStream = null; }
  if (sbMicCtx)    { sbMicCtx.close().catch(function(){}); sbMicCtx = null; }
  sbMicGainNode = null;
  sbMixerActive = false;
  sbUpdateMixerBtn();
  var statusEl = document.getElementById('sb-mix-status');
  if (statusEl) statusEl.style.display = 'none';
}

function sbUpdateMixerBtn() {
  var btn = document.getElementById('sb-mix-toggle');
  if (btn) {
    btn.textContent = sbMixerActive ? '🎤 Микс ВКЛ'  : '🎤 Микс ВЫКЛ';
    btn.className   = sbMixerActive ? 'btn primary sm sb-mic-active' : 'btn sm';
  }

  // Обновить бейдж в шапке Soundboard
  var badge     = document.getElementById('sb-mix-badge');
  var badgeText = document.getElementById('sb-mix-badge-text');
  if (badge) badge.className = sbMixerActive ? 'sb-mix-badge active' : 'sb-mix-badge';
  if (badgeText) badgeText.textContent = sbMixerActive ? 'Микшер ВКЛ' : 'Устройства';

  // Статус под карточками
  var statusEl = document.getElementById('sb-mix-status');
  var textEl   = document.getElementById('sb-mix-status-text');
  if (statusEl) statusEl.style.display = sbMixerActive ? 'flex' : 'none';
  if (textEl && sbMixerActive) {
    var micName = document.getElementById('sb-mic-select')?.selectedOptions[0]?.text || 'Микрофон';
    var outName = document.getElementById('sb-device-select')?.selectedOptions[0]?.text || 'выход';
    textEl.textContent = '🎙 ' + micName + ' → ' + outName;
  }

  // Обновить схему потока (имена устройств)
  sbUpdateFlowDiagram();
}

function sbUpdateFlowDiagram() {
  var micEl = document.getElementById('dv-mic-name');
  var outEl = document.getElementById('dv-out-name');
  var monEl = document.getElementById('dv-mon-name');
  if (micEl) {
    var ms = document.getElementById('sb-mic-select');
    micEl.textContent = (ms && ms.selectedOptions[0] && ms.value)
      ? ms.selectedOptions[0].text : 'по умолчанию';
  }
  if (outEl) {
    var os = document.getElementById('sb-device-select');
    outEl.textContent = (os && os.selectedOptions[0] && os.value)
      ? os.selectedOptions[0].text : 'не выбран';
  }
  if (monEl) {
    var mos = document.getElementById('sb-monitor-select');
    monEl.textContent = (mos && mos.selectedOptions[0] && mos.value)
      ? mos.selectedOptions[0].text : 'по умолчанию';
  }
}

document.getElementById('sb-mix-toggle')?.addEventListener('click', function() {
  if (sbMixerActive) sbStopMicMix();
  else sbStartMicMix();
});

// ─── SOUNDBOARD DATA ─────────────────────────────────────────

async function loadSoundboard() {
  // Восстановить сохранённые настройки
  try {
    var sv = localStorage.getItem('sb_device');   if (sv) sbSelectedDevice = sv;
    var sm = localStorage.getItem('sb_monitor');  if (sm) sbMonitorDevice  = sm;
    var si = localStorage.getItem('sb_mic');      if (si) sbMicDeviceId    = si;
  } catch(e) {}

  // Загрузить звуки
  try {
    sbSounds = await invoke('getSoundboard') || [];
  } catch(e) { sbSounds = []; }
  renderSoundboard(sbSounds);
  updateSbCount();

  // Загрузить устройства (чуть позже чтобы не блокировать рендер)
  setTimeout(sbLoadDevices, 300);
}

function updateSbCount() {
  var el = document.getElementById('sounds-count');
  if (el) el.textContent = sbSounds.length ? sbSounds.length + ' звуков' : 'Нет звуков';
}

function renderSoundboard(list) {
  var body = document.getElementById('sounds-body');
  if (!body) return;

  if (!list.length) {
    body.innerHTML = '<div class="empty-state"><div class="empty-icon">🎵</div>' +
      '<div class="empty-text">Нажмите «Добавить» чтобы загрузить звуки</div></div>';
    return;
  }

  var grid = document.createElement('div');
  grid.className = 'sounds-grid';

  list.forEach(function(s, i) {
    var color = s.color || sbColorFor(i);
    var card = document.createElement('div');
    card.className = 'sound-card';
    card.id = 'sc-' + s.id;
    card.innerHTML =
      '<div class="sound-card-top" style="background:' + color + '"></div>' +
      '<div class="sound-play-overlay">▶</div>' +
      '<div class="sound-card-body">' +
        '<div class="sound-card-icon">🔊</div>' +
        '<div class="sound-card-name">' + s.name + '</div>' +
        '<div class="sound-wave">' +
          [4,8,14,18,10,16,6,12].map(function(h) {
            return '<div class="sound-wave-bar" style="height:' + h + 'px"></div>';
          }).join('') +
        '</div>' +
        '<div class="sound-card-duration" id="sd-' + s.id + '">—</div>' +
      '</div>' +
      '<div class="sound-card-footer">' +
        '<span style="font-size:11px;color:var(--text-muted)">🔉</span>' +
        '<input class="sound-vol-slider" type="range" min="0" max="100" value="' + Math.round((s.volume||1)*100) + '">' +
        '<button class="sound-del-btn" title="Удалить">🗑</button>' +
      '</div>';

    // клик по карточке = воспроизвести / остановить
    card.addEventListener('click', function(e) {
      if (e.target.classList.contains('sound-del-btn') ||
          e.target.classList.contains('sound-vol-slider')) return;
      sbToggle(s.id, s.path, s.volume || 1);
    });

    // громкость карточки
    card.querySelector('.sound-vol-slider').addEventListener('input', function(e) {
      e.stopPropagation();
      var vol = parseInt(this.value) / 100;
      s.volume = vol;
      if (sbAudio[s.id]) sbAudio[s.id].volume = vol * sbMasterVol;
      sbSaveLater();
    });
    card.querySelector('.sound-vol-slider').addEventListener('click', function(e) { e.stopPropagation(); });

    // удалить
    card.querySelector('.sound-del-btn').addEventListener('click', function(e) {
      e.stopPropagation();
      sbRemove(s.id);
    });

    grid.appendChild(card);

    // загружаем длительность
    sbGetDuration(s.path, s.id);
  });

  // карточка "добавить"
  var addCard = document.createElement('div');
  addCard.className = 'sb-add-card';
  addCard.innerHTML = '<div class="add-icon">➕</div><div class="add-text">Добавить звук</div>';
  addCard.addEventListener('click', sbAdd);
  grid.appendChild(addCard);

  body.innerHTML = '';
  body.appendChild(grid);
}

async function sbGetDuration(filePath, id) {
  try {
    var url = await invoke('pathToUrl', filePath);
    var a = new Audio();
    a.preload = 'metadata';
    a.src = url;
    a.addEventListener('loadedmetadata', function() {
      var dur = a.duration;
      var el = document.getElementById('sd-' + id);
      if (el && isFinite(dur)) {
        var m = Math.floor(dur / 60), s = Math.floor(dur % 60);
        el.textContent = m + ':' + String(s).padStart(2,'0');
      }
    });
  } catch(e) {}
}

async function sbToggle(id, filePath, cardVol) {
  if (sbAudio[id]) { sbStop(id); return; }
  try {
    var url  = await invoke('pathToUrl', filePath);
    var vol  = Math.min(1, (cardVol || 1) * sbMasterVol);
    var list = [];
    var endedFired = false;

    function onEnded() { if (!endedFired) { endedFired = true; sbStop(id); } }

    // ── 1. CABLE INPUT → Discord слышит ──────────────────────
    if (sbSelectedDevice) {
      var aCable = new Audio();
      aCable.src = url;
      aCable.volume = vol;
      try { await aCable.setSinkId(sbSelectedDevice); } catch(e) {}
      aCable.addEventListener('ended', onEnded);
      aCable.addEventListener('error', function() { sbStop(id); toast('Ошибка файла', 'error'); });
      aCable.play().catch(function(err) { toast('Воспроизведение: ' + err.message, 'error'); });
      list.push(aCable);
    }

    // ── 2. МОНИТОР → ты сам слышишь ──────────────────────────
    var monDev = sbMonitorDevice;
    if (monDev !== sbSelectedDevice || !sbSelectedDevice) {
      var aMon = new Audio();
      aMon.src = url;
      aMon.volume = Math.min(1, vol * Math.max(0.01, sbMonitorVol));
      if (monDev) { try { await aMon.setSinkId(monDev); } catch(e) {} }
      if (!sbSelectedDevice) aMon.addEventListener('ended', onEnded);
      aMon.play().catch(function() {});
      list.push(aMon);
    }

    // Фолбек
    if (!list.length) {
      var aFb = new Audio(url);
      aFb.volume = vol;
      aFb.addEventListener('ended', onEnded);
      aFb.play().catch(function() {});
      list.push(aFb);
    }

    sbAudio[id] = list;
    var card = document.getElementById('sc-' + id);
    if (card) card.classList.add('playing');
  } catch(e) {
    toast('Ошибка: ' + e.message, 'error');
  }
}

function sbStop(id) {
  var list = sbAudio[id];
  if (list) {
    (Array.isArray(list) ? list : [list]).forEach(function(a) {
      try { a.pause(); a.currentTime = 0; } catch(e) {}
    });
    delete sbAudio[id];
  }
  var card = document.getElementById('sc-' + id);
  if (card) card.classList.remove('playing');
}

function sbStopAll() {
  Object.keys(sbAudio).forEach(function(id) { sbStop(id); });
  toast('Все звуки остановлены', 'info');
}

function sbRemove(id) {
  sbStop(id);
  sbSounds = sbSounds.filter(function(s) { return s.id !== id; });
  invoke('saveSoundboard', sbSounds);
  renderSoundboard(sbSounds);
  updateSbCount();
}

var sbSaveTimer = null;
function sbSaveLater() {
  clearTimeout(sbSaveTimer);
  sbSaveTimer = setTimeout(function() { invoke('saveSoundboard', sbSounds); }, 800);
}

async function sbAdd() {
  try {
    var result = await invoke('openSoundDialog');
    if (result.canceled || !result.filePaths.length) return;
    var added = 0;
    result.filePaths.forEach(function(fp, i) {
      var name = fp.split(/[\\/]/).pop().replace(/\.[^.]+$/, '');
      var id   = 'snd_' + Date.now() + '_' + i;
      var color = sbColorFor(sbSounds.length + i);
      sbSounds.push({ id: id, name: name, path: fp, volume: 1, color: color });
      added++;
    });
    await invoke('saveSoundboard', sbSounds);
    renderSoundboard(sbSounds);
    updateSbCount();
    toast('Добавлено ' + added + ' звук(ов)', 'success');
  } catch(e) { toast('Ошибка: ' + e.message, 'error'); }
}

// мастер громкость
document.getElementById('sb-master-vol')?.addEventListener('input', function() {
  sbMasterVol = parseInt(this.value) / 100;
  var el = document.getElementById('sb-master-val');
  if (el) el.textContent = this.value + '%';
  // обновить громкость всех играющих звуков
  Object.keys(sbAudio).forEach(function(id) {
    var s = sbSounds.find(function(x) { return x.id === id; });
    if (s && sbAudio[id]) sbAudio[id].volume = Math.min(1, (s.volume || 1) * sbMasterVol);
  });
});

document.getElementById('sb-stop-all')?.addEventListener('click', sbStopAll);
document.getElementById('sb-add-btn')?.addEventListener('click', sbAdd);

document.getElementById('sounds-search')?.addEventListener('input', function() {
  var q = this.value.toLowerCase().trim();
  renderSoundboard(q ? sbSounds.filter(function(s) { return s.name.toLowerCase().indexOf(q) !== -1; }) : sbSounds);
});

// ═══════════════════════════════════════════════════
// INIT
// ═══════════════════════════════════════════════════
window.addEventListener('DOMContentLoaded', function() {
  setTimeout(function() {
    if (!window.api) {
      var body = document.getElementById('apps-panel-body');
      if (body) body.innerHTML = '<div class="empty-state"><div class="empty-icon">⚠️</div>' +
        '<div class="empty-text">Ошибка: API не загружен.<br>Нажмите F12 → Console для деталей.</div></div>';
      return;
    }
    loadApps();
    loadSavedScripts();
  }, 150);
});
