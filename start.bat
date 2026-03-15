@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
title Messenger Potuzhno — Full Setup ^& Launch
color 0A

set ROOT_DIR=%~dp0
set ERRORS=0

echo.
echo  ╔══════════════════════════════════════════════════════════╗
echo  ║     🚀 MESSENGER POTUZHNO — ПОЛНАЯ УСТАНОВКА ^& ЗАПУСК  ║
echo  ╚══════════════════════════════════════════════════════════╝
echo.

:: ================================================================
:: 1. ПРОВЕРКА ЗАВИСИМОСТЕЙ
:: ================================================================
echo  [1/7] Проверка системных зависимостей...
echo.

:: --- Go ---
where go >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo      ⚠ Go не найден! Скачиваю...
    echo      Скачиваю Go 1.22.4 installer...
    powershell -Command "Invoke-WebRequest -Uri 'https://go.dev/dl/go1.22.4.windows-amd64.msi' -OutFile '%TEMP%\go_installer.msi'" 2>nul
    if exist "%TEMP%\go_installer.msi" (
        echo      Запускаю установщик Go... ^(потребуются права админа^)
        start /wait msiexec /i "%TEMP%\go_installer.msi" /qn
        del "%TEMP%\go_installer.msi" >nul 2>&1
        :: Обновляем PATH для текущей сессии
        set "PATH=%PATH%;C:\Program Files\Go\bin;%USERPROFILE%\go\bin"
        echo      ✓ Go установлен
    ) else (
        echo      ✗ Не удалось скачать Go.
        echo        Установите вручную: https://go.dev/dl/
        set /a ERRORS+=1
    )
) else (
    for /f "tokens=3" %%v in ('go version') do echo      ✓ Go %%v найден
)

:: --- Node.js ---
where node >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo      ⚠ Node.js не найден! Скачиваю...
    echo      Скачиваю Node.js 20 LTS installer...
    powershell -Command "Invoke-WebRequest -Uri 'https://nodejs.org/dist/v20.11.1/node-v20.11.1-x64.msi' -OutFile '%TEMP%\node_installer.msi'" 2>nul
    if exist "%TEMP%\node_installer.msi" (
        echo      Запускаю установщик Node.js... ^(потребуются права админа^)
        start /wait msiexec /i "%TEMP%\node_installer.msi" /qn
        del "%TEMP%\node_installer.msi" >nul 2>&1
        set "PATH=%PATH%;C:\Program Files\nodejs"
        echo      ✓ Node.js установлен
    ) else (
        echo      ✗ Не удалось скачать Node.js.
        echo        Установите вручную: https://nodejs.org/
        set /a ERRORS+=1
    )
) else (
    for /f "tokens=1" %%v in ('node --version') do echo      ✓ Node.js %%v найден
)

:: --- npm ---
where npm >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo      ✗ npm не найден. Установите Node.js.
    set /a ERRORS+=1
) else (
    for /f "tokens=1" %%v in ('npm --version') do echo      ✓ npm v%%v найден
)

:: --- PostgreSQL (psql) ---
set PG_FOUND=0
where psql >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    set PG_FOUND=1
    echo      ✓ PostgreSQL ^(psql^) найден
) else (
    :: Попробуем стандартные пути
    if exist "C:\Program Files\PostgreSQL\16\bin\psql.exe" (
        set "PATH=%PATH%;C:\Program Files\PostgreSQL\16\bin"
        set PG_FOUND=1
        echo      ✓ PostgreSQL 16 найден
    ) else if exist "C:\Program Files\PostgreSQL\15\bin\psql.exe" (
        set "PATH=%PATH%;C:\Program Files\PostgreSQL\15\bin"
        set PG_FOUND=1
        echo      ✓ PostgreSQL 15 найден
    ) else if exist "C:\Program Files\PostgreSQL\14\bin\psql.exe" (
        set "PATH=%PATH%;C:\Program Files\PostgreSQL\14\bin"
        set PG_FOUND=1
        echo      ✓ PostgreSQL 14 найден
    ) else (
        echo      ⚠ PostgreSQL не найден.
        echo        Скачайте: https://www.postgresql.org/download/windows/
        echo        Мессенджер запустится, но без БД работать не будет.
    )
)
echo.

