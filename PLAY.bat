@echo off
cd /d "%~dp0"
echo Menjalankan Sirkuit 3 Tingkat (Web Racing Game) di http://127.0.0.1:8000 ...
start "" "http://127.0.0.1:8000"
python server.py 8000
