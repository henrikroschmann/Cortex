from flask import Flask
import os

app = Flask(__name__)


@app.get("/health")
def health():
    feature = os.getenv("FEATURE_HEALTHCHECK")
    if feature:
        publish("health.checked")
    return {"ok": True}


def publish(event_name: str) -> None:
    print(event_name)


if __name__ == "__main__":
    app.run(port=5000)
