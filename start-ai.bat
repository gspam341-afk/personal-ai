@echo off
setlocal EnableDelayedExpansion

:: ============================================
:: KonceptLab Local - Startup Script
:: ============================================

title KonceptLab Local

cd /d "%~dp0"

call :show_banner

:: Tjek om Ollama er installeret
call :check_command ollama "Ollama"
if %ERRORLEVEL% neq 0 (
  call :show_error "Ollama er ikke installeret eller ikke i PATH."
  echo.
  echo Download Ollama fra: https://ollama.com/download
  echo.
  pause
  exit /b 1
)

:: Tjek om Node.js/npm er installeret
call :check_command npm "Node.js/npm"
if %ERRORLEVEL% neq 0 (
  call :show_error "Node.js/npm er ikke installeret eller ikke i PATH."
  echo.
  echo Download Node.js fra: https://nodejs.org/
  echo.
  pause
  exit /b 1
)

call :show_info "Alle afhængigheder fundet."
echo.

:: Start Ollama server i separat minimeret vindue
call :show_step "1" "Starter Ollama server..."
start "Ollama Server - KonceptLab" /min cmd /c "ollama serve"

:: Vent et øjeblik så Ollama kan starte
timeout /t 2 /nobreak >nul

:: Tjek om node_modules findes, ellers kør npm install
call :show_step "2" "Tjekker Node.js afhængigheder..."
if not exist node_modules (
  call :show_warning "node_modules ikke fundet. Kører npm install..."
  echo.
  call npm install
  if %ERRORLEVEL% neq 0 (
    call :show_error "npm install fejlede."
    pause
    exit /b 1
  )
  call :show_success "Afhængigheder installeret."
) else (
  call :show_success "Afhængigheder findes allerede."
)

echo.
call :show_step "3" "Starter KonceptLab Local..."
echo.
echo Serveren starter på http://localhost:3456
echo.

:: Åbn browser efter kort ventetid
timeout /t 3 /nobreak >nul
start "" http://localhost:3456

:: Start applikationen
call npm start

:: Hvis npm start fejler
if %ERRORLEVEL% neq 0 (
  echo.
  call :show_error "Serveren stoppede med fejl."
  pause
)

exit /b 0

:: ============================================
:: Helper Functions
:: ============================================

:show_banner
cls
echo.
echo  ============================================
echo    KonceptLab Local
echo    Dark AI Studio
echo  ============================================
echo.
exit /b 0

:show_step
set "step_num=%~1"
set "step_msg=%~2"
echo  [%~1] %~2
exit /b 0

:show_info
echo  [i] %~1
exit /b 0

:show_success
echo  [^✓] %~1
exit /b 0

:show_warning
echo  [!] %~1
exit /b 0

:show_error
echo  [X] FEJL: %~1
exit /b 0

:check_command
:: Tjek om en kommando findes i PATH
where %~1 >nul 2>&1
if %ERRORLEVEL% neq 0 (
  exit /b 1
)
exit /b 0