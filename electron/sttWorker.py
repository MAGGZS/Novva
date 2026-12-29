import json
import os
import sys
import traceback
import wave
import numpy as np

# Persistent warm PT-BR Speech-to-Text worker powered by faster-whisper
# Protocol: reads one JSON line per request from stdin: {"id": "...", "wav": "C:\\...\\clip.wav", "lang": "pt"}
# Writes one JSON line per response to stdout: {"id": "...", "ok": true, "text": "..."}


def read_wav_float32(wav_path):
    """Read 16kHz mono 16-bit PCM WAV directly into float32 numpy array (bypasses PyAV)."""
    with wave.open(wav_path, "rb") as wf:
        frames = wf.readframes(wf.getnframes())
        channels = wf.getnchannels()
    pcm = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
    if channels > 1:
        pcm = pcm.reshape(-1, channels).mean(axis=1)
    return pcm

def emit(obj):
    sys.stdout.write(json.dumps(obj, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def load_model():
    from faster_whisper import WhisperModel

    # Prefer already-cached models first for instant zero-network boot
    candidates = [
        ("small", True),
        ("base", True),
        ("tiny", True),
        ("small", False),
    ]
    last_err = None
    for name, local_only in candidates:
        try:
            model = WhisperModel(
                name,
                device="cpu",
                compute_type="int8",
                cpu_threads=min(4, os.cpu_count() or 4),
                local_files_only=local_only,
            )
            return model, name
        except Exception as exc:
            last_err = exc
    raise RuntimeError(f"Falha ao carregar WhisperModel: {last_err}")


def main():
    try:
        model, model_name = load_model()
        emit({"ready": True, "model": model_name})
    except Exception as exc:
        emit({"ready": False, "error": str(exc)})
        sys.exit(1)

    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue
        req_id = None
        try:
            req = json.loads(line)
            req_id = req.get("id")
            if req.get("cmd") == "ping":
                emit({"id": req_id, "ok": True, "text": "pong"})
                continue
            wav_path = req.get("wav")
            lang = req.get("lang") or "pt"
            if not wav_path or not os.path.exists(wav_path):
                emit({"id": req_id, "ok": False, "error": "Arquivo de áudio não encontrado."})
                continue

            audio = read_wav_float32(wav_path)
            is_interim = bool(req.get("interim"))
            prompt_hint = req.get("prompt") or "Ei Novva, Nova, bom dia, abrir, lembrete, timer, WhatsApp, Spotify."
            segments, _info = model.transcribe(
                audio,
                language=lang,
                beam_size=1,
                best_of=1,
                without_timestamps=True,
                initial_prompt=prompt_hint,
                vad_filter=True,
                vad_parameters={"min_silence_duration_ms": 220 if is_interim else 320},
                no_speech_threshold=0.65,
                condition_on_previous_text=False,
            )
            text = " ".join(seg.text.strip() for seg in segments if seg.text and seg.text.strip()).strip()
            emit({"id": req_id, "ok": True, "text": text})
        except Exception as exc:
            emit({
                "id": req_id,
                "ok": False,
                "error": str(exc),
                "trace": traceback.format_exc(limit=2),
            })


if __name__ == "__main__":
    main()
