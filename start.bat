@echo off
SET ELECTRON_RUN_AS_NODE=
cd /d "%~dp0"
if exist "dist-pkg\Deck Launcher-win32-x64\Deck Launcher.exe" (
    start "" "dist-pkg\Deck Launcher-win32-x64\Deck Launcher.exe"
) else (
    node_modules\electron\dist\electron.exe .
)
