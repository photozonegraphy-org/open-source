"""Rebuild PhotoZone's small, medium and advanced residual networks.
Run with Python, NumPy and SciPy. No downloaded photographs are used."""
import os
os.environ["OPENBLAS_NUM_THREADS"] = "1"
from pathlib import Path
import json
import numpy as np
from scipy import ndimage as nd

root = Path(__file__).resolve().parents[1] / "models"
rng = np.random.default_rng(5317)


def smooth(y, step):
    kernel = np.zeros(step * 2 + 1)
    kernel[::step] = [.25, .5, .25]
    return nd.convolve1d(nd.convolve1d(y, kernel, 0), kernel, 1)


def features(y):
    a = smooth(y, 1)
    b = smooth(a, 2)
    c = smooth(b, 4)
    x = [y-a, y-b]
    slopes = []
    for radius in [1, 2]:
        for dx, dy in [(radius, 0), (0, radius), (radius, radius), (radius, -radius)]:
            f = np.roll(y, (dy, dx), (0, 1))
            g = np.roll(y, (-dy, -dx), (0, 1))
            x.append(y - (f + g) / 2)
            slopes.append(abs(f - g) / 2)
        if radius == 1:
            x.extend(slopes)
            x.extend([a-b, b-c])
    x.extend(slopes[4:])
    return np.stack(x, axis=-1).clip(-5, 5)


def field(n=112):
    # Flux units are relative to the standard deviation of the noise.
    clean = np.zeros((n, n), np.float32)
    for width in [.55, 1.1, 2.4, 6, 14]:
        dust = nd.gaussian_filter(rng.standard_normal(clean.shape), width)
        clean += dust * rng.uniform(0, .42 * width) / dust.std()
    for _ in range(3):
        yy, xx = np.indices(clean.shape)
        angle = rng.uniform(0, 6.28)
        clean += (xx*np.cos(angle)+yy*np.sin(angle) > rng.uniform(-n, n))*rng.uniform(-20, 20)
    for _ in range(4):
        impulses = np.zeros_like(clean)
        width = rng.uniform(.55, 2.1)
        coords = rng.integers(n, size=(2, rng.integers(5, 100)))
        impulses[tuple(coords)] = np.exp(rng.uniform(-.25, 4, len(coords[0]))) * 6.28 * width**2
        clean += nd.gaussian_filter(impulses, width)
    noise = rng.standard_normal(clean.shape).astype(np.float32)
    if rng.random() < .24:
        noise = smooth(noise, 1) * .9 + noise * .65
    noise *= rng.uniform(.76, 1.25)
    return np.column_stack((features(clean + noise)[8:-8, 8:-8].reshape(-1, 20),
                            noise[8:-8, 8:-8].ravel()))


def train(data, name, shape):
    params = []
    for m, n in zip(shape, shape[1:]):
        params.extend([rng.normal(0, (1/m)**.5, (m, n)).astype(np.float32), np.zeros(n, np.float32)])
    means, squares = [[np.zeros_like(p) for p in params] for _ in range(2)]

    def forward(x):
        stack = [x]
        for i in range(0, len(params), 2):
            x = x @ params[i] + params[i+1]
            if i + 2 < len(params):
                x = np.maximum(x, x*.1)
            stack.append(x)
        return stack

    for j in range(1, 3601):
        rows = data[rng.integers(0, len(data)-18000, 512)]
        chain = forward(rows[:, :shape[0]])
        error = chain[-1] - rows[:, -1:]
        grads = []
        for i in reversed(range(len(shape)-1)):
            if i < len(shape)-2:
                error *= np.where(chain[i+1] > 0, 1, .1)
            grads[:0] = [chain[i].T @ error, error.sum(0)]
            error = error @ params[2*i].T
        for p, grad, m, v in zip(params, grads, means, squares):
            m *= .9
            m += .1 * grad
            v *= .999
            v += .001 * grad**2
            p -= (.0025 if j < 2700 else .0005) * m / (np.sqrt(v) + 1e-6)
    test = data[-18000:]
    residual = forward(test[:, :shape[0]])[-1]
    print(name, "synthetic residual RMSE", float(np.mean((residual - test[:, -1:])**2)**.5), flush=True)
    layers = [{"w": params[i].T.round(7).astype(float).round(7).tolist(),
               "b": params[i+1].astype(float).round(7).tolist()} for i in range(0, len(params), 2)]
    (root / (name + ".json")).write_text(json.dumps(layers, separators=(",", ":")))


if __name__ == "__main__":
    root.mkdir(exist_ok=True)
    data = np.concatenate([field() for _ in range(90)])
    for name, shape in [("small", [6, 8, 1]), ("medium", [12, 24, 12, 1]),
                        ("advanced", [20, 48, 32, 16, 1])]:
        train(data, name, shape)
