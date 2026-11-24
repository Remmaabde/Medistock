#!/usr/bin/env bash
set -euo pipefail

BOOKS=(
  "MEDISTOCK_DEEP_ENGINEERING_BOOK|MediStock — Deep Architecture & Engineering Book"
  "ETHIOPIA_PAYMENTS_IMPLEMENTATION_AND_MONETIZATION_BOOK|MediStock — Ethiopia Payments, Implementation & Monetization Playbook"
)

DESKTOP_DIR="/home/rema/Desktop/MediStock-Docs"
mkdir -p "$DESKTOP_DIR"

for entry in "${BOOKS[@]}"; do
  IFS='|' read -r base title <<< "$entry"
  TXT_IN="docs/${base}.txt"
  if [ ! -f "$TXT_IN" ]; then
    echo "[SKIP] Missing $TXT_IN"
    continue
  fi
  HTML_OUT="docs/${base}.html"
  PDF_OUT="docs/${base}.pdf"

  python3 - "$TXT_IN" "$HTML_OUT" "$title" << 'PYEOF'
import html, sys
txt_path, html_path, title = sys.argv[1], sys.argv[2], sys.argv[3]
with open(txt_path, "r") as f:
    content = html.escape(f.read())

doc = f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>{html.escape(title)}</title>
  <style>
    @page {{ size: A4; margin: 14mm; }}
    body {{ font-family: 'Liberation Sans', Arial, sans-serif; color: #111827; line-height: 1.5; max-width: 920px; margin: 0 auto; padding: 20px; }}
    h1 {{ color: #059669; border-bottom: 2px solid #059669; padding-bottom: 8px; font-size: 20px; }}
    pre {{ font-family: 'Liberation Mono', 'Courier New', monospace; font-size: 10.5px; line-height: 1.45; background: #f9fafb; border: 1px solid #e5e7eb; padding: 14px; border-radius: 8px; white-space: pre-wrap; word-break: break-word; }}
  </style>
</head>
<body>
  <h1>{html.escape(title)}</h1>
  <pre>{content}</pre>
</body>
</html>
"""
with open(html_path, "w") as f:
    f.write(doc)
PYEOF

  if command -v google-chrome >/dev/null 2>&1; then
    google-chrome --headless --no-sandbox --disable-gpu --print-to-pdf="$PDF_OUT" "file://$(pwd)/$HTML_OUT"
    echo "[PDF OK] $PDF_OUT"
  elif command -v chromium >/dev/null 2>&1; then
    chromium --headless --no-sandbox --disable-gpu --print-to-pdf="$PDF_OUT" "file://$(pwd)/$HTML_OUT"
    echo "[PDF OK] $PDF_OUT"
  elif command -v chromium-browser >/dev/null 2>&1; then
    chromium-browser --headless --no-sandbox --disable-gpu --print-to-pdf="$PDF_OUT" "file://$(pwd)/$HTML_OUT"
    echo "[PDF OK] $PDF_OUT"
  elif command -v libreoffice >/dev/null 2>&1; then
    libreoffice --headless --convert-to pdf --outdir docs "$HTML_OUT" >/dev/null
    echo "[PDF OK] $PDF_OUT"
  elif command -v wkhtmltopdf >/dev/null 2>&1; then
    wkhtmltopdf "$HTML_OUT" "$PDF_OUT"
    echo "[PDF OK] $PDF_OUT"
  else
    echo "[HTML/TXT OK] Install wkhtmltopdf (sudo apt install -y wkhtmltopdf) and re-run to auto-render PDF: $HTML_OUT"
  fi

  cp -f "$TXT_IN" "$HTML_OUT" "$DESKTOP_DIR/"
  [ -f "$PDF_OUT" ] && cp -f "$PDF_OUT" "$DESKTOP_DIR/"
done

echo "All books copied to: $DESKTOP_DIR"
ls -lh "$DESKTOP_DIR"
