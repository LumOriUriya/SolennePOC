# Downloads the Google Fonts (OFL) used by the site into fonts/ and writes fonts/fonts.css. Run once.
import re, urllib.request, os
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36"
FAM = [
  ("Bodoni Moda", "Bodoni+Moda:ital,opsz,wght@0,6..96,400;1,6..96,400", "BodoniModa"),
  ("Playfair Display", "Playfair+Display:ital,wght@0,400;1,400", "PlayfairDisplay"),
  ("Frank Ruhl Libre", "Frank+Ruhl+Libre:wght@300;500", "FrankRuhlLibre"),
  ("Noto Naskh Arabic", "Noto+Naskh+Arabic:wght@400;500", "NotoNaskhArabic"),
  ("Jost", "Jost:wght@400;500", "Jost"),
  ("Heebo", "Heebo:wght@400;500", "Heebo"),
  ("Noto Sans Arabic", "Noto+Sans+Arabic:wght@400;500", "NotoSansArabic"),
]
KEEP = {"latin", "latin-ext", "cyrillic", "hebrew", "arabic"}
out = ["/* self-hosted Google Fonts (OFL), no request to Google */"]
os.chdir(os.path.join(os.path.dirname(__file__), "..", "fonts"))
for name, q, short in FAM:
    css = urllib.request.urlopen(urllib.request.Request("https://fonts.googleapis.com/css2?family=" + q + "&display=swap", headers={"User-Agent": UA})).read().decode()
    for sub, block in re.findall(r"/\* ([\w-]+) \*/\s*(@font-face \{.*?\})", css, re.S):
        if sub not in KEEP: continue
        if short == "PlayfairDisplay" and sub != "cyrillic": continue  # only the Cyrillic fallback for Bodoni Moda
        style = re.search(r"font-style: (\w+)", block).group(1)
        wt = re.search(r"font-weight: (\d+)", block).group(1)
        url = re.search(r"url\((.*?)\)", block).group(1)
        fn = f"{short}-{wt}{'i' if style == 'italic' else ''}-{sub}.woff2"
        if not os.path.exists(fn):
            open(fn, "wb").write(urllib.request.urlopen(url).read())
        out.append(f"/* {sub} */\n" + block.replace(url, fn))
open("fonts.css", "w", encoding="utf-8").write("\n".join(out) + "\n")
print(len(out) - 1, "faces")
