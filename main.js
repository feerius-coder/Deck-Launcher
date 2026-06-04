const { app, BrowserWindow, ipcMain, shell, screen, dialog } = require('electron');
const path = require('path');
const { exec, spawn } = require('child_process');
const fs = require('fs');
const os = require('os');

let mainWindow;
let systemUpdateInterval;
let isQuitting = false;

// Works both in dev (files on disk) and packaged (files in asar)
const APP_ROOT = path.join(__dirname);

function createWindow() {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;

  mainWindow = new BrowserWindow({
    width: Math.min(1400, width),
    height: Math.min(900, height),
    minWidth: 900,
    minHeight: 600,
    frame: false,
    backgroundColor: '#0a0a14',
    show: false,
    webPreferences: {
      preload: path.join(APP_ROOT, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.loadFile(path.join(APP_ROOT, 'index.html'));

  // Show window only when fully loaded (no white flash)
  mainWindow.once('ready-to-show', () => mainWindow.show());

  // F12 = DevTools
  mainWindow.webContents.on('before-input-event', (_, input) => {
    if (input.key === 'F12') mainWindow.webContents.toggleDevTools();
  });

  // Log renderer errors to console
  mainWindow.webContents.on('console-message', (_, level, msg, line) => {
    if (level >= 2) console.error(`[renderer:${line}] ${msg}`);
  });

  // Разрешаем доступ к аудиоустройствам для setSinkId и enumerateDevices
  mainWindow.webContents.session.setPermissionRequestHandler((wc, permission, callback) => {
    if (permission === 'media' || permission === 'mediaKeySystem') callback(true);
    else callback(false);
  });
  mainWindow.webContents.session.setPermissionCheckHandler((wc, permission) => {
    if (permission === 'media') return true;
    return false;
  });

  // Start live system stats (slower interval to avoid PS stacking)
  let sysUpdateRunning = false;
  systemUpdateInterval = setInterval(async () => {
    if (sysUpdateRunning || isQuitting) return;
    sysUpdateRunning = true;
    try {
      const info = await getSystemInfoData();
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('system-update', info);
      }
    } catch {}
    sysUpdateRunning = false;
  }, 3000);
}

app.whenReady().then(createWindow);

app.on('before-quit', () => { isQuitting = true; });
app.on('window-all-closed', () => {
  sbStopMicMixCleanup();
  clearInterval(systemUpdateInterval);
  app.quit();
});

// ─── WINDOW CONTROLS ─────────────────────────────────────────────────────────

ipcMain.handle('win-minimize', () => { mainWindow?.minimize(); });
ipcMain.handle('win-maximize', () => {
  if (mainWindow?.isMaximized()) mainWindow.unmaximize();
  else mainWindow?.maximize();
});
ipcMain.handle('win-close', () => { app.quit(); });

// ─── HELPERS ─────────────────────────────────────────────────────────────────

function runPS(script, timeoutMs = 8000) {
  return new Promise((resolve) => {
    const escaped = script.replace(/"/g, '\\"');
    exec(`powershell -NoProfile -NonInteractive -Command "${escaped}"`,
      { timeout: timeoutMs, windowsHide: true },
      (err, stdout) => resolve(err ? '' : stdout.trim())
    );
  });
}

function runPSFile(scriptContent, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const tmpFile = path.join(os.tmpdir(), `sdl_${Date.now()}.ps1`);
    fs.writeFileSync(tmpFile, scriptContent, 'utf8');
    exec(`powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "${tmpFile}"`,
      { timeout: timeoutMs, windowsHide: true },
      (err, stdout, stderr) => {
        try { fs.unlinkSync(tmpFile); } catch {}
        if (err) reject(new Error(stderr || err.message));
        else resolve(stdout.trim());
      }
    );
  });
}

// ─── APPS ────────────────────────────────────────────────────────────────────

ipcMain.handle('get-apps', async () => {
  const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  const programData = process.env.ProgramData || 'C:\\ProgramData';

  const startMenuPaths = [
    path.join(programData, 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
    path.join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
    path.join(os.homedir(), 'Desktop'),
    path.join(programData, 'Desktop'),
  ];

  const apps = [];
  const seen = new Set();

  function scanDir(dir, depth = 0) {
    if (depth > 3 || !fs.existsSync(dir)) return;
    try {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          scanDir(fullPath, depth + 1);
        } else if (entry.name.endsWith('.lnk') || entry.name.endsWith('.exe')) {
          const name = entry.name.replace(/\.(lnk|exe)$/i, '');
          const lname = name.toLowerCase();
          const skip = ['uninstall', 'uninst', 'setup', 'install', 'update', 'help', 'readme', 'changelog'];
          if (skip.some(s => lname.includes(s))) continue;
          if (!seen.has(lname)) {
            seen.add(lname);
            apps.push({ name, path: fullPath });
          }
        }
      }
    } catch {}
  }

  for (const p of startMenuPaths) scanDir(p);
  return apps.sort((a, b) => a.name.localeCompare(b.name));
});

ipcMain.handle('launch-app', async (_, appPath) => {
  try {
    const result = await shell.openPath(appPath);
    return { ok: !result, error: result || null };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

// ─── FILES ───────────────────────────────────────────────────────────────────

ipcMain.handle('get-drives', async () => {
  try {
    const out = await runPS('Get-PSDrive -PSProvider FileSystem | Select-Object Name,Root,@{N="Free";E={$_.Free}},@{N="Used";E={$_.Used}} | ConvertTo-Json -Compress');
    const d = JSON.parse(out);
    return Array.isArray(d) ? d : [d];
  } catch { return [{ Name: 'C', Root: 'C:\\', Free: 0, Used: 0 }]; }
});

ipcMain.handle('get-files', async (_, dir) => {
  if (!dir) return { error: 'No directory', files: [], parent: null };
  const normalized = dir.replace(/\//g, '\\');
  if (!fs.existsSync(normalized)) return { error: 'Папка не найдена: ' + normalized, files: [], parent: path.dirname(normalized) };
  try {
    const entries = fs.readdirSync(normalized, { withFileTypes: true });
    const files = [];
    for (const entry of entries) {
      const fullPath = path.join(normalized, entry.name);
      let size = 0, modified = null;
      try { const s = fs.statSync(fullPath); size = s.size; modified = s.mtime.toISOString(); } catch {}
      files.push({ name: entry.name, path: fullPath, isDir: entry.isDirectory(), size, modified, ext: path.extname(entry.name).toLowerCase() });
    }
    const dirs  = files.filter(f =>  f.isDir).sort((a, b) => a.name.localeCompare(b.name));
    const flist = files.filter(f => !f.isDir).sort((a, b) => a.name.localeCompare(b.name));
    return { files: [...dirs, ...flist], parent: path.dirname(normalized) };
  } catch (e) {
    return { error: e.message, files: [], parent: path.dirname(normalized) };
  }
});

ipcMain.handle('open-file', async (_, p) => { await shell.openPath(p); return { ok: true }; });
ipcMain.handle('open-in-explorer', async (_, p) => { shell.showItemInFolder(p); return { ok: true }; });

ipcMain.handle('delete-file', async (_, p) => {
  try {
    const s = fs.statSync(p);
    if (s.isDirectory()) fs.rmSync(p, { recursive: true, force: true });
    else fs.unlinkSync(p);
    return { ok: true };
  } catch (e) { return { ok: false, error: e.message }; }
});

ipcMain.handle('rename-file', async (_, oldP, newP) => {
  try { fs.renameSync(oldP, newP); return { ok: true }; }
  catch (e) { return { ok: false, error: e.message }; }
});

ipcMain.handle('create-folder', async (_, p) => {
  try { fs.mkdirSync(p, { recursive: true }); return { ok: true }; }
  catch (e) { return { ok: false, error: e.message }; }
});

// ─── AUDIO ───────────────────────────────────────────────────────────────────

const AUDIO_PS = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume {
  int a();int b();int c();int d();int e();int f();
  int SetMasterVolumeLevelScalar(float fLevel, System.Guid g);
  int h();
  int GetMasterVolumeLevelScalar(out float pfLevel);
  int i();int j();int k();int l();
  int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, System.Guid g);
  int GetMute([MarshalAs(UnmanagedType.Bool)] out bool pbMute);
}
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice {
  int Activate(ref System.Guid id, int clsCtx, int activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object o);
}
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator {
  int _r();
  int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice endpoint);
}
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorClass {}
"@ -ErrorAction SilentlyContinue
$en = [MMDeviceEnumeratorClass] -as [IMMDeviceEnumerator]
$dev = $null
$en.GetDefaultAudioEndpoint(0, 1, [ref]$dev) | Out-Null
$epv = $null
$iid = [System.Guid]"5CDF2C82-841E-4546-9722-0CF74078229A"
$dev.Activate([ref]$iid, 23, 0, [ref]$epv) | Out-Null
$vol2 = $epv -as [IAudioEndpointVolume]
`;

ipcMain.handle('get-volume', async () => {
  try {
    const out = await runPSFile(AUDIO_PS + `
$v = 0.0; $vol2.GetMasterVolumeLevelScalar([ref]$v) | Out-Null
$m = $false; $vol2.GetMute([ref]$m) | Out-Null
@{volume=[int]([math]::Round($v*100)); muted=[bool]$m} | ConvertTo-Json -Compress
`);
    return JSON.parse(out);
  } catch { return { volume: 50, muted: false }; }
});

ipcMain.handle('set-volume', async (_, level) => {
  const f = Math.max(0, Math.min(100, level)) / 100;
  try {
    await runPSFile(AUDIO_PS + `$vol2.SetMasterVolumeLevelScalar(${f}, [System.Guid]::Empty) | Out-Null`);
    return { ok: true };
  } catch (e) { return { ok: false, error: e.message }; }
});

ipcMain.handle('toggle-mute', async () => {
  try {
    const out = await runPSFile(AUDIO_PS + `
$m = $false; $vol2.GetMute([ref]$m) | Out-Null
$vol2.SetMute(-not $m, [System.Guid]::Empty) | Out-Null
(-not $m) | ConvertTo-Json`);
    return { muted: JSON.parse(out) };
  } catch { return { muted: false }; }
});

ipcMain.handle('get-audio-devices', async () => {
  try {
    const out = await runPS('Get-CimInstance Win32_SoundDevice | Select-Object Name,Status | ConvertTo-Json -Compress');
    const d = JSON.parse(out);
    return Array.isArray(d) ? d : [d];
  } catch { return []; }
});

// ─── SCRIPTS ─────────────────────────────────────────────────────────────────

const SCRIPTS_FILE = path.join(app.getPath('userData'), 'saved_scripts.json');

function loadScripts() {
  try { return JSON.parse(fs.readFileSync(SCRIPTS_FILE, 'utf8')); }
  catch { return []; }
}

ipcMain.handle('get-saved-scripts', () => loadScripts());

ipcMain.handle('save-script', (_, name, code, type) => {
  const scripts = loadScripts().filter(s => s.name !== name);
  scripts.push({ name, code, type: type || 'powershell', created: Date.now() });
  fs.writeFileSync(SCRIPTS_FILE, JSON.stringify(scripts, null, 2));
  return { ok: true };
});

ipcMain.handle('delete-script', (_, name) => {
  const scripts = loadScripts().filter(s => s.name !== name);
  fs.writeFileSync(SCRIPTS_FILE, JSON.stringify(scripts, null, 2));
  return { ok: true };
});

ipcMain.handle('run-script', async (_, code, type = 'powershell') => {
  return new Promise((resolve) => {
    const ext = type === 'batch' ? '.bat' : '.ps1';
    const tmpFile = path.join(os.tmpdir(), `sdl_run_${Date.now()}${ext}`);
    fs.writeFileSync(tmpFile, code, 'utf8');

    const cmd  = type === 'batch' ? 'cmd' : 'powershell';
    const args = type === 'batch'
      ? ['/c', tmpFile]
      : ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', tmpFile];

    const proc = spawn(cmd, args, { windowsHide: true });
    let output = '', errorOutput = '';

    proc.stdout.on('data', d => {
      const text = d.toString();
      output += text;
      if (mainWindow && !mainWindow.isDestroyed())
        mainWindow.webContents.send('script-output', { type: 'stdout', text });
    });
    proc.stderr.on('data', d => {
      const text = d.toString();
      errorOutput += text;
      if (mainWindow && !mainWindow.isDestroyed())
        mainWindow.webContents.send('script-output', { type: 'stderr', text });
    });
    proc.on('close', code => {
      try { fs.unlinkSync(tmpFile); } catch {}
      resolve({ ok: code === 0, output, errorOutput, exitCode: code });
    });
    proc.on('error', err => {
      try { fs.unlinkSync(tmpFile); } catch {}
      resolve({ ok: false, output: '', errorOutput: err.message, exitCode: -1 });
    });
  });
});

// ─── SYSTEM ──────────────────────────────────────────────────────────────────

async function getSystemInfoData() {
  const cpuModel = os.cpus()[0]?.model || 'Unknown';
  const totalMem = os.totalmem();
  const freeMem  = os.freemem();
  const usedMem  = totalMem - freeMem;
  const uptime   = os.uptime();

  let cpuUsage = 0;
  try {
    const out = await runPS('(Get-CimInstance Win32_Processor).LoadPercentage', 4000);
    cpuUsage = parseFloat(out) || 0;
  } catch {}

  let disks = [];
  try {
    const out = await runPS('Get-PSDrive -PSProvider FileSystem | Select-Object Name,@{N="Used";E={$_.Used}},@{N="Free";E={$_.Free}} | ConvertTo-Json -Compress', 5000);
    const d = JSON.parse(out);
    disks = Array.isArray(d) ? d : [d];
  } catch {}

  const h = Math.floor(uptime / 3600);
  const m = Math.floor((uptime % 3600) / 60);

  return {
    cpu:    { model: cpuModel, cores: os.cpus().length, usage: cpuUsage },
    memory: { total: totalMem, used: usedMem, free: freeMem, percent: Math.round((usedMem/totalMem)*100) },
    uptime: `${h}ч ${m}м`,
    platform: os.platform(), arch: os.arch(), hostname: os.hostname(),
    disks,
  };
}

ipcMain.handle('get-system-info', getSystemInfoData);

ipcMain.handle('get-processes', async () => {
  try {
    const out = await runPS('Get-Process | Sort-Object CPU -Descending | Select-Object -First 30 Name,Id,@{N="CPU";E={[math]::Round($_.CPU,1)}},@{N="RAM";E={[math]::Round($_.WorkingSet/1MB,1)}} | ConvertTo-Json -Compress', 8000);
    const d = JSON.parse(out);
    return Array.isArray(d) ? d : [d];
  } catch { return []; }
});

ipcMain.handle('kill-process', async (_, pid) => {
  await runPS(`Stop-Process -Id ${pid} -Force -ErrorAction SilentlyContinue`);
  return { ok: true };
});

ipcMain.handle('system-power', async (_, action) => {
  const cmds = {
    shutdown:  'Stop-Computer -Force',
    restart:   'Restart-Computer -Force',
    sleep:     'Add-Type -Assembly System.Windows.Forms; [System.Windows.Forms.Application]::SetSuspendState("Suspend",$false,$false)',
    lock:      'rundll32.exe user32.dll,LockWorkStation',
    hibernate: 'shutdown /h',
  };
  if (cmds[action]) {
    exec(`powershell -Command "${cmds[action]}"`);
    return { ok: true };
  }
  return { ok: false, error: 'Unknown action' };
});

ipcMain.handle('take-screenshot', async () => {
  const outPath = path.join(os.homedir(), 'Pictures', `screenshot_${Date.now()}.png`);
  await runPSFile(`
Add-Type -Assembly System.Windows.Forms
Add-Type -Assembly System.Drawing
$b = [System.Drawing.Bitmap]::new([System.Windows.Forms.Screen]::PrimaryScreen.Bounds.Width,[System.Windows.Forms.Screen]::PrimaryScreen.Bounds.Height)
$g = [System.Drawing.Graphics]::FromImage($b)
$g.CopyFromScreen(0,0,0,0,$b.Size)
$b.Save('${outPath.replace(/\\/g,'/')}')
$g.Dispose(); $b.Dispose()
`);
  return { ok: true, path: outPath };
});

// ─── SOUNDBOARD ───────────────────────────────────────────────────────────────

const SOUNDBOARD_FILE = path.join(app.getPath('userData'), 'soundboard.json');

function loadSoundboard() {
  try { return JSON.parse(fs.readFileSync(SOUNDBOARD_FILE, 'utf8')); }
  catch { return []; }
}

ipcMain.handle('get-soundboard', () => loadSoundboard());

ipcMain.handle('save-soundboard', (_, sounds) => {
  fs.writeFileSync(SOUNDBOARD_FILE, JSON.stringify(sounds, null, 2));
  return { ok: true };
});

ipcMain.handle('open-sound-dialog', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Добавить звуки',
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Аудио', extensions: ['mp3','wav','ogg','flac','m4a','aac','wma','opus'] },
      { name: 'Все файлы', extensions: ['*'] },
    ],
  });
  return result; // { canceled, filePaths }
});

// Конвертируем абсолютный путь в file:// URL для HTML5 Audio
ipcMain.handle('path-to-url', (_, filePath) => {
  const normalized = filePath.replace(/\\/g, '/');
  return 'file:///' + normalized;
});

// ─── AUTOSTART ────────────────────────────────────────────────────────────────

ipcMain.handle('get-autostart', () => {
  try {
    const s = app.getLoginItemSettings({ path: process.execPath });
    return { enabled: s.openAtLogin };
  } catch { return { enabled: false }; }
});

ipcMain.handle('set-autostart', (_, enable) => {
  try {
    app.setLoginItemSettings({
      openAtLogin: enable,
      path: process.execPath,
      args: [],
    });
    return { ok: true, enabled: enable };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

// Заглушка — реальная очистка в renderer, здесь только для quit-хука
function sbStopMicMixCleanup() {}
