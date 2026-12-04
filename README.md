# Plant Health Studio

Plant Health Studio is a responsive Flask web application for analyzing plant leaves with a PyTorch disease-classification model. It supports live webcam scanning, image uploads, and frame-by-frame video analysis.

## Features

- Live webcam leaf scanning
- JPG, PNG, and WebP image uploads
- Frame-by-frame video analysis in the browser
- Top disease prediction with confidence percentage
- Alternative prediction suggestions
- Disease descriptions and care recommendations
- Related product links when available
- Responsive desktop and mobile interface

## How It Works

1. The browser captures a webcam frame or receives an uploaded image/video frame.
2. The Flask API sends the image to the PyTorch model.
3. The model returns the top three 39-class predictions.
4. The app matches the strongest prediction with disease and supplement data.
5. The prediction, confidence, care steps, and product information appear in the browser.

## Folder Structure

```text
Realtime Plant Disease App/
├── app.py
├── README.md
├── requirements.txt
├── static/
│   ├── app.js
│   ├── styles.css
│   └── home.css
└── templates/
    ├── home.html
    └── index.html
```

## Requirements

- Python 3.9 or newer
- Pip
- A modern browser
- Webcam permission for live scanning
- HTTPS or localhost for browser camera access

## Installation

Run these commands from the repository root:

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r "Realtime Plant Disease App\requirements.txt"
```

Linux/macOS:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r "Realtime Plant Disease App/requirements.txt"
```

## Run the Application

```powershell
python "Realtime Plant Disease App\app.py"
```

Open:

- Home page: <http://127.0.0.1:5001/>
- Scanner: <http://127.0.0.1:5001/studio>

Press `Ctrl+C` in the terminal to stop the server.

## Required Project Files

The app reads shared model resources from the sibling folder:

```text
Flask Deployed App/
├── CNN.py
├── disease_info.csv
├── supplement_info.csv
└── plant_disease_model_1_latest.pt
```

Keep these files in place or update their paths in `app.py`.

## Usage

### Live Webcam

1. Open `/studio`.
2. Allow camera access when prompted.
3. Position a leaf clearly in the scanning frame.
4. Select the scan button to analyze the current frame.

### Uploaded Image

Upload a clear JPG, PNG, or WebP plant image up to 9 MB. The app sends the image to `/api/predict` and displays the result.

### Uploaded Video

Upload a browser-supported video. Frames are extracted in the browser and sent for analysis; video files are not uploaded or saved by the server.

## API

### `POST /api/predict`

Submit a single image frame as multipart form data:

```text
Content-Type: multipart/form-data
field name: frame
```

Successful responses contain the prediction, confidence, crop, condition, description, care solution, product name, purchase URL, and alternative predictions.

## Limitations

- The model is designed for leaf images similar to its PlantVillage training data.
- Results may be inaccurate for unrelated objects, blurry images, or poor lighting.
- Webcam and video predictions are informational and may not represent a confirmed diagnosis.
- Product suggestions are not endorsements.
- A qualified plant-health expert should confirm treatments and local regulations.
