@echo off
setlocal EnableExtensions

if /i "%~1"=="--backend" goto backend
if /i "%~1"=="--frontend" goto frontend

if not exist "%~dp0backend\.venv\Scripts\python.exe" (
    echo ERROR: The backend virtual environment is missing. Follow the setup in README.md.
    goto failed
)
if not exist "%~dp0frontend\node_modules\.bin\vite.cmd" (
    echo ERROR: Frontend dependencies are missing. Run npm.cmd --prefix frontend ci from the project root.
    goto failed
)
where node.exe >nul 2>&1
if errorlevel 1 (
    echo ERROR: Node.js was not found on PATH. Install a supported version from README.md.
    goto failed
)
where npm.cmd >nul 2>&1
if errorlevel 1 (
    echo ERROR: npm.cmd was not found on PATH. Check the Node.js and npm installation.
    goto failed
)
if not exist "%SystemRoot%\System32\curl.exe" (
    echo ERROR: Windows curl.exe was not found. It is needed to check server readiness.
    goto failed
)

powershell.exe -NoProfile -NonInteractive -Command "try { $busy = [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners() | Where-Object { $_.Port -in 8000,5173 } | Select-Object -ExpandProperty Port -Unique; if ($busy) { Write-Host ('ERROR: Port already in use: ' + ($busy -join ', ') + '. Stop the existing server and try again.'); exit 1 } } catch { Write-Host ('ERROR: Could not check server ports. ' + $_.Exception.Message); exit 1 }"
if errorlevel 1 goto failed

echo Starting RescueAI in two terminal windows...
start "RescueAI Backend" "%ComSpec%" /d /c call "%~f0" --backend
if errorlevel 1 (
    echo ERROR: Could not open the RescueAI Backend terminal.
    goto failed
)
start "RescueAI Frontend" "%ComSpec%" /d /c call "%~f0" --frontend
if errorlevel 1 (
    echo ERROR: Could not open the RescueAI Frontend terminal.
    goto failed
)

echo Waiting for FastAPI and Vite to respond...
for /l %%A in (1,1,30) do (
    call :ready http://127.0.0.1:8000/api/health
    if not errorlevel 1 (
        call :ready http://localhost:5173/
        if not errorlevel 1 goto open_browser
    )
    ping.exe -n 2 127.0.0.1 >nul
)

call :ready http://127.0.0.1:8000/api/health
if errorlevel 1 echo ERROR: FastAPI did not respond on port 8000. Check the RescueAI Backend terminal.
call :ready http://localhost:5173/
if errorlevel 1 echo ERROR: Vite did not respond on port 5173. Check the RescueAI Frontend terminal.
echo ERROR: Startup readiness timed out.
goto failed

:open_browser
echo Both servers are ready. Opening http://localhost:5173/ ...
start "" "http://localhost:5173/"
if errorlevel 1 (
    echo ERROR: Could not open the default browser. Open http://localhost:5173/ manually.
    goto failed
)
exit /b 0

:ready
"%SystemRoot%\System32\curl.exe" --noproxy "*" --fail --silent --max-time 1 --output NUL "%~1"
exit /b %errorlevel%

:backend
pushd "%~dp0backend" || (
    echo ERROR: Could not enter the backend directory.
    goto failed
)
".venv\Scripts\python.exe" -m uvicorn app.main:app --host 127.0.0.1 --port 8000
if errorlevel 1 (
    echo ERROR: FastAPI failed. Review the error above.
    goto failed
)
exit /b 0

:frontend
pushd "%~dp0frontend" || (
    echo ERROR: Could not enter the frontend directory.
    goto failed
)
call npm.cmd run dev -- --port 5173 --strictPort
if errorlevel 1 (
    echo ERROR: Vite failed. Review the error above.
    goto failed
)
exit /b 0

:failed
echo(
echo Press any key to close this launcher window.
pause >nul
exit /b 1
