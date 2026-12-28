@echo off
rem Starts the TenderLens demo from the package folder. Needs Docker Desktop. Needs no internet.
cd /d "%~dp0"
docker info >nul 2>&1 || (echo Docker is not running. Open Docker Desktop, wait until it says it is running, then start this again. & pause & exit /b 1)
docker image inspect tenderlens-demo:latest >nul 2>&1
if errorlevel 1 (
  if not exist tenderlens-demo.tar.gz (echo tenderlens-demo.tar.gz is missing from this folder. & pause & exit /b 1)
  echo Loading the demo. This happens once and can take a few minutes.
  docker load -i tenderlens-demo.tar.gz || (pause & exit /b 1)
)
docker compose up -d --no-build --wait || (echo The demo did not start. If port 8766 is in use, close the other copy of TenderLens and try again. & pause & exit /b 1)
echo TenderLens is running at http://127.0.0.1:8766
if not "%1"=="/quiet" start "" http://127.0.0.1:8766
