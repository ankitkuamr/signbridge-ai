from fastapi import APIRouter, UploadFile, File, HTTPException
import os
import tempfile
import logging
import re
import numpy as np
from config import config

try:
    import whisper  # Use OpenAI Whisper
except Exception as exc:  # pragma: no cover - failure is handled at runtime
    whisper = None
    whisper_import_error = exc
else:
    whisper_import_error = None

router = APIRouter()

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(BASE_DIR, "..", "..")) 

logging.basicConfig(level=getattr(logging, config.LOG_LEVEL))

@router.post("/transcribe")
async def transcribe(audio: UploadFile = File(...)):
    if whisper is None:
        raise HTTPException(
            status_code=503,
            detail=(
                "Whisper is unavailable in this environment. "
                f"Import failed: {whisper_import_error}"
            ),
        )

    input_filepath = None
    try:
        # Save the uploaded file to a temporary location
        suffix = os.path.splitext(audio.filename or "")[-1] or ".webm"
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as input_file:
            contents = await audio.read()
            if not contents:
                raise HTTPException(status_code=400, detail="Empty audio file uploaded.")
            input_file.write(contents)
            input_filepath = input_file.name
        logging.info(f"Uploaded audio saved to temporary file: {input_filepath} ({len(contents)} bytes)")

        # Load Whisper model using configuration
        model = whisper.load_model(config.WHISPER_MODEL, device=config.WHISPER_DEVICE)
        fp16 = config.WHISPER_DEVICE.lower() != "cpu"

        # Load audio into numpy and normalize peak amplitude to handle quiet recordings
        audio_data = whisper.load_audio(input_filepath)
        duration_sec = len(audio_data) / 16000.0
        peak = float(np.max(np.abs(audio_data))) if len(audio_data) > 0 else 0.0
        logging.info(f"Loaded audio: duration={duration_sec:.2f}s, peak={peak:.4f}")

        # If audio is not completely dead silence, normalize peak amplitude to 0.95
        if peak > 0.001:
            audio_data = (audio_data / peak) * 0.95

        # Primary transcription pass
        result = model.transcribe(
            audio_data,
            fp16=fp16,
            temperature=(0.0, 0.2, 0.4),
            no_speech_threshold=0.85,
            logprob_threshold=-1.5,
            condition_on_previous_text=False,
        )
        transcription = result.get("text", "").strip()

        # Fallback pass if primary didn't pick up speech and audio has length
        if not transcription and len(audio_data) > 4000:
            logging.info("Primary pass returned empty, attempting sensitive fallback pass...")
            fallback_result = model.transcribe(
                audio_data,
                fp16=fp16,
                temperature=0.0,
                no_speech_threshold=None,
                logprob_threshold=None,
                condition_on_previous_text=False,
            )
            transcription = fallback_result.get("text", "").strip()

        # Clean transcription to remove timestamps like [00:00:00.000 --> 00:00:04.240]
        cleaned_lines = []
        for line in transcription.splitlines():
            cleaned_line = re.sub(r"\[\d{2}:\d{2}:\d{2}\.\d{3} --> \d{2}:\d{2}:\d{2}\.\d{3}\]", "", line).strip()
            if cleaned_line:
                cleaned_lines.append(cleaned_line)
        cleaned_transcription = " ".join(cleaned_lines)

        logging.info(f"Final transcription: '{cleaned_transcription}'")
        return {"text": cleaned_transcription}

    except Exception as exc:
        logging.error(f"Error in transcribe endpoint: {exc}")
        raise HTTPException(status_code=500, detail=f"Transcription error: {str(exc)}")

    finally:
        if input_filepath and os.path.exists(input_filepath):
            try:
                os.remove(input_filepath)
            except Exception:
                pass
