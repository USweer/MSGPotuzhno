@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
title Messenger Potuzhno — Full Shutdown
color 0C

echo.
echo  ╔══════════════════════════════════════════════════════════╗
echo  ║       🛑 MESSENGER POTUZHNO — ПОЛНАЯ ОСТАНОВКА          ║
echo  ╚══════════════════════════════════════════════════════════╝
echo.

set KILLED=0

:: ================================================================
:: 1. Убиваем по заголовку окна
:: ================================================================
echo  [1/4] Закрываю серверные процессы по имени окна...

tasklist /FI "WINDOWTITLE eq MP-Backend*" /FO CSV /NH 2>nul | findstr /i "cmd.exe" >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    taskkill /FI "WINDOWTITLE eq MP-Backend*" /F >nul 2>&1
    echo      ✓ Бэкенд-окно закрыто
    set /a KILLED+=1
) else (
    echo      — Бэкенд-окно не найдено
)

tasklist /FI "WINDOWTITLE eq MP-Frontend*" /FO CSV /NH 2>nul | findstr /i "cmd.exe" >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    taskkill /FI "WINDOWTITLE eq MP-Frontend*" /F >nul 2>&1
    echo      ✓ Фронтенд-окно закрыто
    set /a KILLED+=1
) else (
    echo      — Фронтенд-окно не найдено
)
echo.

:: ================================================================
:: 2. Убиваем по скомпилированному .exe
:: ================================================================
echo  [2/4] Завершаю messenger-server.exe...

tasklist /FI "IMAGENAME eq messenger-server.exe" /FO CSV /NH 2>nul | findstr /i "messenger-server" >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    taskkill /IM messenger-server.exe /F >nul 2>&1
    echo      ✓ messenger-server.exe завершён
    set /a KILLED+=1
) else (
    echo      — messenger-server.exe не запущен
)
echo.

:: ================================================================
:: 3. Убиваем процессы на портах 8080 и 5173
:: ================================================================
echo  [3/4] Освобождаю порты 8080 и 5173...

for /f "tokens=5" %%a in ('netstat -ano 2^>nul ^| findstr ":8080" ^| findstr "LISTENING"') do (
    echo      Убиваю PID %%a ^(порт 8080^)...
    taskkill /PID %%a /F >nul 2>&1
    set /a KILLED+=1
)

for /f "tokens=5" %%a in ('netstat -ano 2^>nul ^| findstr ":5173" ^| findstr "LISTENING"') do (
    echo      Убиваю PID %%a ^(порт 5173^)...
    taskkill /PID %%a /F >nul 2>&1
    set /a KILLED+=1
)

:: Дополнительно проверяем порт 5174 (Vite fallback)
for /f "tokens=5" %%a in ('netstat -ano 2^>nul ^| findstr ":5174" ^| findstr "LISTENING"') do (
    echo      Убиваю PID %%a ^(порт 5174^)...
    taskkill /PID %%a /F >nul 2>&1
    set /a KILLED+=1
)

if %KILLED% EQU 0 (
    echo      — Нет процессов на портах 8080/5173
)
echo.

:: ================================================================
:: 4. Финальная проверка
:: ================================================================
echo  [4/4] Финальная проверка...

set STILL_RUNNING=0

netstat -ano 2>nul | findstr ":8080" | findstr "LISTENING" >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    echo      ⚠ Порт 8080 всё ещё занят!
    set STILL_RUNNING=1
) else (
    echo      ✓ Порт 8080 свободен
)

netstat -ano 2>nul | findstr ":5173" | findstr "LISTENING" >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    echo      ⚠ Порт 5173 всё ещё занят!
    set STILL_RUNNING=1
) else (
    echo      ✓ Порт 5173 свободен
)

echo.

if %STILL_RUNNING% EQU 1 (
    echo  ╔══════════════════════════════════════════════════════════╗
    echo  ║  ⚠ Некоторые порты ещё заняты.                         ║
    echo  ║    Попробуйте запустить stop.bat от имени администратора║
    echo  ╚══════════════════════════════════════════════════════════╝
) else (
    echo  ╔══════════════════════════════════════════════════════════╗
    echo  ║                                                          ║
    echo  ║       ✅ ВСЕ СЕРВИСЫ ПОЛНОСТЬЮ ОСТАНОВЛЕНЫ              ║
    echo  ║                                                          ║
    echo  ║       Для повторного запуска: start.bat                  ║
    echo  ║                                                          ║
    echo  ╚══════════════════════════════════════════════════════════╝
)
echo.
echo  Завершено процессов: %KILLED%
echo.
echo  Нажмите любую клавишу для закрытия...
pause >nul
