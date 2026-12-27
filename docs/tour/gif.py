"""Writes the frames of gif.mjs as one GIF: python3 gif.py <folder> <out.gif>. Needs PIL and numpy.

What happens runs up to a third faster than it did, the waiting between much faster, and no frame is taken while the words
of a sentence are still blurred on their way in. It ends in the hand it began with, and the last frames dissolve into the first,
so the picture closes on itself. A GIF is large where neighbouring points differ, so three things are given away until it
fits, all too small to be seen: the faint grain of the ground is laid flat, a point that hardly changed since the last frame
keeps its colour, and a colour may be written as its near neighbour where that lets a whole run of points be said by one word.
"""
import json, multiprocessing, os, struct, sys
import numpy as np
from PIL import Image, ImageFilter

folder, out = sys.argv[1:3]
WIDE, LIMIT, SEAM, RUNS = 800, 4_990_000, 3, 5
told = json.load(open(os.path.join(folder, 'times.json')))
times, m = told['times'], told['marks']
clear = np.array([not any(a - .05 <= t <= b + .02 for a, b in told['blurred']) for t in times])


def frame(i):
    im = Image.open(os.path.join(folder, f'{i:05d}.jpg')).convert('RGB')
    return np.asarray(im.resize((WIDE, round(im.height * WIDE / im.width)), Image.LANCZOS)).astype(np.int16)


when = np.array(times)
# Stretches of the recording: from, to, how many frames each has here, and how long one of them lasts, in hundredths of a second.
STRETCHES = ((m['typed'], m['sent'] + .1, 8, 11), (m['sent'] + .1, m['framed'], 7, 11), (m['framed'], m['whole'], 5, 11),
             (m['whole'], m['parts'], 3, 25), (m['parts'], m['parted'], 32, 11), (m['parted'], m['gogh'], 6, 11),
             (m['gogh'], m['on2'], 12, 14), (m['on2'], m['wave'], 6, 11), (m['wave'], m['end'], 12, 14))
# The frames of a stretch, evenly over the time in which the words are clear.
moments, lasts, stretch = [], [], []
for number, (start, stop, n, each) in enumerate(STRETCHES):
    within = (when >= start) & (when < stop)
    fit = np.flatnonzero(within & clear) if (within & clear).any() else np.flatnonzero(within)
    passed = np.cumsum(np.minimum(np.diff(when[fit], prepend=when[fit[0]]), .1))
    moments += [int(fit[np.abs(passed - passed[-1] * k / n).argmin()]) for k in range(n)]
    lasts += [each] * n; stretch += [number] * n


full = [frame(i) for i in moments]
HIGH = full[0].shape[0]
# It ends in the hand it began with, on another print: the last frames dissolve into the first, so the picture closes on itself.
for k in range(SEAM):
    full[k - SEAM] = np.round(full[k - SEAM] + (full[0] - full[k - SEAM]) * (k + 1) / (SEAM + 1)).astype(np.int16)


# One frame in the words of a GIF (LZW). `others[kind][a]` holds the colours that may stand for a point of that kind whose
# colour is a; a point of kind 0 is left as it was (255). Several near runs are followed at once and the longest is written,
# the nearest of them if they end together. Gives the bytes and what was written.
def packed(colours, kinds, others):
    clear, words, width, size = 256, {}, 9, 258
    data, held, bits, wrote, runs = bytearray(), clear, 9, bytearray(), []

    def write(word, path):
        nonlocal held, bits
        points = bytearray()
        while path:
            path, q = path; points.append(q)
        points.reverse(); wrote.extend(points)
        held |= word << bits; bits += width
        while bits >= 8:
            data.append(held & 255); held >>= 8; bits -= 8

    for a, kind in zip(colours, kinds):
        p = a if kind else 255
        on, met = [], set()
        for word, path in runs:
            longer = words.get(word << 8 | p)
            if longer is not None and longer not in met:
                met.add(longer); on.append((longer, (path, p)))
        for word, path in runs if len(on) < RUNS else ():
            for q in others[kind][a]:
                longer = words.get(word << 8 | q)
                if longer is not None and longer not in met:
                    met.add(longer); on.append((longer, (path, q)))
                    if len(on) >= RUNS:
                        break
            if len(on) >= RUNS:
                break
        if on:
            runs = on; continue
        if runs:
            write(*runs[0])
            if size < 4096:
                words[runs[0][0] << 8 | p] = size
                if size == 1 << width and width < 12:
                    width += 1
                size += 1
            else:
                held |= clear << bits; bits += width; words = {}; width, size = 9, 258
        runs = [(p, (None, p))]
    write(*runs[0])
    if size == 1 << width and width < 12:
        width += 1
    held |= 257 << bits; bits += width
    while bits > 0:
        data.append(held & 255); held >>= 8; bits -= 8
    return bytes(data), np.frombuffer(bytes(wrote), np.uint8)


