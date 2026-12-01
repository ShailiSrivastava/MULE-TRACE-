@echo off
setlocal EnableExtensions EnableDelayedExpansion
title MuleTrace Launcher
set "ROOT=%~dp0"
cd /d "%ROOT%"

echo.
echo ========================================
echo   MuleTrace local development launcher
echo ========================================
echo.

if not exist ".env" (
    copy ".env.example" ".env" >nul
    echo Created the root .env template.
    echo Fill in POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB,
    echo REDIS_PASSWORD, and JWT_SECRET_KEY, then run this file again.
    echo The .env file is private and will not be displayed by this script.
    pause
    exit /b 1
)

if not exist "frontend\.env" (
    copy "frontend\.env.example" "frontend\.env" >nul
    echo Created frontend\.env with the local API URL.
)

where docker >nul 2>&1
if errorlevel 1 goto no_docker
docker info >nul 2>&1
if errorlevel 1 goto docker_engine_unavailable

where python >nul 2>&1
if errorlevel 1 goto no_python
where npm >nul 2>&1
if errorlevel 1 goto no_npm

set "API_PORT=8000"
for /f "tokens=1,* delims==" %%A in ('findstr /B "API_PORT=" .env 2^>nul') do if not "%%B"=="" set "API_PORT=%%B"
powershell -NoProfile -ExecutionPolicy Bypass -File "%ROOT%scripts\check-muletrace-local.ps1" -ApiPort "%API_PORT%" -FrontendPort "5173"
if errorlevel 1 goto local_preflight_error

echo Checking Docker Compose configuration...
docker compose config --quiet
if errorlevel 1 goto compose_config_error

findstr /R /C:"^JWT_SECRET_KEY=." .env >nul 2>&1
if errorlevel 1 echo NOTE: Set JWT_SECRET_KEY in .env to enable authentication.

if not exist "backend\.venv\Scripts\python.exe" (
    echo Creating backend virtual environment...
    python -m venv "backend\.venv"
    if errorlevel 1 goto python_setup_error
)

set "PYTHON=%ROOT%backend\.venv\Scripts\python.exe"
"%PYTHON%" -c "import sys; raise SystemExit(0 if sys.version_info >= (3, 12) else 1)" >nul 2>&1
if errorlevel 1 goto python_version_error

"%PYTHON%" -c "import fastapi, sqlalchemy, psycopg2, redis, celery" >nul 2>&1
if errorlevel 1 (
    echo Installing backend dependencies from backend\requirements.txt...
    "%PYTHON%" -m pip install -r "backend\requirements.txt"
    if errorlevel 1 goto python_setup_error
)

if not exist "frontend\node_modules\.bin\vite.cmd" (
    echo Installing frontend dependencies from package-lock.json...
    pushd "frontend"
    call npm ci
    if errorlevel 1 goto npm_setup_error
    popd
)

echo Checking MuleTrace persistent volumes...
docker volume inspect mule-trace_postgres_data >nul 2>&1
if errorlevel 1 (
    echo Creating missing MuleTrace PostgreSQL volume: mule-trace_postgres_data
    docker volume create mule-trace_postgres_data >nul
    if errorlevel 1 goto docker_volume_error
)
docker volume inspect mule-trace_redis_data >nul 2>&1
if errorlevel 1 (
    echo Creating missing MuleTrace Redis volume: mule-trace_redis_data
    docker volume create mule-trace_redis_data >nul
    if errorlevel 1 goto docker_volume_error
)

echo Starting PostgreSQL and Redis...
docker compose up -d postgres redis
if errorlevel 1 goto docker_start_error

set /a WAIT_COUNT=0
:wait_for_services
set "PG_HEALTH="
set "REDIS_HEALTH="
for /f "delims=" %%H in ('docker inspect --format "{{.State.Health.Status}}" muletrace-postgres 2^>nul') do set "PG_HEALTH=%%H"
for /f "delims=" %%H in ('docker inspect --format "{{.State.Health.Status}}" muletrace-redis 2^>nul') do set "REDIS_HEALTH=%%H"
if /I "!PG_HEALTH!"=="healthy" if /I "!REDIS_HEALTH!"=="healthy" goto services_ready
set /a WAIT_COUNT+=1
if !WAIT_COUNT! GEQ 60 goto service_health_timeout
echo Waiting for services... PostgreSQL=!PG_HEALTH! Redis=!REDIS_HEALTH!
timeout /t 5 /nobreak >nul
goto wait_for_services

