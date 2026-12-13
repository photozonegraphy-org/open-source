import { test } from "node:test";
import assert from "node:assert/strict";
import { pageGeometry } from "../src/engine.js";

const page = {
    rotate: 90,
    getViewport({ scale, rotation }) {
        const [width, height] = rotation % 180 ? [720, 480] : [480, 720];
        return { width: width * scale, height: height * scale, rotation };
    }
};

test("DPI scales the native PDF rotation", () => {
    const { w, h } = pageGeometry(page, 144);
    assert.deepEqual([w, h], [1440, 960]);
});

test("longest edge overrides DPI and rotation adds to the native angle", () => {
    const { w, h, vp } = pageGeometry(page, 300, { edge: 901, rotation: 90 });
    assert.deepEqual([w, h, vp.rotation], [601, 901, 180]);
});

test("reject invalid settings and oversized output before canvas allocation", () => {
    for (const options of [{ rotation: 45 }, { edge: 1.5 }, { edge: 16385 }, { edge: 8000 }]) {
        assert.throws(() => pageGeometry(page, 144, options));
    }
    assert.throws(() => pageGeometry(page, 0));
});
