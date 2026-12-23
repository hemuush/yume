# Home: a compact month panel and livelier motion (23 Dec 2026)

Behaviour and ownership are in [ARCHITECTURE.md](../ARCHITECTURE.md); this records what was decided and checked.

**Decision.** The calm rule of [11 November](CALM_MOTION_2026_11_11.md) says that nothing draws in, counts up or staggers. The owner asked for a livelier Home and approved a moving design of it, so Home alone is an exception: its ring draws in, its figures run and its sections arrive one after another, once per launch and within 1.7 s. Every other screen keeps the rule, and reduced motion turns all of it off.

**Kept cheap.** The opening is one shared value on the UI thread that every part reads. The ring's marks are plain views moved and sized by worklets, so the ring needs no redraw in JavaScript. A figure runs in its own component, 14 steps over 0.7 s. Nothing moves once the opening is over until something changes or a finger moves.

**Layout.** 16 at the sides, 8 between cards, 14 above a heading; corners of 24 on the panel and 14 on the rest. These sheets use `themedValue`, so the density scale does not shrink them a second time.

**Shared code.** `Section`, `PlanMoneyRow` and `DateTile` are unchanged; Home's own rows no longer use them. `MonthPill`'s line form, which only Home uses, is 36 high with a 44 touch area.

Checked: type check, lint, formatting and the test suites; the real screen drawn from its element tree in light and dark at 320, 360 and 412 dp, at 118% and 150% text, for the current month, a past month, a year, the week view, the open sum, open bills and a picked day. Not checked on a device: the motion's smoothness, the touch and slide on the ring, and a screen reader.
