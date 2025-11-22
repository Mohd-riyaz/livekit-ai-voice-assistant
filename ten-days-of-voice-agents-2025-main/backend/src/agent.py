import logging
import os
from pathlib import Path
from dotenv import load_dotenv
load_dotenv(dotenv_path=Path(__file__).resolve().parents[1] / ".env", override=True)


from livekit.agents import (
    Agent,
    AgentSession,
    JobContext,
    JobProcess,
    MetricsCollectedEvent,
    RoomInputOptions,
    WorkerOptions,
    cli,
    metrics,
    tokenize,
)

# MODELS
from livekit.plugins import (
    murf,
    silero,
    google,
    deepgram,
    noise_cancellation,
)

# TURN DETECTOR (required)
from livekit.plugins.turn_detector.multilingual import MultilingualModel

logger = logging.getLogger("agent")


# -----------------------------------------------------
# LOAD ENVIRONMENT VARIABLES (correct fix)
# -----------------------------------------------------

# backend/src/agent.py → env file is in backend/.env
load_dotenv("../.env")




print("GOOGLE_API_KEY =", os.getenv("GOOGLE_API_KEY"))
print("DEEPGRAM_API_KEY =", os.getenv("DEEPGRAM_API_KEY"))


# -----------------------------------------------------
# AGENT DEFINITION
# -----------------------------------------------------
class Assistant(Agent):
    def __init__(self):
        super().__init__(
            instructions=(
                "You are a helpful voice AI assistant. "
                "Speak in short, simple, friendly sentences. "
                "Avoid emojis."
            )
        )


# -----------------------------------------------------
# PREWARM VAD MODEL
# -----------------------------------------------------
def prewarm(proc: JobProcess):
    proc.userdata["vad"] = silero.VAD.load()
    print("✔ Silero VAD prewarmed!")


# -----------------------------------------------------
# WORKER ENTRYPOINT
# -----------------------------------------------------
async def entrypoint(ctx: JobContext):
    ctx.log_context_fields = {"room": ctx.room.name}

    # -------------- AGENT SESSION -------------------
    session = AgentSession(
        stt=deepgram.STT(model="nova-3"),
        llm=google.LLM(model="gemini-2.5-flash"),
        tts=murf.TTS(
            voice="en-US-matthew",
            style="Conversation",
            tokenizer=tokenize.basic.SentenceTokenizer(min_sentence_len=2),
            text_pacing=True,
        ),

        # Required
        turn_detection=MultilingualModel(),
        vad=ctx.proc.userdata["vad"],

        preemptive_generation=True,
    )

    # -------------- METRICS --------------------------
    usage_collector = metrics.UsageCollector()

    @session.on("metrics_collected")
    def on_metrics(ev: MetricsCollectedEvent):
        metrics.log_metrics(ev.metrics)
        usage_collector.collect(ev.metrics)

    async def log_usage():
        logger.info("Usage summary: %s", usage_collector.get_summary())

    ctx.add_shutdown_callback(log_usage)

    # -------------- START SESSION ---------------------
    await session.start(
        agent=Assistant(),
        room=ctx.room,
        room_input_options=RoomInputOptions(
            noise_cancellation=noise_cancellation.BVC(),
        ),
    )

    # -------------- CONNECT ---------------------------
    await ctx.connect()


# -----------------------------------------------------
# RUN WORKER
# -----------------------------------------------------
if __name__ == "__main__":
    cli.run_app(
        WorkerOptions(
            entrypoint_fnc=entrypoint,
            prewarm_fnc=prewarm,
            agent_name="voice-assistant",
        )
    )
