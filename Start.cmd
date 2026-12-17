@echo off
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
    uv sync --frozen --python 3.12
    if errorlevel 1 goto failed
)
".venv\Scripts\python.exe" -X utf8 launch.py
if not errorlevel 1 exit /b 0
:failed
pause
exit /b 1