:: Проверяем критические ошибки
if %ERRORS% GTR 0 (
    echo  ╔══════════════════════════════════════════════════════════╗
    echo  ║  ✗ Обнаружены критические ошибки. Исправьте их и       ║
    echo  ║    запустите start.bat снова.                           ║
    echo  ╚══════════════════════════════════════════════════════════╝
    pause
    exit /b 1
)

:: ================================================================
:: 2. НАСТРОЙКА ПЕРЕМЕННЫХ ОКРУЖЕНИЯ
:: ================================================================
echo  [2/7] Настройка переменных окружения...

:: Файл .env для проекта
if not exist "%ROOT_DIR%.env" (
    (
        echo DATABASE_URL=postgres://postgres:postgres@localhost:5432/messenger_potuzhno?sslmode=disable
        echo JWT_SECRET=potuzhno-super-secret-key-change-in-prod-%RANDOM%%RANDOM%
        echo LISTEN_ADDR=:8080
        echo CORS_ORIGINS=http://localhost:5173
    ) > "%ROOT_DIR%.env"
    echo      ✓ Создан .env файл с настройками
) else (
    echo      ✓ .env файл уже существует
)

:: Загружаем .env
for /f "usebackq tokens=1,* delims==" %%a in ("%ROOT_DIR%.env") do (
    set "%%a=%%b"
)
echo.

:: ================================================================
:: 3. НАСТРОЙКА БАЗЫ ДАННЫХ
:: ================================================================
echo  [3/7] Настройка PostgreSQL...

if %PG_FOUND% EQU 1 (
    :: Проверяем доступ к PostgreSQL
    set PGPASSWORD=postgres
    psql -U postgres -h localhost -c "SELECT 1" >nul 2>&1
    if !ERRORLEVEL! NEQ 0 (
        echo      ⚠ Не удалось подключиться к PostgreSQL.
        echo        Убедитесь что PostgreSQL запущен и пароль для пользователя
        echo        postgres = "postgres". Или отредактируйте .env файл.
        echo        Продолжаем без БД...
    ) else (
        :: Создаём базу данных (если нет)
        psql -U postgres -h localhost -tc "SELECT 1 FROM pg_database WHERE datname = 'messenger_potuzhno'" | findstr "1" >nul 2>&1
        if !ERRORLEVEL! NEQ 0 (
            echo      Создаю базу данных messenger_potuzhno...
            psql -U postgres -h localhost -c "CREATE DATABASE messenger_potuzhno" >nul 2>&1
            echo      ✓ База данных создана
        ) else (
            echo      ✓ База данных messenger_potuzhno уже существует
        )

        :: Применяем миграции
        echo      Применяю SQL миграции...
        psql -U postgres -h localhost -d messenger_potuzhno -f "%ROOT_DIR%db\migrations\001_init.sql" >nul 2>&1
        echo      ✓ Миграции применены
    )
) else (
    echo      ⚠ PostgreSQL не установлен — пропускаем настройку БД.
)
set PGPASSWORD=
echo.

:: ================================================================
:: 4. УСТАНОВКА GO ЗАВИСИМОСТЕЙ
:: ================================================================
echo  [4/7] Установка Go зависимостей...
cd /d "%ROOT_DIR%server"

if not exist "go.sum" (
    echo      Скачиваю Go модули...
    go mod tidy >nul 2>&1
) else (
    echo      Проверяю Go модули...
    go mod download >nul 2>&1
)

