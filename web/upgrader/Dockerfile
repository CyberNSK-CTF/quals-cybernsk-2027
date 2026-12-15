FROM python:3.11-slim

WORKDIR /app
COPY app/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY app/app.py app/flag_image.py ./
COPY app/fonts/ ./fonts/
COPY app/public/ ./public/

RUN mkdir -p /app/data && chown 10001:10001 /app/data
USER 10001:10001

EXPOSE 8080
CMD ["python", "-u", "app.py", "--host", "0.0.0.0"]
