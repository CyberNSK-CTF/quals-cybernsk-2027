from io import BytesIO
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


FONT_PATH = Path(__file__).with_name("fonts") / "Exo2.ttf"


def render_flag_png(flag):
    font = ImageFont.truetype(str(FONT_PATH), 42)
    label_font = ImageFont.truetype(str(FONT_PATH), 22)
    lines = []
    for paragraph in flag.split("\n"):
        current = ""
        for character in paragraph:
            if current and font.getlength(current + character) > 1380:
                lines.append(current)
                current = ""
            current += character
        lines.append(current)

    width = max(720, min(1540, int(max(font.getlength(line) for line in lines)) + 128))
    line_height = 62
    height = 144 + len(lines) * line_height
    picture = Image.new("RGB", (width, height), "#17181c")
    drawing = ImageDraw.Draw(picture)
    drawing.rounded_rectangle((1, 1, width - 2, height - 2), radius=18, outline="#ffda0b", width=2)
    drawing.text((64, 34), "flag", font=label_font, fill="#ffda0b", anchor="lt")
    for index, line in enumerate(lines):
        drawing.text((64, 98 + index * line_height), line, font=font, fill="#f6f6f7", anchor="lt")
    buffer = BytesIO()
    picture.save(buffer, format="PNG", optimize=True)
    return buffer.getvalue()
