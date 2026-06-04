const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  // Window controls
  winMinimize: () => ipcRenderer.invoke('win-minimize'),
  winMaximize: () => ipcRenderer.invoke('win-maximize'),
  winClose:    () => ipcRenderer.invoke('win-close'),

  // Apps
  getApps:    ()        => ipcRenderer.invoke('get-apps'),
  launchApp:  (p)       => ipcRenderer.invoke('launch-app', p),

  // Files
  getFiles:      (dir)        => ipcRenderer.invoke('get-files', dir),
  openFile:      (p)          => ipcRenderer.invoke('open-file', p),
  deleteFile:    (p)          => ipcRenderer.invoke('delete-file', p),
  renameFile:    (oldP, newP) => ipcRenderer.invoke('rename-file', oldP, newP),
  createFolder:  (p)          => ipcRenderer.invoke('create-folder', p),
  getDrives:     ()           => ipcRenderer.invoke('get-drives'),
  openInExplorer:(p)          => ipcRenderer.invoke('open-in-explorer', p),

  // Audio
  getVolume:      ()      => ipcRenderer.invoke('get-volume'),
  setVolume:      (level) => ipcRenderer.invoke('set-volume', level),
  toggleMute:     ()      => ipcRenderer.invoke('toggle-mute'),
  getAudioDevices:()      => ipcRenderer.invoke('get-audio-devices'),

  // Scripts
  runScript:      (code, type) => ipcRenderer.invoke('run-script', code, type),
  getSavedScripts:()           => ipcRenderer.invoke('get-saved-scripts'),
  saveScript:     (n, c, t)    => ipcRenderer.invoke('save-script', n, c, t),
  deleteScript:   (name)       => ipcRenderer.invoke('delete-script', name),

  // System
  getSystemInfo: ()       => ipcRenderer.invoke('get-system-info'),
  systemPower:   (action) => ipcRenderer.invoke('system-power', action),
  getProcesses:  ()       => ipcRenderer.invoke('get-processes'),
  killProcess:   (pid)    => ipcRenderer.invoke('kill-process', pid),
  takeScreenshot:()       => ipcRenderer.invoke('take-screenshot'),

  // Autostart
  getAutostart: ()       => ipcRenderer.invoke('get-autostart'),
  setAutostart: (enable) => ipcRenderer.invoke('set-autostart', enable),

  // Soundboard
  getSoundboard:    ()       => ipcRenderer.invoke('get-soundboard'),
  saveSoundboard:   (sounds) => ipcRenderer.invoke('save-soundboard', sounds),
  openSoundDialog:  ()       => ipcRenderer.invoke('open-sound-dialog'),
  pathToUrl:        (p)      => ipcRenderer.invoke('path-to-url', p),

  // Events from main
  onScriptOutput: (cb) => ipcRenderer.on('script-output', (_, d) => cb(d)),
  onSystemUpdate: (cb) => ipcRenderer.on('system-update',  (_, d) => cb(d)),
  offScriptOutput:()   => ipcRenderer.removeAllListeners('script-output'),
  offSystemUpdate:()   => ipcRenderer.removeAllListeners('system-update'),
});
