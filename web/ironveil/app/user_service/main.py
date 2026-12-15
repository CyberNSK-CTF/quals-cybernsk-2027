import uvicorn

from app import environment

environment.load()

if __name__ == "__main__":
    uvicorn.run("app.core:app", host="0.0.0.0", port=8000, reload=False)
