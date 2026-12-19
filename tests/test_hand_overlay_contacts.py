"""Browser checks for the active SYNDRA hand overlay at the local entry point."""
from pathlib import Path
import unittest

from playwright.sync_api import sync_playwright


class HandOverlayContacts(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.playwright = sync_playwright().start()
        cls.browser = cls.playwright.chromium.launch(channel="chrome", headless=True)

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.playwright.stop()

    def setUp(self):
        self.page = self.browser.new_page(viewport={"width": 1440, "height": 1000}, reduced_motion="reduce")
        self.addCleanup(self.page.close)
        self.errors = []
        self.page.on("pageerror", lambda e: self.errors.append(str(e)))
        self.page.on("console", lambda m: self.errors.append(m.text) if m.type == "error" else None)
        self.page.goto((Path(__file__).resolve().parents[1] / "index.html").as_uri())
        self.board = self.page.locator("#keyboardContainer")
        self.board.scroll_into_view_if_needed()
        self.page.locator(".hand2 .h2-digit").first.wait_for()

    def wait_for_contact(self, code, finger):
        self.page.wait_for_function(
            """([code, finger]) => {
                const svg = document.querySelector('.hand2');
                const digit = svg.querySelector('[data-finger="'+finger+'"]');
                const r = document.querySelector('#keyboardContainer [data-key="'+code+'"]').getBoundingClientRect();
                const o = svg.getBoundingClientRect();
                const x = o.left + +digit.dataset.tipX, y = o.top + +digit.dataset.tipY;
                const skin = digit.querySelector('path');
                const pad = new DOMPoint(x, y).matrixTransform(skin.getScreenCTM().inverse());
                return digit.dataset.key === code && x > r.left && x < r.right && y > r.top && y < r.bottom
                    && skin.isPointInFill(pad);
            }""",
            arg=[code, finger], timeout=1100,
        )

    def assert_released(self):
        self.page.wait_for_function(
            """() => !document.querySelector('.h2-digit.is-pressing, #keyboardContainer .is-down')""",
            timeout=1100,
        )
        self.assertEqual(self.errors, [])

    def test_every_visible_mapped_key_hits_its_cap(self):
        mappings = self.page.evaluate("""() => Object.entries(SYNDRA_FINGERS)
            .flatMap(([finger, module]) => module.keys.map(code => [code,finger]))
            .filter(([code]) => document.querySelector('#keyboardContainer [data-key="'+code+'"]'))""")
        self.assertGreaterEqual(len(mappings), 30)
        for code, finger in mappings:
            with self.subTest(key=code, finger=finger):
                self.page.keyboard.down(code)
                try:
                    self.wait_for_contact(code, finger)
                finally:
                    self.page.keyboard.up(code)
                self.assert_released()

    def test_filmed_home_keys_and_planted_contacts(self):
        # The thumb waits over M, even though Space is also a thumb key.
        result = self.page.evaluate("""() => {
            const bounds = document.querySelector('.hand2').getBoundingClientRect();
            const pose = () => Object.fromEntries([...document.querySelectorAll('.h2-digit')].map(e => {
                const {finger,tipX,tipY,baseX,baseY} = e.dataset;
                return [finger, {tip:[+tipX,+tipY],base:[+baseX,+baseY]}];
            }));
            const rest = pose(), errors = [];
            for (const [f,k] of Object.entries({pinky:'KeyZ',ring:'KeyD',middle:'KeyR',index:'KeyT',thumb:'KeyM'})) {
                const rect=document.querySelector('#keyboardContainer [data-key="'+k+'"]').getBoundingClientRect();
                const x=bounds.left+rest[f].tip[0], y=bounds.top+rest[f].tip[1];
                if (x<rect.left || x>rect.right || y<rect.top || y>rect.bottom) errors.push([f,k,'rest']);
            }
            for (const [owner,module] of Object.entries(SYNDRA_FINGERS)) {
                for (const k of module.keys) {
                    SYNDRA_HAND.press(k);
                    const current = pose();
                    for(const f in rest) {
                        if(f!==owner && String(current[f].tip)!==String(rest[f].tip)) errors.push([k,f,'tip drift']);
                        if(k!=='Digit1' && String(current[f].base)!==String(rest[f].base))
                            errors.push([k,f,'knuckle drift']);
                    }
                    SYNDRA_HAND.release(k);
                }
            }
            SYNDRA_HAND.press('KeyJ');
            if (JSON.stringify(pose())!==JSON.stringify(rest)) errors.push('unbound input');
            return errors;
        }""")
        self.assertEqual(result, [])
        self.assert_released()

    def test_fast_tap_lands_then_returns_without_translating_the_palm(self):
        self.page.emulate_media(reduced_motion="no-preference")
        self.page.wait_for_timeout(80)
        frames = self.page.evaluate("""async () => {
            const index = document.querySelector('.h2-digit[data-finger="index"]');
            const o = document.querySelector('.hand2').getBoundingClientRect();
            const r = document.querySelector('#keyboardContainer [data-key="Digit8"]').getBoundingClientRect();
            const read = () => {
                const {tipX,tipY,baseX,baseY}=index.dataset;
                return [+tipX,+tipY,+baseX,+baseY, Math.abs(o.left+(+tipX)-r.left-r.width/2)<r.width/2
                    && Math.abs(o.top+(+tipY)-r.top-r.height/2)<r.height/2];
            };
            const states = [read()], start = performance.now();
            SYNDRA_HAND.press('Digit8');
            SYNDRA_HAND.release('Digit8');
            while (performance.now()-start<650) {
                await new Promise(requestAnimationFrame);
                states.push(read());
            }
            return states;
        }""")
        self.assertTrue(any(f[4] for f in frames), "the quick tap never reached 8")
        self.assertGreater(len({f[0] for f in frames}), 3)
        self.assertEqual(len({tuple(f[2:4]) for f in frames}), 1)
        self.assertEqual(frames[0], frames[-1])
        self.assert_released()

    def test_far_reach_returns_without_displacing_a_held_chord(self):
        bases = """() => [...document.querySelectorAll('.h2-digit')].map(d =>
            [+d.dataset.baseX,+d.dataset.baseY])"""
        initial = self.page.evaluate(bases)
        chord = {"Digit8": "index", "KeyR": "middle", "Space": "thumb"}
        for code in chord:
            self.page.keyboard.down(code)
        self.page.keyboard.down("Digit1")
        self.wait_for_contact("Digit1", "ring")
        for code, f in chord.items():
            self.wait_for_contact(code, f)
        moved = self.page.evaluate(bases)
        self.assertTrue(all(x < x0 and y < y0 for (x, y), (x0, y0) in zip(moved, initial)))
        self.page.keyboard.up("Digit1")
        self.assertEqual(self.page.evaluate(bases), initial)
        for code, f in chord.items():
            self.wait_for_contact(code, f)
        for code in chord:
            self.page.keyboard.up(code)
        self.assert_released()

    def test_console_ignores_keyboard_pointer_and_hand_input(self):
        console = self.board.locator('[data-key="Backquote"]')
        self.assertTrue(console.is_disabled())
        self.assertIsNone(console.get_attribute("title"))
        self.assertFalse(self.page.evaluate("""() => 'Backquote' in SYNDRA_KEYCOL ||
            Object.values(SYNDRA_FINGERS).some(f => f.keys.includes('Backquote'))"""))
        palm = self.page.locator("#h2-back")
        rest = palm.get_attribute("d")
        self.page.keyboard.down("Backquote")
        console.hover()
        self.page.mouse.down()
        self.page.evaluate("SYNDRA_HAND.press('Backquote')")
        self.assert_released()
        self.assertEqual(rest, palm.get_attribute("d"))
        self.page.mouse.up()
        self.page.keyboard.up("Backquote")
        self.page.evaluate("SYNDRA_HAND.release('Backquote')")

        one = self.board.locator('[data-key="Digit1"]')
        one.hover()
        self.page.mouse.down()
        self.wait_for_contact("Digit1", "ring")
        console.hover()
        self.assert_released()
        self.page.mouse.up()
        one.hover()
        self.assert_released()
        self.assertEqual(rest, palm.get_attribute("d"))
        self.assertNotIn("is-up", console.get_attribute("class"))

    def test_interrupted_tap_while_holding_another_key_on_same_finger(self):
        self.page.keyboard.down("KeyG")
        self.wait_for_contact("KeyG", "index")
        self.page.emulate_media(reduced_motion="no-preference")
        self.page.wait_for_timeout(80)
        self.page.evaluate("""() => {
            SYNDRA_HAND.press('Digit8');
            SYNDRA_HAND.release('Digit8');
        }""")
        self.wait_for_contact("Digit8", "index")
        self.wait_for_contact("KeyG", "index")
        self.page.keyboard.up("KeyG")
        self.assert_released()

    def test_h_does_not_draw_the_resting_thumb_toward_the_index(self):
        # A fixed contact alone misses movement at the thumb's two joints.
        self.page.emulate_media(reduced_motion="no-preference")
        self.page.wait_for_timeout(80)
        shapes = self.page.evaluate("""async () => {
            const thumb = document.querySelector('#h2-thumb');
            const shapes = new Set([thumb.getAttribute('d')]);
            const index = document.querySelector('[data-finger="index"]');
            const start = index.dataset.tipX;
            SYNDRA_HAND.press('KeyH');
            for (const down of [true, false]) {
                if (!down) SYNDRA_HAND.release('KeyH');
                const until = performance.now() + 260;
                do {
                    await new Promise(requestAnimationFrame);
                    shapes.add(thumb.getAttribute('d'));
                } while (performance.now() < until);
                if ((index.dataset.tipX !== start) !== down) throw Error('H did not reach and return');
            }
            return shapes.size;
        }""")
        self.assertEqual(shapes, 1)
        self.assert_released()

    def test_u_to_8_keeps_the_resting_thumb_and_an_open_gap(self):
        # Scan the actual outlines so palm fill cannot hide a gap between the bones.
        clearance = """() => {
            const index = document.querySelector('#h2-index'), palm = document.querySelector('#h2-back');
            const thumb = document.querySelector('#h2-thumb'), pad = document.querySelector('#h2-thumb-contact');
            const x = pad.cx.baseVal.value, y = pad.cy.baseVal.value;
            return [-4, 0, 12, 30, 55, 80, 95].map(dy => {
                let edge, start;
                for (let dx = -100; dx <= 0; dx++) {
                    const p = new DOMPoint(x + dx, y + dy);
                    if (index.isPointInFill(p)) edge = dx;
                    if (thumb.isPointInFill(p)) start ??= dx;
                }
                let gap = 0;
                for (let i = edge + 1; i < start; i++) {
                    if (!palm.isPointInFill(new DOMPoint(x + i, y + dy))) gap++;
                }
                return gap;
            });
        }"""
        thumb = self.page.locator("#h2-thumb")
        for width in (1440, 390, 320):
            with self.subTest(width=width):
                self.page.set_viewport_size({"width": width, "height": 1000})
                self.board.scroll_into_view_if_needed()
                self.page.wait_for_function("""() => {
                    const svg = document.querySelector('.hand2');
                    return svg.width.baseVal.value === svg.parentElement.clientWidth;
                }""")
                rest = thumb.get_attribute("d")
                for code in ("KeyU", "Digit8"):
                    self.page.keyboard.down(code)
                    self.wait_for_contact(code, "index")
                    self.assertEqual(rest, thumb.get_attribute("d"))
                    gaps = self.page.evaluate(clearance)
                    self.assertGreater(min(gaps), 4, (code, gaps))
                self.page.keyboard.up("Digit8")
                self.page.keyboard.up("KeyU")
                self.assert_released()

    def test_thumb_bends_left_at_the_knuckle_on_n_b_v(self):
        # Compare the tip's angle from vertical with the shaft below the bend.
        angles = """() => {
            const thumb = document.querySelector('#h2-thumb');
            const pad = document.querySelector('#h2-thumb-contact');
            const x = pad.cx.baseVal.value, y = pad.cy.baseVal.value;
            const center = (offset, horizontal) => {
                let first, last;
                for (let i = -48; i <= 126; ++i) {
                    const p = horizontal ? new DOMPoint(x + i, y + offset) : new DOMPoint(x + offset, y + i);
                    if (thumb.isPointInFill(p)) {
                        first ??= i;
                        last = i;
                    }
                }
                return (first + last) / 2;
            };
            const tilt = Math.atan2(16, center(16, false) - center(0, false));
            const shaft = Math.atan2(center(106, true) - center(71, true), 35);
            return [tilt, shaft].map(a => a * 180 / Math.PI);
        }"""
        guide = self.page.locator("#h2-thumb-guide")
        self.page.keyboard.down("KeyH")
        previous = 50
        for key in ("KeyN", "KeyB", "KeyV"):
            with self.subTest(key=key):
                self.page.keyboard.down(key)
                self.wait_for_contact(key, "thumb")
                self.wait_for_contact("KeyH", "index")
                tilt, shaft = self.page.evaluate(angles)
                self.assertGreater(tilt, previous)
                self.assertLess(tilt, 95)
                self.assertGreater(tilt - shaft, 40)
                previous = tilt
                self.assertGreater(float(guide.get_attribute("opacity")), 0)
                self.page.keyboard.up(key)
                self.assertEqual(float(guide.get_attribute("opacity")), 0)
        self.page.keyboard.up("KeyH")
        self.assert_released()

    def test_thumb_guide_stays_visible_during_lift_between_keys(self):
        self.page.keyboard.down("KeyN")
        self.page.emulate_media(reduced_motion="no-preference")
        self.page.wait_for_timeout(80)
        frames = self.page.evaluate("""async () => {
            const guide = document.querySelector('#h2-thumb-guide');
            const contact = document.querySelector('#h2-thumb-contact');
            const read = () => [+guide.getAttribute('opacity'), +contact.getAttribute('opacity')];
            const frames = [read()];
            SYNDRA_HAND.press('KeyV');
            const until = performance.now() + 330;
            do {
                await new Promise(requestAnimationFrame);
                frames.push(read());
            } while (performance.now() < until);
            return frames;
        }""")
        self.assertTrue(all(guide > 0 for guide, _ in frames))
        self.assertTrue(any(dot == 0 for _, dot in frames))
        self.assertEqual(frames[-1][1], 1)
        self.wait_for_contact("KeyV", "thumb")
        self.page.evaluate("SYNDRA_HAND.release('KeyV')")
        self.page.keyboard.up("KeyN")
        self.assert_released()

    def test_v_has_one_pose_regardless_of_approach(self):
        def capture():
            return self.page.evaluate("""() => {
                const {tipX,tipY}=document.querySelector('[data-finger="thumb"]').dataset;
                return [[tipX,tipY], ...[...document.querySelectorAll('.h2-digit > path[id], #h2-back')]
                        .map(path => path.getAttribute('d'))];
            }""")

        self.page.keyboard.down("KeyV")
        self.wait_for_contact("KeyV", "thumb")
        direct = capture()
        self.page.keyboard.up("KeyV")
        for start in ("KeyB", "KeyN", "KeyM", "Comma", "Space"):
            with self.subTest(start=start):
                self.page.keyboard.down(start)
                self.page.keyboard.down("KeyV")
                self.wait_for_contact("KeyV", "thumb")
                self.assertEqual(direct, capture())
                self.page.keyboard.up("KeyV")
                self.wait_for_contact(start, "thumb")
                self.page.keyboard.up(start)
        # Interrupt B mid-flight, with motion enabled and B released before V.
        self.page.emulate_media(reduced_motion="no-preference")
        self.page.wait_for_timeout(80)
        self.page.keyboard.down("KeyB")
        self.page.wait_for_function("""() => {
            const opacity = +document.querySelector('#h2-thumb-guide').getAttribute('opacity');
            return opacity > 0 && opacity < 0.83;
        }""", timeout=1100)
        self.page.keyboard.up("KeyB")
        self.page.keyboard.down("KeyV")
        self.page.wait_for_function("""() => document.querySelector('#h2-thumb-guide')
            .getAttribute('opacity') === '1'""", timeout=1100)
        self.assertEqual(direct, capture())
        self.page.keyboard.up("KeyV")
        self.assert_released()

    def test_different_finger_chord_and_same_finger_returns_to_older_key(self):
        self.page.keyboard.down("KeyR")
        self.page.keyboard.down("KeyG")
        self.page.keyboard.down("Space")
        for code, digit in (("KeyR","middle"),("KeyG","index"),("Space","thumb")):
            self.wait_for_contact(code,digit)
        self.page.keyboard.down("KeyT")
        self.wait_for_contact("KeyT","index")
        self.page.keyboard.up("KeyT")
        self.wait_for_contact("KeyG","index")
        for code in ("KeyR","KeyG","Space"):
            self.page.keyboard.up(code)
        self.assert_released()

    def test_mouse_drag_shared_ownership_and_blur_reset(self):
        self.page.keyboard.down("KeyW")
        self.wait_for_contact("KeyW","ring")
        w = self.board.locator('[data-key="KeyW"]').bounding_box()
        e = self.board.locator('[data-key="KeyE"]').bounding_box()
        self.page.mouse.move(w["x"]+w["width"]/2,w["y"]+w["height"]/2)
        self.page.mouse.down()
        self.page.keyboard.up("KeyW")
        self.wait_for_contact("KeyW","ring")
        self.page.mouse.move(e["x"]+e["width"]/2,e["y"]+e["height"]/2)
        self.wait_for_contact("KeyE","ring")
        self.page.evaluate("window.dispatchEvent(new Event('blur'))")
        self.assert_released()
        self.page.mouse.up()

    def test_resize_holds_target_and_animation_settles_without_page_errors(self):
        self.page.emulate_media(reduced_motion="no-preference")
        self.page.keyboard.down("Digit8")
        self.wait_for_contact("Digit8","index")
        self.page.set_viewport_size({"width":390,"height":850})
        self.board.scroll_into_view_if_needed()
        self.wait_for_contact("Digit8","index")
        self.page.keyboard.up("Digit8")
        self.assert_released()
        self.page.wait_for_function("""() => {
            const d=document.querySelector('[data-finger="index"]'), o=document.querySelector('.hand2').getBoundingClientRect();
            const r=document.querySelector('#keyboardContainer [data-key="KeyT"]').getBoundingClientRect();
            const x=o.left + +d.dataset.tipX, y=o.top + +d.dataset.tipY;
            return Math.hypot(x-(r.left+r.width/2),y-(r.top+r.height/2))<2;
        }""", timeout=1400)


if __name__ == "__main__":
    unittest.main()
