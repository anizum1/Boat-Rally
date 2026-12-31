"""Boat Rally on Streamlit.

The game itself is plain HTML, CSS and JavaScript in the game/ folder. This file packs it
into one page and shows it full screen. Run it with: streamlit run app.py
"""
import base64
import json
from pathlib import Path

import streamlit as st

GAME = Path(__file__).parent / "game"
THREE = "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js"


def files_stamp() -> float:
    """Changes when a game file is edited, so the packed page is rebuilt."""
    return max(p.stat().st_mtime for p in GAME.rglob("*") if p.is_file())


@st.cache_data(show_spinner=False, max_entries=1)
def packed_game(stamp: float) -> str:
    """One self-contained page: the stylesheet is inlined and each module becomes a data URL."""
    imports = {"three": THREE}
    for module in sorted((GAME / "js").glob("*.js")):
        code = base64.b64encode(module.read_bytes()).decode()
        imports[f"game/{module.name}"] = f"data:text/javascript;base64,{code}"

    html = (GAME / "index.html").read_text(encoding="utf-8")
    css = (GAME / "style.css").read_text(encoding="utf-8")
    start = html.index('<script type="importmap">')
    end = html.index("</script>", start) + len("</script>")
    import_map = json.dumps({"imports": imports})
    html = html[:start] + f'<script type="importmap">{import_map}</script>' + html[end:]
    return html.replace('<link rel="stylesheet" href="style.css">', f"<style>{css}</style>")


st.set_page_config(page_title="Boat Rally", page_icon="🚤", layout="wide", initial_sidebar_state="collapsed")
st.markdown(
    """<style>
    header[data-testid="stHeader"], footer, [data-testid="stToolbar"], [data-testid="stStatusWidget"] { display: none !important; }
    .stApp, body { background: #06272c; overflow: hidden; }
    .block-container { padding: 0 !important; max-width: none !important; }
    iframe { position: fixed; inset: 0; width: 100vw !important; height: 100vh !important; height: 100dvh !important; border: 0; z-index: 10; }
    </style>""",
    unsafe_allow_html=True,
)

page = packed_game(files_stamp())
if hasattr(st, "iframe"):
    st.iframe(page, height=800)
else:  # Streamlit versions before st.iframe
    import streamlit.components.v1 as components

    components.html(page, height=800)
