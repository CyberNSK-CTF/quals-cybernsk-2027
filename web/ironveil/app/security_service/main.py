import os
import time

import uvicorn

from app import environment

environment.load()

STARTUP_DELAY = int(os.getenv("STARTUP_DELAY", "60"))

if __name__ == "__main__":
    time.sleep(STARTUP_DELAY)
    uvicorn.run("app.core:app", host="0.0.0.0", port=8000, reload=False)
