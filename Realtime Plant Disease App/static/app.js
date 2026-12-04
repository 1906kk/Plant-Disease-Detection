const preview = document.getElementById("preview");
const imagePreview = document.getElementById("image-preview");
const previewStage = document.getElementById("preview-stage");
const previewEmpty = document.getElementById("preview-empty");
const previewMessage = document.getElementById("preview-message");
const cameraLabel = document.getElementById("camera-label");
const cameraButton = document.getElementById("camera-button");
const scanButton = document.getElementById("scan-button");
const videoInput = document.getElementById("video-input");
const chooseVideoButton = document.getElementById("choose-video-button");
const videoScanButton = document.getElementById("video-scan-button");
const videoFileNote = document.getElementById("video-file-note");
const imageInput = document.getElementById("image-input");
const chooseImageButton = document.getElementById("choose-image-button");
const imageAnalyzeButton = document.getElementById("image-analyze-button");
const imageFileNote = document.getElementById("image-file-note");
const resultPlaceholder = document.getElementById("result-placeholder");
const resultContent = document.getElementById("result-content");
const statusChip = document.getElementById("status-chip");
const statusText = document.getElementById("status-text");
const toast = document.getElementById("toast");

const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const FRAME_INTERVAL_MS = 1200;

let activeMode = "webcam";
let cameraStream = null;
let videoUrl = null;
let analyzing = false;
let toastTimer = null;

function showToast(message) {
    toast.textContent = message;
    toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 4500);
}

function setStatus(status, label) {
    statusChip.classList.remove("is-active", "is-error");
    if (status === "active") statusChip.classList.add("is-active");
    if (status === "error") statusChip.classList.add("is-error");
    statusText.textContent = label;
}

function stopAnalysis() {
    analyzing = false;
    previewStage.classList.remove("is-scanning");
    scanButton.textContent = "Start live scan ↗";
    videoScanButton.textContent = "Analyze video ↗";
}

function stopCamera() {
    stopAnalysis();
    if (cameraStream) {
        cameraStream.getTracks().forEach((track) => track.stop());
        cameraStream = null;
    }
    if (activeMode === "webcam") {
        preview.srcObject = null;
        previewStage.classList.remove("has-source");
        previewEmpty.hidden = false;
        previewMessage.textContent = "Your leaf will appear here";
        cameraLabel.textContent = "CAMERA OFF";
        cameraButton.textContent = "◎ Enable camera";
        scanButton.disabled = true;
        setStatus("ready", "READY");
    }
}

function activateMode(mode) {
    if (mode === activeMode) return;
    stopCamera();
    stopAnalysis();
    if (videoUrl) {
        URL.revokeObjectURL(videoUrl);
        videoUrl = null;
    }
    preview.pause();
    preview.removeAttribute("src");
    preview.srcObject = null;
    preview.load();
    preview.controls = false;
    imagePreview.removeAttribute("src");
    previewEmpty.hidden = false;
    previewStage.classList.remove("has-source", "is-scanning");
    previewStage.classList.remove("has-image-source");
    previewMessage.textContent = "Your leaf will appear here";
    cameraLabel.textContent = mode === "webcam" ? "CAMERA OFF" : mode === "image" ? "IMAGE PREVIEW" : "VIDEO PREVIEW";
    videoInput.value = "";
    imageInput.value = "";
    videoScanButton.disabled = true;
    imageAnalyzeButton.disabled = true;
    videoFileNote.textContent = "MP4, MOV, or WebM · up to 100 MB";
    imageFileNote.textContent = "JPG, PNG, or WebP · up to 8 MB";
    activeMode = mode;

    for (const tab of document.querySelectorAll(".mode-tab")) {
        const selected = tab.dataset.mode === mode;
        tab.classList.toggle("is-active", selected);
        tab.setAttribute("aria-selected", String(selected));
    }
    document.getElementById("webcam-mode").hidden = mode !== "webcam";
    document.getElementById("image-mode").hidden = mode !== "image";
    document.getElementById("video-mode").hidden = mode !== "video";
    setStatus("ready", "READY");
}

async function enableCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        showToast("Camera access requires a supported browser on localhost or a secure connection.");
        return;
    }
    try {
        cameraStream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } },
        });
        preview.srcObject = cameraStream;
        await preview.play();
        previewStage.classList.add("has-source");
        previewEmpty.hidden = true;
        cameraLabel.textContent = "CAMERA READY";
        cameraButton.textContent = "◎ Turn camera off";
        scanButton.disabled = false;
        setStatus("ready", "READY");
    } catch (error) {
        stopCamera();
        showToast(error.name === "NotAllowedError"
            ? "Camera permission was denied. Allow camera access and try again."
            : "Could not start the camera. Check that it is connected and not in use.");
    }
}