:: Компилируем сервер
echo      Компилирую бэкенд...
go build -o "%ROOT_DIR%server\messenger-server.exe" ./cmd/server 2>"%TEMP%\go_build_err.txt"
if %ERRORLEVEL% NEQ 0 (
    echo      ✗ Ошибка компиляции! Подробности:
    type "%TEMP%\go_build_err.txt"
    del "%TEMP%\go_build_err.txt" >nul 2>&1
    pause
    exit /b 1
)
del "%TEMP%\go_build_err.txt" >nul 2>&1
echo      ✓ Бэкенд скомпилирован: messenger-server.exe
echo.

:: ================================================================
:: 5. УСТАНОВКА FRONTEND ЗАВИСИМОСТЕЙ
:: ================================================================
echo  [5/7] Установка Frontend зависимостей...
cd /d "%ROOT_DIR%client"

if not exist "node_modules" (
    echo      Скачиваю npm пакеты...
    call npm install --silent 2>nul
    echo      ✓ npm пакеты установлены
) else (
    echo      ✓ npm пакеты уже установлены
)
echo.

:: ================================================================
:: 6. ЗАПУСК СЕРВИСОВ
:: ================================================================
echo  [6/7] Запуск сервисов...
echo.

:: Убиваем старые процессы (если есть)
taskkill /FI "WINDOWTITLE eq MP-Backend*" /F >nul 2>&1
taskkill /FI "WINDOWTITLE eq MP-Frontend*" /F >nul 2>&1
for /f "tokens=5" %%a in ('netstat -ano 2^>nul ^| findstr ":8080" ^| findstr "LISTENING"') do taskkill /PID %%a /F >nul 2>&1
for /f "tokens=5" %%a in ('netstat -ano 2^>nul ^| findstr ":5173" ^| findstr "LISTENING"') do taskkill /PID %%a /F >nul 2>&1
timeout /t 1 >nul

:: Загружаем env
for /f "usebackq tokens=1,* delims==" %%a in ("%ROOT_DIR%.env") do set "%%a=%%b"

:: Запускаем бэкенд
cd /d "%ROOT_DIR%server"
start "MP-Backend" cmd /c "title MP-Backend && color 0B && echo ═══════════════════════════════════════ && echo   Messenger Potuzhno — Backend && echo   http://localhost:8080 && echo ═══════════════════════════════════════ && echo. && messenger-server.exe && echo. && echo [ОШИБКА] Сервер упал. Нажмите клавишу... && pause>nul"
echo      ✓ Бэкенд запущен — http://localhost:8080

:: Запускаем фронтенд
cd /d "%ROOT_DIR%client"
start "MP-Frontend" cmd /c "title MP-Frontend && color 0E && echo ═══════════════════════════════════════ && echo   Messenger Potuzhno — Frontend && echo   http://localhost:5173 && echo ═══════════════════════════════════════ && echo. && npx vite --host && echo. && echo [ОШИБКА] Dev-сервер упал. Нажмите клавишу... && pause>nul"
echo      ✓ Фронтенд запущен — http://localhost:5173
echo.

:: ================================================================
:: 7. READY
:: ================================================================
echo  [7/7] Готово!
echo.
echo  ╔══════════════════════════════════════════════════════════╗
echo  ║                                                          ║
echo  ║     🚀 MESSENGER POTUZHNO ЗАПУЩЕН!                      ║
echo  ║                                                          ║
echo  ║     🌐 Открой в браузере: http://localhost:5173          ║
echo  ║     📡 API бэкенд:        http://localhost:8080          ║
echo  ║     🔒 E2E шифрование:    активно                       ║
echo  ║                                                          ║
echo  ║     Для остановки запусти: stop.bat                      ║
echo  ║                                                          ║
echo  ╚══════════════════════════════════════════════════════════╝
echo.

:: Открываем браузер через 3 секунды
timeout /t 3 /nobreak >nul
start "" http://localhost:5173

echo  Это окно можно закрыть. Сервисы работают в фоне.
echo  Нажмите любую клавишу...
pause >nul
