import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import CORS_ORIGINS
from app.db import init_db
from app.services.reminder_worker import auto_nudge_loop
from app.routes import auth as auth_routes
from app.routes import bunq as bunq_routes
from app.routes import chat as chat_routes
from app.routes import debts as debts_routes
from app.routes import friends as friends_routes
from app.routes import splits as splits_routes
from app.routes import goals as goals_routes
from app.routes import notifications as notifications_routes
from app.routes import users as users_routes
from app.routes import voice as voice_routes


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    task = asyncio.create_task(auto_nudge_loop())
    try:
        yield
    finally:
        task.cancel()
        try:
            await task
        except (asyncio.CancelledError, Exception):
            pass


app = FastAPI(title="Splitq API", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_routes.router)
app.include_router(friends_routes.router)
app.include_router(splits_routes.router)
app.include_router(debts_routes.router)
app.include_router(users_routes.router)
app.include_router(chat_routes.router)
app.include_router(bunq_routes.router)
app.include_router(notifications_routes.router)
app.include_router(goals_routes.router)
app.include_router(voice_routes.router)


@app.get("/health")
def health():
    return {"ok": True, "service": "splitq", "version": "0.1.0"}