# A frame without what differs from its surroundings by less than `faint`: threads, letters and edges stay as they are. With it,
# where it is textured: there the eye does not see what it sees at once on a flat ground.
def smooth(f, faint):
    around = np.asarray(Image.fromarray(f.astype(np.uint8)).filter(ImageFilter.GaussianBlur(3))).astype(np.int16)
    apart = np.abs(f - around).max(axis=2)
    keep = np.clip((apart[..., None] - faint) / faint, 0, 1)
    texture = np.asarray(Image.fromarray((apart > faint).astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(5))) > 0
    return np.round(around + (f - around) * keep).astype(np.int16), texture


def written(step):
    faint, still, colours, loose = step
    frames, textures = zip(*(smooth(f, faint) for f in full))
    # A palette for each stretch, made from a sheet of its frames, in which colours unlike the ground count four times: a bird
    # is small beside it. 255 is the point that is left as it was.
    scenes = []
    for number in range(len(STRETCHES)):
        some = [f[::2, ::2].reshape(-1, 3) for f, w in zip(frames, stretch) if w == number]
        sheet = np.concatenate(some[::max(1, len(some) // 10)]).clip(0, 255).astype(np.uint8)
        tint = np.diff(sheet.astype(int), axis=1)
        strong = sheet[np.abs(tint - np.median(tint, axis=0)).max(axis=1) > 40]
        sheet = np.concatenate([sheet] + [strong] * 3); sheet = sheet[:len(sheet) // 400 * 400].reshape(-1, 400, 3)
        palette = Image.fromarray(sheet).quantize(colors=colours, method=Image.Quantize.MEDIANCUT, kmeans=2, dither=Image.Dither.NONE)
        table = (palette.getpalette() + [0] * 768)[:768]
        rgb = np.array(table).reshape(256, 3).astype(np.int32)[:colours]
        change = rgb[:, None] - rgb[None]
        apart = (np.abs(change) * np.array([2, 4, 1])).sum(axis=2) / 7 + np.abs(change[..., 0] - change[..., 2]) / 3 \
            + np.abs(change[..., 1] - (change[..., 0] + change[..., 2]) / 2) * 2
        near = lambda most: [[int(j) for j in np.argsort(apart[i]) if j != i and apart[i][j] <= most][:40] for i in range(colours)]
        calm, rough = near(loose * .4), near(loose * 1.5)
        # A point left as it was, one of a flat ground, one of a texture, and one of a texture that changed only a little.
        scenes.append((palette, bytes(table), rgb, ([[i] + calm[i] for i in range(colours)], calm, rough, [rough[i] + [255] for i in range(colours)])))
    body = [b'GIF89a' + struct.pack('<HHBBB', WIDE, HIGH, 0xF7, 0, 0) + scenes[0][1] + b'\x21\xFF\x0BNETSCAPE2.0\x03\x01\x00\x00\x00']
    shown = None
    for f, texture, each, w in zip(frames, textures, lasts, stretch):
        palette, table, rgb, others = scenes[w]
        flat = np.asarray(Image.fromarray(f.astype(np.uint8)).quantize(palette=palette, dither=Image.Dither.NONE))
        kinds = np.where(texture, 2, 1)
        if shown is not None:
            # A dark blue point is no dark brown one and gold no copper, however near they are in light: a change of hue counts as well.
            change = f - shown
            moved = np.maximum.reduce([np.abs(change).max(axis=2), np.abs(change[..., 0] - change[..., 2]) * 1.5, np.abs(change[..., 1] - (change[..., 0] + change[..., 2]) / 2) * 3])
            kinds[texture & (moved <= still * 3)] = 3
            kinds[moved <= np.where(texture, still * 1.3, still * .6)] = 0
        lines, wrote = packed(flat.ravel().tolist(), kinds.ravel().tolist(), others)
        wrote = wrote.reshape(flat.shape); new = wrote != 255
        if shown is None:
            shown = np.zeros_like(f)
        shown[new] = rgb[wrote[new]]
        body.append(struct.pack('<BBBBHBB', 0x21, 0xF9, 4, 0x05, each, 255, 0) + struct.pack('<BHHHHB', 0x2C, 0, 0, WIDE, HIGH, 0x87 if w else 0)
                    + (table if w else b'') + b'\x08'
                    + b''.join(bytes([len(lines[i:i + 255])]) + lines[i:i + 255] for i in range(0, len(lines), 255)) + b'\x00')
    body.append(b';')
    return b''.join(body)


# All steps are tried at once; the first that fits, from the finest on, is the one. It takes a few minutes.
STEPS = ((11, 13, 200, 22), (12, 14, 200, 24), (13, 14, 200, 26), (14, 15, 200, 28), (15, 16, 160, 30))
with multiprocessing.get_context('fork').Pool(len(STEPS)) as pool:
    for step, whole in zip(STEPS, pool.imap(written, STEPS)):
        print(f'{len(full)} frames, {sum(lasts) / 100:.1f} s, {step[2]} colours, faint under {step[0]}, still under {step[1]}, near within {step[3]}: {len(whole) / 1e6:.2f} MB', flush=True)
        if len(whole) <= LIMIT:
            with open(out, 'wb') as file:
                file.write(whole)
            break
    else:
        sys.exit('It does not fit.')
