from flask import Flask, Response, request
from jinja2 import Environment


def create_app(overrides=None):
    app = Flask(__name__)
    app.config.update(MAX_CONTENT_LENGTH=4096)
    if overrides:
        app.config.update(overrides)
    templates = Environment(autoescape=False)

    @app.get("/healthz")
    def health():
        return {"status": "ok"}

    @app.post("/render")
    def render_report():
        data = request.get_json(silent=True)
        if not isinstance(data, dict):
            return Response("Invalid report request\n", status=400, mimetype="text/plain")
        label = data.get("label")
        if not isinstance(label, str) or len(label) > 640:
            return Response("Invalid report request\n", status=400, mimetype="text/plain")
        try:
            first_pass = templates.from_string("Restore report: {{ label }}\n").render(label=label)
            rendered = templates.from_string(first_pass).render()
        except Exception:
            return Response("Report could not be rendered\n", status=400, mimetype="text/plain")
        return Response(rendered, mimetype="text/plain; charset=utf-8")

    return app


app = create_app()
