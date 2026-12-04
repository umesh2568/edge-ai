# EDGEGUARD AI

**Intelligent Machines. Smarter Maintenance.**

Website for an Edge AI-based predictive maintenance system for industrial DC motors: a Three.js factory scene with a procedural DC motor, a monitoring dashboard, rule-based alerts and a read-only interface for a future FastAPI backend.

## Run it

No build step and nothing to install.

```bash
cd site
python -m http.server 8080
# open http://localhost:8080
```

Opening `index.html` directly also works in a desktop browser.

An internet connection is needed for Three.js 0.170.0 (loaded from `cdn.jsdelivr.net`) and the Google Fonts. Without Three.js the dashboard still works and the 3D area shows a message.

## Files

```
site/
├── index.html            page structure (8 sections)
├── css/styles.css        theme, layout, responsive and reduced-motion rules
├── assets/favicon.svg
└── js/
    ├── config.js         backend URL, thresholds, motor ratings  ← edit this
    ├── data.js           demo generator, FastAPI polling, input validation
    ├── alerts.js         rule engine (thresholds only, no AI)
    ├── timeline.js       25 s tour keyframes, sections and 3D labels
    ├── charts.js         canvas line charts
    ├── stage.js          3D controls, camera, labels, render loop
    ├── ui.js             dashboard rendering
    ├── main.js           wiring
    └── scene/
        ├── kit.js        materials and geometry helpers
        ├── motor.js      motor, drive train, sensors, ESP32 node
        ├── factory.js    factory hall
        └── viewer.js     renderer, lights, airflow, picking
```

## Using the 3D view

| Action | Control |
|---|---|
| Orbit | Drag (on touch screens, drag sideways; vertical swipes scroll the page) |
| Zoom | `+` / `−` buttons, Ctrl or ⌘ + scroll, or pinch |
| Pause the tour | Pause button, or Space while at the top of the page |
| Scrub the tour | Drag the timeline, or focus it and use arrow keys, Home, End |
| Jump to a part | Motor Components buttons in the hero |
| Exploded view | `Exploded` button in the hero, or the slider in the Motor Components section |
| Select a part | Buttons in the Motor Components section, or click the model there |

With the operating system's reduced-motion setting on, the tour and shaft start paused and camera moves are instant. Pressing play or `Shaft spin` starts them.

## Data rules built into the site

| State | When | What is shown |
|---|---|---|
| `DEMO DATA` | Demo mode, or a reading flagged `"demo": true` (or `"source"` of `demo`, `sim`, `simulated`, `mock`, `test`) | Sample values, labelled |
| `CONNECTING` | First request in progress | No values |
| `WAITING FOR SENSOR DATA` | HTTP 204/404, stale or invalid reading | No current values |
| `OFFLINE` | No URL, request failed or timed out | No current values |
| `LIVE DATA` | A fresh, valid, unflagged reading | Backend values |

- Live mode never falls back to demo data.
- **Flag simulated readings in your backend or firmware.** The website cannot tell an unflagged fake reading from a real one.
- Rule alerts are threshold checks and are labelled as not AI.
- A model prediction appears only in live mode, only if the backend sends one with both `label` and `model_name`.
- No remaining-life estimate is displayed. Extra fields for it are ignored.
- **Motor Load** is an estimate: measured current ÷ `motor.ratedCurrentA`. Set your motor's rated current.
- The 3D motor is an illustration, not a model of your hardware. Its shaft speed is slowed for viewing.

## Calibrate before real use

The values in `js/config.js` (rated current and speed, warning and critical limits) are **examples**. Replace them using your motor's datasheet and readings from a healthy baseline run. This dashboard is a monitoring aid, not a protection system.

## Connect a FastAPI backend

Set `backend.apiBaseUrl` in `js/config.js`, or choose **Live backend** in the Live Monitoring section and enter the URL.

The dashboard only reads:

```
GET /api/v1/readings/latest?device_id=EG-M01      one reading, or 204
GET /api/v1/readings?device_id=EG-M01&limit=600   array, or {"readings": [...]}  (optional)
```

Reading format:

| Field | Type | Notes |
|---|---|---|
| `device_id` | string | Must match `deviceId` in `config.js` if present |
| `timestamp` | string | **Required.** ISO 8601 with a time zone, e.g. ending in `Z`. Older than 5 s counts as stale |
| `temperature_c` | number or null | −55 to 150 |
| `current_a` | number or null | −20 to 20 |
| `vibration_rms_g` | number or null | 0 to 16 |
| `vibration_axes_g` | `{x, y, z}` or null | Per-axis RMS, 0 to 16 |
| `sw420_triggered` | boolean or null | |
| `rpm` | number or null | 0 to 20000 |
| `prediction` | object or null | `label`, `model_name` required; `model_version`, `confidence` (0 to 1), `generated_at` optional |

Out-of-range or wrongly typed values are shown as missing.

### Starter backend (example, not yet tested)

Save as `main.py` outside `site/`. It keeps readings in memory and has no authentication, so use it on a trusted local network only.

```python
from collections import deque
from datetime import datetime, timezone
from typing import Optional

from fastapi import FastAPI, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

app = FastAPI(title="EDGEGUARD AI")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:8080"],   # the address that serves the website
    allow_methods=["GET"],
)
readings = deque(maxlen=600)


class Reading(BaseModel):
    device_id: str = "EG-M01"
    temperature_c: Optional[float] = None
    current_a: Optional[float] = None
    vibration_rms_g: Optional[float] = None
    vibration_axes_g: Optional[dict] = None
    sw420_triggered: Optional[bool] = None
    rpm: Optional[float] = None
    demo: bool = False


@app.post("/api/v1/readings", status_code=201)       # the ESP32 sends here
def add_reading(reading: Reading):
    item = reading.model_dump()
    item["timestamp"] = datetime.now(timezone.utc).isoformat()
    item["prediction"] = None                          # fill only from a real model
    readings.append(item)
    return item


@app.get("/api/v1/readings/latest")
def latest(device_id: str):
    for item in reversed(readings):
        if item["device_id"] == device_id:
            return item
    return Response(status_code=204)


@app.get("/api/v1/readings")
def history(device_id: str, limit: int = 600):
    found = [r for r in readings if r["device_id"] == device_id]
    return found[-max(1, min(limit, 600)):]
```

```bash
pip install fastapi uvicorn
uvicorn main:app --host 0.0.0.0 --port 8000
```

## Hardware

ESP32 DevKit V1 · ADXL345 accelerometer · SW-420 vibration sensor · LM35 temperature sensor · ACS712 20 A current sensor · A3144 Hall effect sensor · 16×2 I2C LCD · buzzer and LEDs · DC motor.

The wiring table in the System Architecture section is a suggestion. Check it against your build. ESP32 inputs are 3.3 V only. ESP32 firmware and a trained AI model are not part of this website.
