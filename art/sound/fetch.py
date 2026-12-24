"""Loads the free recordings named in sources.json into art/bake/sound/raw/. They are data: only ffmpeg ever opens them."""
import json
import os
import time
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "..", "bake", "sound", "raw")
AGENT = {"User-Agent": "sound-source-fetch/1.0"}


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=180).read()


def main():
    os.makedirs(RAW, exist_ok=True)
    with open(os.path.join(HERE, "sources.json")) as f:
        sources = json.load(f)
    have = {f.rsplit(".", 1)[0] for f in os.listdir(RAW)}
    for s in sources:
        if s["name"] in have:
            continue
        if s["site"] == "archive":
            path = s["file"][:-4] + ".flac"  # the same take, smaller
            url = f"https://archive.org/download/{s['item']}/{urllib.parse.quote(path)}"
        else:
            path = s["file"]
            url = "https://commons.wikimedia.org/wiki/Special:FilePath/" + urllib.parse.quote(path.removeprefix("File:"))
        data = get(url)
        with open(os.path.join(RAW, s["name"] + "." + path.rsplit(".", 1)[1]), "wb") as f:
            f.write(data)
        print(s["name"], len(data) // 1024, "KB", flush=True)
        time.sleep(2)


if __name__ == "__main__":
    main()
