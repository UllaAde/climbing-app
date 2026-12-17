# Summit Climbing App

Summit helps climbers find climbing areas and plan trips. Visitors can browse the catalog, view maps, check the weather, and read the emergency guide. Registered users can save areas to Favorites and join forum discussions.

## Requirements

- Windows PowerShell
- Python and pip
- Node.js and npm

The app uses SQLite, which runs without a separate database server.

## Download and setup

On GitHub, select **Code → Download ZIP** and extract the project to `C:\Users\Owner\Desktop\climbing-app`. The project folder should contain `api`, `frontend`, and `web`. If you choose a different location, update the paths in the commands below.

Before the first run, open PowerShell in the project folder and install the dependencies:

```powershell
cd api
python -m pip install -r requirements.txt
python -m database
cd ..\frontend
npm ci
cd ..\web
npm ci
```

## Running the app

### 1. Start the API

Open PowerShell and run:

```powershell
cd 'C:\Users\Owner\Desktop\climbing-app\api'
$env:SYNC_SECRET = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
Start-Process -FilePath python -ArgumentList '-m uvicorn main:app --reload --host 127.0.0.1 --port 8000'
```

The API opens in a separate window. Wait for `Application startup complete` and leave that window open.

### 2. Sync the catalog

Return to the PowerShell window where you set `SYNC_SECRET` and run:

```powershell
Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:8000/api/sync' -Headers @{ Authorization = "Bearer $env:SYNC_SECRET" }
```

The startup command generates a new secret each time. The sync command reads it directly from the same PowerShell window.

### 3. Start the frontend

Open a new PowerShell window and run:

```powershell
cd 'C:\Users\Owner\Desktop\climbing-app\frontend'
npm run dev
```

Leave this window open. The main app is available at [http://localhost:5173](http://localhost:5173).

### 4. Start the Next.js server

Open a new PowerShell window and run:

```powershell
cd 'C:\Users\Owner\Desktop\climbing-app\web'
npm run dev
```

Leave this window open. The terminal displays the local address. This server provides the climbing-area detail pages and the emergency guide.

### 5. Add location details to the catalog

Open a new PowerShell window and run:

```powershell
cd 'C:\Users\Owner\Desktop\climbing-app\api'
python enrich_locations.py
```

Wait for the script to finish, then close that window.

## Stopping the app

Press `Ctrl+C` in each window running the API, the frontend, or the Next.js server.

## Running the forum tests

From the `api` folder, run:

```powershell
python -m unittest -v test_forum
```

The tests use a temporary SQLite database.
