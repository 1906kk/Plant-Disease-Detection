from __future__ import annotations

import io
import os
import sys
import csv
from pathlib import Path
from urllib.parse import urlparse

import torch
from flask import Flask, jsonify, render_template, request
from PIL import Image, UnidentifiedImageError
from torchvision import transforms
from werkzeug.exceptions import RequestEntityTooLarge

BASE_DIR = Path(__file__).resolve().parent
MODEL_APP_DIR = BASE_DIR.parent / "Flask Deployed App"
MODEL_PATH = MODEL_APP_DIR / "plant_disease_model_1_latest.pt"
DISEASE_INFO_PATH = MODEL_APP_DIR / "disease_info.csv"
SUPPLEMENT_INFO_PATH = MODEL_APP_DIR / "supplement_info.csv"

if not MODEL_APP_DIR.is_dir():
    raise FileNotFoundError(f"Model application folder was not found: {MODEL_APP_DIR}")
if not MODEL_PATH.is_file():
    raise FileNotFoundError(f"Plant disease model weights were not found: {MODEL_PATH}")


def load_indexed_csv(path: Path) -> dict[int, dict[str, str]]:
    if not path.is_file():
        raise FileNotFoundError(f"Plant care information file was not found: {path}")
    with path.open(encoding="cp1252", newline="") as source:
        rows = csv.DictReader(source)
        return {int(row["index"]): row for row in rows}


DISEASE_INFO = load_indexed_csv(DISEASE_INFO_PATH)
SUPPLEMENT_INFO = load_indexed_csv(SUPPLEMENT_INFO_PATH)

sys.path.insert(0, str(MODEL_APP_DIR))
from CNN import CNN, idx_to_classes

DEVICE = torch.device("cuda" if torch.cuda.is_available() else "cpu")
MODEL = CNN(K=len(idx_to_classes)).to(DEVICE)
checkpoint = torch.load(MODEL_PATH, map_location=DEVICE)
if isinstance(checkpoint, dict) and "state_dict" in checkpoint:
    checkpoint = checkpoint["state_dict"]
if isinstance(checkpoint, dict) and isinstance(checkpoint.get("model"), dict):
    checkpoint = checkpoint["model"]
if not isinstance(checkpoint, dict):
    raise TypeError("The model checkpoint must contain a state dictionary.")

state_dict = {
    key.replace("module.", "").replace("model.", ""): value
    for key, value in checkpoint.items()
}
MODEL.load_state_dict(state_dict)
MODEL.eval()

TRANSFORM = transforms.Compose(
    [
        transforms.Resize(255),
        transforms.CenterCrop(224),
        transforms.ToTensor(),
    ]
)

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 9 * 1024 * 1024


def describe_class(class_id: int) -> dict[str, object]:
    raw_label = idx_to_classes[class_id]
    crop_name, separator, disease_name = raw_label.partition("___")

    if not separator:
        crop_name, disease_name = "Unknown", raw_label
    crop_name = crop_name.replace("_", " ").replace(",", "").strip()
    disease_name = disease_name.replace("_", " ").strip()
    is_background = class_id == 4
    if is_background:
        crop_name, disease_name = "Background", "No leaf detected"

    return {
        "class_id": class_id,
        "label": f"{crop_name} — {disease_name}",
        "crop": crop_name,
        "condition": disease_name,
        "healthy": disease_name.lower() == "healthy",
        "background": is_background,
    }


def safe_http_url(value: str | None) -> str | None:
    if not value:
        return None
    parsed_url = urlparse(value)
    if parsed_url.scheme not in {"http", "https"} or not parsed_url.netloc:
        return None
    return value


@app.get("/")
def home():
    return render_template("home.html")


@app.get("/studio")
def studio():
    return render_template("index.html")


@app.post("/api/predict")
def predict():
    uploaded_frame = request.files.get("frame")
    if uploaded_frame is None:
        return jsonify(error="No image frame was provided."), 400

    frame_bytes = uploaded_frame.read()
    if not frame_bytes:
        return jsonify(error="The image frame is empty."), 400

    try:
        with Image.open(io.BytesIO(frame_bytes)) as source_image:
            image = source_image.convert("RGB")
    except (UnidentifiedImageError, OSError, ValueError):
        return jsonify(error="The submitted frame is not a valid image."), 400

    image_tensor = TRANSFORM(image).unsqueeze(0).to(DEVICE)
    with torch.inference_mode():
        logits = MODEL(image_tensor)
        probabilities = torch.nn.functional.softmax(logits, dim=1)[0]
        top_probabilities, top_classes = torch.topk(probabilities, k=3)

    prediction = describe_class(int(top_classes[0].item()))
    prediction["confidence"] = round(float(top_probabilities[0].item()) * 100, 1)
    disease_record = DISEASE_INFO.get(int(top_classes[0].item()), {})
    supplement_record = SUPPLEMENT_INFO.get(int(top_classes[0].item()), {})
    description = disease_record.get("description", "").strip()
    solution = disease_record.get("Possible Steps", "").strip()
    if prediction["healthy"]:
        description, solution = solution, description
    prediction["description"] = description
    prediction["solution"] = solution
    prediction["product_name"] = supplement_record.get("supplement name", "").strip()
    prediction["purchase_url"] = safe_http_url(supplement_record.get("buy link", "").strip())
    alternatives = []
    for probability, class_index in zip(top_probabilities[1:], top_classes[1:]):
        alternative = describe_class(int(class_index.item()))
        alternative["confidence"] = round(float(probability.item()) * 100, 1)
        alternatives.append(alternative)

    return jsonify(prediction=prediction, alternatives=alternatives)


@app.errorhandler(RequestEntityTooLarge)
def handle_large_frame(_error: RequestEntityTooLarge):
    return jsonify(error="Frame is too large. Try a lower-resolution camera."), 413


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.environ.get("PORT", "5001")), debug=False)
