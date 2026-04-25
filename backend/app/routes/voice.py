"""Voice routes: AWS Transcribe streaming (WS) + Polly TTS (POST)."""
from __future__ import annotations

import asyncio
import base64
import json
import logging

import os

import boto3
from amazon_transcribe.auth import StaticCredentialResolver
from amazon_transcribe.client import TranscribeStreamingClient
from amazon_transcribe.handlers import TranscriptResultStreamHandler
from amazon_transcribe.model import TranscriptEvent
from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect, Depends
from pydantic import BaseModel
from sqlmodel import Session, select

from app.config import (
    AWS_ACCESS_KEY_ID,
    AWS_REGION,
    AWS_SECRET_ACCESS_KEY,
)
from app.db import get_session
from app.deps import current_user
from app.models import AuthSession, User
from app.security import hash_token

router = APIRouter(prefix="/api/voice", tags=["voice"])
log = logging.getLogger("voice")


# ──────────────────────────────────────────────────────────────────────────
# TTS — Polly
# ──────────────────────────────────────────────────────────────────────────


class SpeakIn(BaseModel):
    text: str
    voice: str = "Joanna"


@router.post("/speak")
def speak(body: SpeakIn, _user: User = Depends(current_user)):
    if not body.text.strip():
        raise HTTPException(400, "empty text")
    if not (AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY):
        raise HTTPException(500, "AWS credentials not configured")

    # AWS_SESSION_TOKEN is optional; boto3 picks it up from env if present.
    polly = boto3.client(
        "polly",
        region_name=AWS_REGION,
        aws_access_key_id=AWS_ACCESS_KEY_ID,
        aws_secret_access_key=AWS_SECRET_ACCESS_KEY,
        aws_session_token=os.getenv("AWS_SESSION_TOKEN") or None,
    )
    res = polly.synthesize_speech(
        Text=body.text[:2800],
        OutputFormat="mp3",
        VoiceId=body.voice,
        Engine="neural",
    )
    audio = res["AudioStream"].read()
    return {"audio_base64": base64.b64encode(audio).decode("ascii"), "format": "mp3"}


# ──────────────────────────────────────────────────────────────────────────
# STT — Transcribe Streaming via WebSocket
# ──────────────────────────────────────────────────────────────────────────


class _Handler(TranscriptResultStreamHandler):
    def __init__(self, output_stream, ws: WebSocket):
        super().__init__(output_stream)
        self.ws = ws
        self.full = ""

    async def handle_transcript_event(self, ev: TranscriptEvent):
        for r in ev.transcript.results:
            if not r.alternatives:
                continue
            text = r.alternatives[0].transcript
            if r.is_partial:
                await self.ws.send_json({"type": "partial", "text": text})
            else:
                self.full = (self.full + " " + text).strip()
                await self.ws.send_json({"type": "final", "text": text})


def _user_from_token(db: Session, token: str | None) -> User | None:
    if not token:
        return None
    th = hash_token(token)
    sess = db.exec(select(AuthSession).where(AuthSession.token_hash == th)).first()
    if not sess:
        return None
    return db.get(User, sess.user_id)


@router.websocket("/transcribe")
async def transcribe(ws: WebSocket, db: Session = Depends(get_session)):
    """Client streams 16-bit PCM @ 16kHz mono. Server forwards to AWS Transcribe."""
    token = ws.query_params.get("token")
    user = _user_from_token(db, token)
    if not user:
        await ws.close(code=4401)
        return

    await ws.accept()

    if not (AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY):
        await ws.send_json({"type": "error", "error": "AWS credentials not configured"})
        await ws.close()
        return

    creds = StaticCredentialResolver(
        access_key_id=AWS_ACCESS_KEY_ID,
        secret_access_key=AWS_SECRET_ACCESS_KEY,
        session_token=os.getenv("AWS_SESSION_TOKEN") or None,
    )
    client = TranscribeStreamingClient(region=AWS_REGION, credential_resolver=creds)
    stream = await client.start_stream_transcription(
        language_code="en-US",
        media_sample_rate_hz=16000,
        media_encoding="pcm",
    )
    handler = _Handler(stream.output_stream, ws)
    handler_task = asyncio.create_task(handler.handle_events())

    try:
        while True:
            msg = await ws.receive()
            if "bytes" in msg and msg["bytes"] is not None:
                await stream.input_stream.send_audio_event(audio_chunk=msg["bytes"])
            elif "text" in msg and msg["text"]:
                try:
                    data = json.loads(msg["text"])
                except Exception:
                    continue
                if data.get("type") == "stop":
                    break
            else:
                # disconnection
                break
    except WebSocketDisconnect:
        pass
    except Exception as e:
        log.exception("transcribe error: %s", e)
        try:
            await ws.send_json({"type": "error", "error": str(e)})
        except Exception:
            pass
    finally:
        try:
            await stream.input_stream.end_stream()
        except Exception:
            pass
        try:
            await asyncio.wait_for(handler_task, timeout=2)
        except Exception:
            pass
        try:
            await ws.send_json({"type": "done", "text": handler.full})
        except Exception:
            pass
        try:
            await ws.close()
        except Exception:
            pass