function showPrediction(data) {
    const prediction = data.prediction;
    resultPlaceholder.hidden = true;
    resultContent.hidden = false;

    document.getElementById("result-category").textContent =
        prediction.background ? "NO LEAF DETECTED" : prediction.healthy ? "HEALTHY CLASSIFICATION" : "POTENTIAL DISEASE";
    document.getElementById("result-symbol").textContent = prediction.healthy ? "✳" : prediction.background ? "⌖" : "＋";
    document.getElementById("result-crop").textContent = prediction.crop;
    document.getElementById("result-condition").textContent = prediction.condition;
    document.getElementById("confidence-value").textContent = `${prediction.confidence}%`;
    document.getElementById("confidence-bar").style.width = `${prediction.confidence}%`;
    document.getElementById("result-caveat").textContent = prediction.background
        ? "Try centering a single leaf in the frame and scan again."
        : prediction.healthy
            ? "The model matched this image to a healthy leaf class."
            : "This is a model prediction, not a confirmed diagnosis.";

    const careDetails = document.getElementById("care-details");
    const descriptionSection = document.getElementById("description-section");
    const solutionSection = document.getElementById("solution-section");
    const productCard = document.getElementById("product-card");
    const description = document.getElementById("disease-description");
    const solution = document.getElementById("disease-solution");
    const productName = document.getElementById("product-name");
    const purchaseLink = document.getElementById("purchase-link");
    description.textContent = prediction.description || "";
    solution.textContent = prediction.solution || "";
    document.getElementById("description-heading").textContent = prediction.healthy
        ? "Plant information"
        : "About this condition";
    document.getElementById("solution-heading").textContent = prediction.healthy
        ? "Growing care"
        : "Care & next steps";
    descriptionSection.hidden = prediction.background || !prediction.description;
    solutionSection.hidden = prediction.background || !prediction.solution;
    productCard.hidden = prediction.background || !prediction.product_name;
    careDetails.hidden = prediction.background || (
        !prediction.description && !prediction.solution && !prediction.product_name
    );
    productName.textContent = prediction.product_name || "";
    if (prediction.purchase_url) {
        purchaseLink.href = prediction.purchase_url;
        purchaseLink.hidden = false;
    } else {
        purchaseLink.removeAttribute("href");
        purchaseLink.hidden = true;
    }

    const alternativesList = document.getElementById("alternatives-list");
    alternativesList.replaceChildren();
    for (const alternative of data.alternatives) {
        const row = document.createElement("div");
        row.className = "alternative-row";
        const label = document.createElement("span");
        label.textContent = alternative.label;
        const confidence = document.createElement("span");
        confidence.textContent = `${alternative.confidence}%`;
        row.append(label, confidence);
        alternativesList.append(row);
    }
}

function captureFrame() {
    if (!preview.videoWidth || !preview.videoHeight) {
        throw new Error("The video is not ready yet. Wait for the preview and try again.");
    }
    const scale = Math.min(1, 640 / preview.videoWidth);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(preview.videoWidth * scale);
    canvas.height = Math.round(preview.videoHeight * scale);
    canvas.getContext("2d").drawImage(preview, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve, reject) => {
        canvas.toBlob((blob) => {
            if (blob) resolve(blob);
            else reject(new Error("Could not capture a video frame."));
        }, "image/jpeg", 0.78);
    });
}

async function analyzeFrames() {
    if (!analyzing) return;
    if (activeMode === "video" && preview.paused && !preview.ended) {
        window.setTimeout(analyzeFrames, 500);
        return;
    }

    try {
        const frame = await captureFrame();
        const formData = new FormData();
        formData.append("frame", frame, "frame.jpg");
        const response = await fetch("/api/predict", { method: "POST", body: formData });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || "Frame analysis failed.");

        showPrediction(result);
        setStatus("active", activeMode === "video" ? "SCANNING VIDEO" : "SCANNING");
        if (analyzing) window.setTimeout(analyzeFrames, FRAME_INTERVAL_MS);
    } catch (error) {
        stopAnalysis();
        setStatus("error", "SCAN ERROR");
        showToast(error.message || "Could not analyze this frame. Please try again.");
    }
}

