"""Face detection (YuNet) + recognition (SFace) on CPU via OpenCV's ONNX runtime.

~40 MB of models and ~100 MB RSS, so it fits Render's free 512 MB instance.
Run `python -m backend_api.face` to download the models (done in the Render build).
"""
import hashlib
import os
import sys
import threading
import urllib.request

import numpy as np

from .config import MODELS_DIR

MODELS = {
    "face_detection_yunet_2023mar.onnx": (
        "face_detection_yunet",
        "8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4",
    ),
    "face_recognition_sface_2021dec.onnx": (
        "face_recognition_sface",
        "0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79",
    ),
}
MIN_FACE_PX = 60
MAX_SIDE = 640


class FaceError(ValueError):
    """A user-facing reason the photo can't be used."""


def download_models() -> None:
    os.makedirs(MODELS_DIR, exist_ok=True)
    for name, (folder, sha) in MODELS.items():
        path = os.path.join(MODELS_DIR, name)
        if os.path.exists(path) and _sha256(path) == sha:
            continue
        url = f"https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models/{folder}/{name}"
        print(f"downloading {name}", flush=True)
        urllib.request.urlretrieve(url, path)
        if _sha256(path) != sha:
            os.remove(path)
            raise RuntimeError(f"checksum mismatch for {name}")


def _sha256(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


_lock = threading.Lock()  # OpenCV DNN objects are not thread-safe
_detector = None
_recognizer = None


def _models():
    global _detector, _recognizer
    if _recognizer is None:
        import cv2

        names = list(MODELS)
        _detector = cv2.FaceDetectorYN.create(os.path.join(MODELS_DIR, names[0]), "", (320, 320), 0.8, 0.3, 50)
        _recognizer = cv2.FaceRecognizerSF.create(os.path.join(MODELS_DIR, names[1]), "")
    return _detector, _recognizer


def warm_up() -> None:
    try:
        with _lock:
            _models()
        print("[face] models loaded", flush=True)
    except Exception as e:  # the API still serves everything except face routes
        print(f"[face] models unavailable: {e}", flush=True)


def embed(image_bytes: bytes) -> np.ndarray:
    """Return the L2-normalised 128-d embedding of the largest face in the photo."""
    import cv2

    img = cv2.imdecode(np.frombuffer(image_bytes, np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        raise FaceError("That file isn't a readable image")
    scale = MAX_SIDE / max(img.shape[:2])
    if scale < 1:
        img = cv2.resize(img, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)

    with _lock:
        detector, recognizer = _models()
        detector.setInputSize((img.shape[1], img.shape[0]))
        _, faces = detector.detect(img)
        if faces is None or len(faces) == 0:
            raise FaceError("No face found. Face the camera in good light.")
        face = max(faces, key=lambda f: f[2] * f[3])
        if min(face[2], face[3]) < MIN_FACE_PX:
            raise FaceError("Face is too small. Move closer to the camera.")
        feature = recognizer.feature(recognizer.alignCrop(img, face)).flatten().astype(np.float32)
    return feature / np.linalg.norm(feature)


def to_bytes(v: np.ndarray) -> bytes:
    return v.astype(np.float32).tobytes()


def from_bytes(b: bytes) -> np.ndarray:
    return np.frombuffer(b, dtype=np.float32)


def best_match(probe: np.ndarray, ids: list[int], matrix: np.ndarray) -> tuple[int | None, float]:
    """Cosine similarity against every enrolled face; returns (user_id, score)."""
    if not ids:
        return None, 0.0
    scores = matrix @ probe
    i = int(np.argmax(scores))
    return ids[i], float(scores[i])


if __name__ == "__main__":
    download_models()
    sys.exit(0)
