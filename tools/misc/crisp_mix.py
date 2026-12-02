"""Rebuild a Skin Sense S3 v2 episode mix (set/s3_v2.py's graph) with an optional crisper voice.

    python3 -I crisp_mix.py <workdir> <NN> [--yt] [--crisp LEVEL] --out mix.m4a

The voice, the bed and the foley are the saved parts of the original build; only the voice stems get the extra chain, so the
bed and foley are bit-identical. Restoration/EQ only: no resynthesis, no voice model; the voice stays Evelyn's.
LEVEL 0 = the original chain (used to check this rebuild against the saved mix), 1 = crisp, 2 = crisper.
"""
import argparse, json, subprocess, sys
from pathlib import Path

HP = ",".join(["highpass=f=150:poles=2"] * 4)
CRISP = {
    0: "",
    # 1 = crisp: a little less mud, presence and consonant bite, air; the high-cut keeps the shelf off the empty band above the
    # memo's 16 kHz limit. EQ only (no exciter, no de-esser: tested, the de-esser dulled the whole voice).
    1: ("volume=-3dB,equalizer=f=260:t=q:w=1.0:g=-1.5,equalizer=f=3200:t=q:w=1.0:g=3.5,equalizer=f=5600:t=q:w=1.2:g=3,"
        "highshelf=f=8000:g=5,lowpass=f=16500,"),
    2: ("volume=-4dB,equalizer=f=260:t=q:w=1.0:g=-2,equalizer=f=3200:t=q:w=1.0:g=4.5,equalizer=f=5600:t=q:w=1.2:g=4,"
        "highshelf=f=8000:g=6.5,lowpass=f=16500,"),
    # 3 = ultra: stronger presence and air, plus a controlled harmonic exciter that rebuilds the top end the phone memo never had
    # (the memo stops at 16 kHz); lowpass at 20 kHz.
    3: ("volume=-4dB,equalizer=f=260:t=q:w=1.0:g=-2,equalizer=f=3200:t=q:w=1.0:g=5,equalizer=f=5600:t=q:w=1.2:g=5,"
        "highshelf=f=7500:g=6,aexciter=level_in=1:level_out=1:amount=0.7:drive=3:blend=0:freq=7500:ceil=20000:listen=0,lowpass=f=20000,"),
}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("work"); ap.add_argument("nn"); ap.add_argument("--yt", action="store_true")
    ap.add_argument("--crisp", type=int, default=1); ap.add_argument("--vo-lufs", type=float, default=-17.0); ap.add_argument("--post-gain", type=float, default=0.0); ap.add_argument("--out", required=True)
    a = ap.parse_args()
    d = Path(a.work) / "films/channels/skincare" / f"ep{a.nn}v2"
    suf = "-yt" if a.yt else ""
    film = json.loads((d / f"film{suf}.json").read_text()) if (d / f"film{suf}.json").exists() else json.loads((d / "film.json").read_text())
    pace = float(film.get("pace", 1.2)); dur_o = float(film["dur"]); dur = round(dur_o / pace, 3)
    lines = json.loads((d / "vo/lines.json").read_text())["lines"]
    files = {L["id"]: d / "vo" / L["file"] for L in lines}
    if a.yt and (d / "vo/yt/lines.json").exists():           # the YouTube cut says "subscribe": its last line is the vo/yt take
        y = json.loads((d / "vo/yt/lines.json").read_text())["lines"][0]
        last = list(film["lines"])[-1]
        cand = [d / "vo/yt" / y["file"], d / "vo" / y["file"]]
        files[last] = next(p for p in cand if p.exists())
    ins = ["-i", str(d / f"bed{suf}.wav")]
    fl = ["[0:a]aformat=sample_rates=48000:channel_layouts=stereo[b]"]; names = []
    for i, (lid, (st, _en, _beat)) in enumerate(film["lines"].items()):
        ins += ["-i", str(files[lid])]; ms = int(st * 1000)
        fl.append(f"[{i + 1}:a]{HP},{CRISP[a.crisp]}aformat=sample_rates=48000:channel_layouts=stereo,"
                  f"loudnorm=I={a.vo_lufs}:TP=-3:LRA=7,adelay={ms}|{ms}[v{i}]"); names.append(f"[v{i}]")   # EQ after the level step: the lift is not normalised away
    n = len(names)
    fl.append("".join(names) + f"amix=inputs={n}:normalize=0,atrim=0:{dur_o},rubberband=tempo={pace}:transients=smooth:detector=soft:formant=preserved[vm]")
    tail = "[b][vm]"
    if (d / f"foley{suf}.wav").exists():
        ins += ["-i", str(d / f"foley{suf}.wav")]; fl.append(f"[{n + 1}:a]aformat=sample_rates=48000:channel_layouts=stereo[f]"); tail += "[f]"
    fl.append(f"{tail}amix=inputs={tail.count('[')}:normalize=0,atrim=0:{dur},loudnorm=I=-15.2:TP=-1.6:LRA=7,volume={a.post_gain}dB,alimiter=limit=-1.6dB:level=disabled,atrim=0:{dur}[o]")
    subprocess.run(["ffmpeg", "-v", "error", "-y", *ins, "-filter_complex", ";".join(fl), "-map", "[o]", "-ar", "48000",
                    "-c:a", "aac", "-b:a", "320k", a.out], check=True)
    print("ok", a.nn, suf or "(follow)", "crisp", a.crisp, "dur", dur)


main()
