"""Modal deployment of the worker (used when the API runs with WORKER_MODE=modal).

Deploy:  modal deploy worker/modal_app.py   (worker + the API web endpoint)
Secrets: a Modal secret named "innebandy-worker" with STORAGE_BACKEND=s3,
         S3_* variables, SUPABASE_URL and SUPABASE_ANON_KEY.

A second instance (e.g. for FloorballTactix, with its own Supabase project) is
deployed from the same code by setting these at deploy time:
  MODAL_APP_NAME     app name, also the secret name (default innebandy-worker)
  CORS_ORIGINS       comma-separated web origins allowed to call the API
  CORS_ORIGIN_REGEX  optional regex for preview origins

Phase 1 only has CPU transcoding; GPU functions for the analysis pipeline are
added from phase 3.
"""

import os
from pathlib import Path

import modal

APP_NAME = os.environ.get("MODAL_APP_NAME", "innebandy-worker")
CORS_ORIGINS = os.environ.get("CORS_ORIGINS", "http://localhost:3000")
CORS_ORIGIN_REGEX = os.environ.get("CORS_ORIGIN_REGEX")

image = (
    modal.Image.debian_slim(python_version="3.12")
    .apt_install("ffmpeg")
    .pip_install("httpx", "boto3")
    .env({"MODAL_APP_NAME": APP_NAME})
    .add_local_python_source("innebandy_worker")
)

# The API (innebandy/api) as a web endpoint. The web app reaches it same-origin
# through the /api route in the repo's vercel.json.
api_image = (
    modal.Image.debian_slim(python_version="3.12")
    .pip_install("fastapi>=0.115", "httpx", "boto3", "pydantic-settings>=2.4", "modal>=1.0")
    .env({"WORKER_MODE": "modal", "MODAL_APP_NAME": APP_NAME, "CORS_ORIGINS": CORS_ORIGINS,
          **({"CORS_ORIGIN_REGEX": CORS_ORIGIN_REGEX} if CORS_ORIGIN_REGEX else {})})
    .add_local_python_source("innebandy_worker")
    .add_local_dir(Path(__file__).resolve().parent.parent / "api" / "app", "/root/app")
)

app = modal.App(APP_NAME, image=image)


@app.function(image=api_image, secrets=[modal.Secret.from_name(APP_NAME)], scaledown_window=300)
@modal.concurrent(max_inputs=50)
@modal.asgi_app()
def api():
    from app.main import app as fastapi_app

    return fastapi_app


@app.function(cpu=4, memory=4096, timeout=3 * 3600,
              secrets=[modal.Secret.from_name(APP_NAME)])
def transcode_job(job_id: str, token: str, original_key: str) -> dict:
    from innebandy_worker.jobs import JobRef, Reporter, run_transcode_job
    from innebandy_worker.storage import storage_from_env

    report = Reporter(os.environ["SUPABASE_URL"], os.environ["SUPABASE_ANON_KEY"], JobRef(job_id, token))
    return run_transcode_job(storage_from_env(), original_key, report)
