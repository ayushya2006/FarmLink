# FarmLink voice service

Independent FastAPI boundary for self-hosted Whisper transcription. Planned endpoint: `POST /transcribe` with multipart `audio` and optional `language` (`kn`, `hi`, `en`, `te`), returning `{ "text": "...", "language": "..." }`.

Deploy separately with Python 3.11+, FastAPI, Uvicorn and `faster-whisper`. Keep the service behind authentication and rate limiting in production.
