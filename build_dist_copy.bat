@echo off
setlocal
chcp 65001 >nul

node scripts\build_dist_copy.mjs
exit /b %ERRORLEVEL%