async function analyzeImage() {
    const imageFile = imageInput.files[0];
    if (!imageFile) return;

    imageAnalyzeButton.disabled = true;
    imageAnalyzeButton.textContent = "Analyzing image…";
    setStatus("active", "ANALYZING");
    try {
        const formData = new FormData();
        formData.append("frame", imageFile, imageFile.name);
        const response = await fetch("/api/predict", { method: "POST", body: formData });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || "Image analysis failed.");
        showPrediction(result);
        setStatus("ready", "ANALYSIS DONE");
    } catch (error) {
        setStatus("error", "ANALYSIS ERROR");
        showToast(error.message || "Could not analyze this image. Please try another photo.");
    } finally {
        imageAnalyzeButton.disabled = false;
        imageAnalyzeButton.innerHTML = 'Analyze image <span aria-hidden="true">↗</span>';
    }
}

function toggleAnalysis() {
    if (analyzing) {
        stopAnalysis();
        setStatus("ready", "PAUSED");
        return;
    }
    if (!preview.videoWidth || !preview.videoHeight) {
        showToast("Wait for the camera or video preview to be ready.");
        return;
    }
    analyzing = true;
    previewStage.classList.add("is-scanning");
    if (activeMode === "video") {
        videoScanButton.textContent = "Pause analysis Ⅱ";
        preview.play().catch(() => showToast("Press play on the video preview before scanning."));
    } else {
        scanButton.textContent = "Pause live scan Ⅱ";
    }
    setStatus("active", "STARTING");
    analyzeFrames();
}

for (const tab of document.querySelectorAll(".mode-tab")) {
    tab.addEventListener("click", () => activateMode(tab.dataset.mode));
}

cameraButton.addEventListener("click", () => {
    if (cameraStream) stopCamera();
    else enableCamera();
});
scanButton.addEventListener("click", toggleAnalysis);
chooseVideoButton.addEventListener("click", () => videoInput.click());
chooseImageButton.addEventListener("click", () => imageInput.click());
imageAnalyzeButton.addEventListener("click", analyzeImage);
videoScanButton.addEventListener("click", toggleAnalysis);

imageInput.addEventListener("change", () => {
    const file = imageInput.files[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        imageAnalyzeButton.disabled = true;
        showToast("Choose a JPG, PNG, or WebP image.");
        imageInput.value = "";
        return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
        imageAnalyzeButton.disabled = true;
        showToast("This image is larger than 8 MB. Choose a smaller image.");
        imageInput.value = "";
        return;
    }
    stopAnalysis();
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    videoUrl = URL.createObjectURL(file);
    previewStage.classList.remove("has-image-source");
    imagePreview.onload = () => {
        previewStage.classList.add("has-image-source");
        previewEmpty.hidden = true;
        cameraLabel.textContent = "IMAGE READY";
        imageAnalyzeButton.disabled = false;
        imageFileNote.textContent = `${file.name} · ${(file.size / (1024 * 1024)).toFixed(1)} MB`;
        setStatus("ready", "READY");
    };
    imagePreview.onerror = () => {
        previewStage.classList.remove("has-image-source");
        previewEmpty.hidden = false;
        imageAnalyzeButton.disabled = true;
        showToast("This image could not be opened. Try a different file.");
    };
    imagePreview.src = videoUrl;
});

videoInput.addEventListener("change", () => {
    const file = videoInput.files[0];
    if (!file) return;
    if (!file.type.startsWith("video/")) {
        showToast("Choose a video file to continue.");
        videoInput.value = "";
        return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
        showToast("This video is larger than 100 MB. Choose a smaller file.");
        videoInput.value = "";
        return;
    }
    stopAnalysis();
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    videoUrl = URL.createObjectURL(file);
    preview.srcObject = null;
    preview.src = videoUrl;
    preview.controls = true;
    preview.load();
    preview.onloadedmetadata = () => {
        previewStage.classList.add("has-source");
        previewEmpty.hidden = true;
        cameraLabel.textContent = "VIDEO READY";
        videoScanButton.disabled = false;
        videoFileNote.textContent = `${file.name} · ${(file.size / (1024 * 1024)).toFixed(1)} MB`;
        setStatus("ready", "READY");
    };
    preview.onerror = () => {
        previewStage.classList.remove("has-source");
        previewMessage.textContent = "This video could not be played";
        previewEmpty.hidden = false;
        videoScanButton.disabled = true;
        showToast("This video format could not be played by your browser.");
    };
});

preview.addEventListener("ended", () => {
    stopAnalysis();
    setStatus("ready", "VIDEO ENDED");
});

window.addEventListener("beforeunload", () => {
    stopCamera();
    if (videoUrl) URL.revokeObjectURL(videoUrl);
});