:services_ready
echo PostgreSQL and Redis are healthy.
echo Applying additive database migrations...
pushd "backend"
"%PYTHON%" -m alembic upgrade head
set "MIGRATION_RESULT=!ERRORLEVEL!"
popd
if not "!MIGRATION_RESULT!"=="0" goto migration_error

echo Starting MuleTrace API, worker, scheduler, and frontend...
start "MuleTrace API" /D "%ROOT%backend" cmd /k ""%PYTHON%" run.py"
start "MuleTrace Worker" /D "%ROOT%backend" cmd /k ""%PYTHON%" -m celery -A app.tasks.celery_app:celery_app worker --pool=solo --queues=muletrace.analysis,muletrace.maintenance --loglevel=INFO"
start "MuleTrace Beat" /D "%ROOT%backend" cmd /k ""%PYTHON%" -m celery -A app.tasks.celery_app:celery_app beat --loglevel=INFO"
start "MuleTrace Frontend" /D "%ROOT%frontend" cmd /k "npm run dev"

set /a WAIT_COUNT=0
:wait_for_api
curl.exe --fail --silent --max-time 2 "http://127.0.0.1:%API_PORT%/health/ready" >nul 2>&1
if not errorlevel 1 (
    set /a WAIT_COUNT=0
    goto wait_for_frontend
)
set /a WAIT_COUNT+=1
if !WAIT_COUNT! GEQ 30 goto api_health_timeout
echo Waiting for API readiness at 127.0.0.1:%API_PORT%...
timeout /t 2 /nobreak >nul
goto wait_for_api

:wait_for_frontend
curl.exe --fail --silent --max-time 2 "http://127.0.0.1:5173/" >nul 2>&1
if not errorlevel 1 goto launch_complete
set /a WAIT_COUNT+=1
if !WAIT_COUNT! GEQ 60 goto frontend_health_timeout
echo Waiting for frontend at http://localhost:5173...
timeout /t 2 /nobreak >nul
goto wait_for_frontend

:launch_complete
echo.
echo MuleTrace is ready.
echo Frontend:  http://localhost:5173
echo API docs:  http://127.0.0.1:%API_PORT%/docs
echo Liveness:  http://127.0.0.1:%API_PORT%/health/live
echo Readiness: http://127.0.0.1:%API_PORT%/health/ready
start "" "http://localhost:5173"
echo.
echo Keep the MuleTrace windows open while using the application.
echo Close each window with Ctrl+C when you want to stop its process.
echo Docker volumes are preserved. Do not use docker compose down -v.
pause
exit /b 0

:no_docker
echo ERROR: Docker CLI was not found. Install Docker Desktop and try again.
goto failed

:docker_engine_unavailable
echo ERROR: Docker Desktop is not running or this terminal cannot access its engine.
echo Start Docker Desktop, wait for it to finish starting, and retry.
goto failed

:no_python
echo ERROR: Python was not found on PATH. Install Python 3.12 or newer and retry.
goto failed

:no_npm
echo ERROR: npm was not found on PATH. Install Node.js 18 or newer and retry.
goto failed

:compose_config_error
echo ERROR: Docker Compose configuration failed. Check required values in the root .env file.
goto failed

:python_version_error
echo ERROR: The backend virtual environment must use Python 3.12 or newer.
echo If it was created with an older Python version, recreate backend\.venv with Python 3.12+.
goto failed

:python_setup_error
echo ERROR: Backend setup failed. Check Python and package installation output.
goto failed

:npm_setup_error
popd
echo ERROR: Frontend dependency installation failed. Check npm output.
goto failed

:docker_volume_error
echo ERROR: Could not verify or create a MuleTrace named volume.
goto failed

:docker_start_error
echo ERROR: PostgreSQL or Redis could not be started. Review Docker Desktop and Compose output.
goto failed

:service_health_timeout
echo ERROR: PostgreSQL and Redis did not both become healthy within five minutes.
echo Inspect them with: docker compose ps
goto failed

:migration_error
echo ERROR: Alembic migration failed. Review the backend output and database configuration.
goto failed

:api_health_timeout
echo ERROR: API readiness did not succeed. Check the MuleTrace API window and Docker services.
echo Readiness URL: http://127.0.0.1:%API_PORT%/health/ready
goto failed

:frontend_health_timeout
echo ERROR: Frontend did not respond at http://localhost:5173.
echo Check the MuleTrace Frontend window and npm output.
goto failed

:local_preflight_error
echo ERROR: A MuleTrace process is already running or an API/frontend port is unavailable.
echo Close the existing MuleTrace application windows or free the reported port, then retry.
goto failed

:failed
echo.
pause
exit /b 1
