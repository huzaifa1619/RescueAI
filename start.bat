@echo off
setlocal EnableExtensions
if not defined RESCUEAI_BACKEND_PORT set "RESCUEAI_BACKEND_PORT=8000"
if not defined RESCUEAI_FRONTEND_PORT set "RESCUEAI_FRONTEND_PORT=5175"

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

powershell.exe -NoProfile -NonInteractive -Command "try { $ports = @($env:RESCUEAI_BACKEND_PORT, $env:RESCUEAI_FRONTEND_PORT); foreach ($port in $ports) { if ($port -notmatch '^[1-9][0-9]{3,4}$' -or [int]$port -lt 1024 -or [int]$port -gt 65535) { throw 'Specify ports as integers from 1024 to 65535.' } }; if ($ports[0] -eq $ports[1]) { throw 'The backend and frontend need different ports.' }; $busy = [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners() | Where-Object { [string]$_.Port -in $ports } | Select-Object -ExpandProperty Port -Unique; if ($busy) { Write-Host ('ERROR: Port already in use: ' + ($busy -join ', ') + '. Close the existing server or select free ports and try again.'); exit 1 } } catch { Write-Host ('ERROR: Could not check server ports. ' + $_.Exception.Message); exit 1 }"
if errorlevel 1 goto failed

if not "%RESCUEAI_BACKEND_PORT%"=="8000" set "VITE_API_BASE_URL=http://localhost:%RESCUEAI_BACKEND_PORT%"
rem FastAPI already allows port 5173 for standalone Vite runs.
if not "%RESCUEAI_FRONTEND_PORT%"=="5173" (
    if defined RESCUEAI_FRONTEND_ORIGINS (
        set "RESCUEAI_FRONTEND_ORIGINS=%RESCUEAI_FRONTEND_ORIGINS%,http://localhost:%RESCUEAI_FRONTEND_PORT%,http://127.0.0.1:%RESCUEAI_FRONTEND_PORT%"
    ) else (
        set "RESCUEAI_FRONTEND_ORIGINS=http://localhost:%RESCUEAI_FRONTEND_PORT%,http://127.0.0.1:%RESCUEAI_FRONTEND_PORT%"
    )
)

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
    call :ready http://127.0.0.1:%RESCUEAI_BACKEND_PORT%/api/health
    if not errorlevel 1 (
        call :ready http://localhost:%RESCUEAI_FRONTEND_PORT%/
        if not errorlevel 1 goto open_browser
    )
    ping.exe -n 2 127.0.0.1 >nul
)

call :ready http://127.0.0.1:%RESCUEAI_BACKEND_PORT%/api/health
if errorlevel 1 echo ERROR: FastAPI did not respond on port %RESCUEAI_BACKEND_PORT%. Check the RescueAI Backend terminal.
call :ready http://localhost:%RESCUEAI_FRONTEND_PORT%/
if errorlevel 1 echo ERROR: Vite did not respond on port %RESCUEAI_FRONTEND_PORT%. Check the RescueAI Frontend terminal.
echo ERROR: Startup readiness timed out.
goto failed

:open_browser
echo Both servers are ready. Opening http://localhost:%RESCUEAI_FRONTEND_PORT%/ ...
start "" "http://localhost:%RESCUEAI_FRONTEND_PORT%/"
if errorlevel 1 (
    echo ERROR: Could not open the default browser. Open http://localhost:%RESCUEAI_FRONTEND_PORT%/ manually.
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
".venv\Scripts\python.exe" -m uvicorn app.main:app --host 127.0.0.1 --port %RESCUEAI_BACKEND_PORT%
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
call npm.cmd run dev -- --port %RESCUEAI_FRONTEND_PORT% --strictPort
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
