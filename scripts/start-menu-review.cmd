@echo off
cd /d "%~dp0.."
py -3 scripts\serve-menu-review.py --host 0.0.0.0 --port 8765
pause
