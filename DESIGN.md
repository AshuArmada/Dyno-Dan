---
name: Dyno-Dan
description: One stage, re-lit per visitor. Every view of the Dyno-Dan adaptive-website engine: the intro (Persuade) and the live workbench (Operate).
colors:
  floor: "#0c0b0a"
  floor-2: "#171512"
  floor-3: "#221f1b"
  paper: "#f3efe6"
  paper-dim: "#bdb6a8"
  line: "#3b362f"
  gel: "#4338ca"
  gel-ink: "#ffffff"
  spot-white: "#ffffff"
  fault: "#ff9b8a"
typography:
  display:
    fontFamily: "Big Shoulders Display, Archivo, sans-serif"
    fontSize: "clamp(3.4rem, 7.6vw, 6rem)"
    fontWeight: 900
    lineHeight: 0.86
    letterSpacing: "0em"
  headline:
    fontFamily: "Big Shoulders Display, Archivo, sans-serif"
    fontSize: "clamp(2.2rem, 4.6vw, 3.6rem)"
    fontWeight: 800
    lineHeight: 0.95
    letterSpacing: "0.005em"
  title:
    fontFamily: "Big Shoulders Display, Archivo, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 800
    lineHeight: 1
  cue-number:
    fontFamily: "Big Shoulders Display, Archivo, sans-serif"
    fontSize: "1.6rem"
    fontWeight: 900
    lineHeight: 1
  button:
    fontFamily: "Big Shoulders Display, Archivo, sans-serif"
    fontSize: "1.35rem"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "0.02em"
  body:
    fontFamily: "Archivo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.55
    fontFeature: "\"tnum\", \"lnum\""
  pitch:
    fontFamily: "Archivo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(1.05rem, 1.4vw, 1.25rem)"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Archivo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.8rem"
    fontWeight: 600
    lineHeight: 1.4
  mono:
    fontFamily: "ui-monospace, Cascadia Mono, Consolas, monospace"
    fontSize: "0.85em"
rounded:
  none: "0px"
spacing:
  xs: "6px"
  sm: "8px"
  md: "12px"
  lg: "24px"
  gutter: "clamp(16px, 4vw, 56px)"
  section-top: "clamp(56px, 8vw, 112px)"
  section-bottom: "clamp(40px, 5vw, 72px)"
components:
  follow-spot:
    backgroundColor: "{colors.spot-white}"
    textColor: "{colors.floor}"
    typography: "{typography.button}"
    rounded: "{rounded.none}"
    padding: "12px 22px"
    height: "52px"
  follow-spot-disabled:
    backgroundColor: "{colors.floor-3}"
    textColor: "{colors.paper-dim}"
  house-light:
    backgroundColor: "transparent"
    textColor: "{colors.paper}"
    rounded: "{rounded.none}"
    padding: "10px 16px"
    height: "44px"
  house-light-hover:
    backgroundColor: "{colors.floor-2}"
  preset:
    backgroundColor: "{colors.floor-2}"
    textColor: "{colors.paper}"
    rounded: "{rounded.none}"
    padding: "10px 12px"
  preset-pressed:
    backgroundColor: "{colors.gel}"
    textColor: "{colors.gel-ink}"
  toggle:
    backgroundColor: "{colors.floor-2}"
    textColor: "{colors.paper}"
    rounded: "{rounded.none}"
    padding: "10px 14px"
    height: "44px"
  toggle-pressed:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.floor}"
  desk-field:
    backgroundColor: "{colors.floor-2}"
    textColor: "{colors.paper}"
    rounded: "{rounded.none}"
    padding: "8px 10px"
    height: "40px"
  cue-card:
    backgroundColor: "{colors.floor-2}"
    textColor: "{colors.paper}"
    rounded: "{rounded.none}"
    padding: "16px 18px"
  cue-number:
    backgroundColor: "{colors.gel}"
    textColor: "{colors.gel-ink}"
    typography: "{typography.cue-number}"
    padding: "4px 10px"
---

# Design System: Dyno-Dan

## Overview

**Creative North Star: "The Lit Stage"**

The page is a theatre set: a black stage floor, flat hard-edged fields of coloured gel, and one white follow-spot. The gel is not a brand colour; it is the live regional palette's accent, so the page re-lights itself for every simulated visitor and demonstrates the product on its own surface. Everything else holds still so that the gel change reads.

Density is a working lighting desk beside a lit set: a full-bleed gel field on the left carries the condensed headline, and the desk on the right carries presets, fields and the primary action, all in the first viewport. Below it the page reads as a cue sheet: numbered cues, ruled rows, and a test strip that shows the safety gate's verdict. Safety state is drawn by line pattern (solid rule = admitted, dashed rule = blocked) plus words, never by colour alone.

**Scope.** This system governs every view. The intro (`src/ui/IntroPage.tsx`, `src/ui/intro.css`, mode Persuade) is the full stage. The Live Workbench (`src/ui/App.tsx` and its panels, mode Operate) is the same stage worked from the booth: the former Control Page was merged into it, and both share the fonts, chrome and controls in `src/ui/styles.css`. The target-site preview inside the workbench is the visitor's website in its own palette and is not stage chrome; its rounded cards and system sans belong to the rendered site, not to this world.

**Key Characteristics:**
- Warm near-black floor with warm off-white paper; one live chromatic voice (the gel).
- Flat fields, square corners, 1px and 3px rules; no gradients, no radius.
- Condensed uppercase display grotesque over an upright, tabular-figure sans.
- One white follow-spot per view for the primary action, the single brightest element.
- State drawn by rule pattern: solid admits, dashed blocks.

## Colors

A warm, unsaturated stage-black family with paper-white type, lit by one live accent that changes per visitor.

### Primary
- **Live Gel** (`gel`, default indigo shown in frontmatter): the regional palette's accent, injected at runtime as `--gel` on the stage root and recoloured on every region, date or preset change. Fills the hero gel field, the "with Dyno-Dan" panel, pressed presets and cue numbers. Its value in the frontmatter is only the fallback; the live value comes from the resolved regional event or the active variant.
- **Gel Ink** (`gel-ink`): text on gel. Computed per gel as whichever of Floor or white has the higher contrast ratio against it, so ink flips automatically as the gel changes.

### Neutral
- **Stage Floor** (`floor`): the page ground and the ink of the follow-spot.
- **Floor Riser** (`floor-2`): raised panels on the floor: desk fields, presets, cue card, test-strip readout and log, the unlit "without" panel.
- **Floor Shadow** (`floor-3`): the disabled follow-spot only.
- **Paper** (`paper`): primary text, focus outline, selected toggles and the 3px solid rules that mean "pass".
- **Dim Paper** (`paper-dim`): secondary text, labels, hover borders, the house-light border.
- **Batten Line** (`line`): every 1px hairline and the dashed "unlit" rules.
- **Follow-Spot White** (`spot-white`): the primary action's fill, and high-emphasis figures in readouts.

### Signal
- **Fault Salmon** (`fault`): dashed borders on a blocked strip, failing output rules and invalid fields. Always dashed and always accompanied by a word ("blocked", "fails 4.5:1"). Error copy uses a lighter tint (#ffb4a6) for text legibility.

### Named Rules
**The One Gel Rule.** The gel is the only chromatic colour on the stage, and it is never authored: it always comes from the live palette. Do not introduce a second accent or hard-code a gel hue into a component.

**The Computed Ink Rule.** Never pick text colour for a gel field by eye. Text on gel uses `--gel-ink`, computed by contrast at runtime.

**The Pattern-Carries-State Rule.** Pass and fail are told apart by solid versus dashed rule and by text. Colour may reinforce state; it may never be the only signal.

## Typography

**Display Font:** Big Shoulders Display (self-hosted variable woff2, weights 100-900, in `src/ui/fonts`), with Archivo and sans-serif fallback
**Body Font:** Archivo (self-hosted variable woff2), with ui-sans-serif and system-ui fallback
**Label/Mono Font:** ui-monospace / Cascadia Mono / Consolas for hex values and gate issue codes

**Character:** A tall, condensed, theatre-bill grotesque set in uppercase for anything that is called out like a cue, against an upright, even sans for every sentence of explanation. Numerals are tabular and lining throughout so readouts do not jitter as values change.

### Hierarchy
- **Display** (900, clamp(3.4rem, 7.6vw, 6rem), 0.86): the hero headline on the gel field, uppercase. Drops to clamp(2.8rem, 13vw, 4rem) below 700px.
- **Headline** (800, clamp(2.2rem, 4.6vw, 3.6rem), 0.95): section headings, uppercase; the desk heading uses a smaller clamp(1.8rem, 2.6vw, 2.4rem).
- **Title** (800, about 1.25-2.2rem, 1): cue titles, panel titles, cue-card heading, uppercase.
- **Cue Number** (900, 1.6rem, 1): Q1-Q4 badges and the test-strip verdict.
- **Body** (400, 1rem, 1.55): explanation; list rows cap at 52ch, the pitch at 60ch, fine print at 70ch.
- **Pitch** (400, clamp(1.05rem, 1.4vw, 1.25rem), 1.5): the one plain-English lede under the headline.
- **Label** (600, 0.8rem, sentence case): field labels, legends, readout terms. Not uppercase and not letter-spaced.

### Named Rules
**The Cue-Bill Rule.** Big Shoulders Display is for headings, cue numbers, verdicts and the follow-spot only, always uppercase. Sentences are never set in it.

**The Plain Label Rule.** Labels are sentence-case Archivo at 600. Uppercase tracked micro-labels are not part of this world.

## Layout

A proscenium, then a cue sheet. The first section is a two-column grid (gel field 1.15fr, lighting desk 0.85fr with a 360px floor) filling the viewport below the topbar, with no gap between the two halves. Later sections run full width with a fluid gutter (`spacing.gutter`) and generous vertical rhythm (`section-top` / `section-bottom`). Sections are separated by 1px Batten Line rules, not by background bands.

The cue sheet is a seven-track grid: four cue columns with 48px arrow tracks between them, each cue headed by a 3px Paper rule. The test strip is three columns (preview, readout, log) inside a 3px border.

Responsive: at 1100px the proscenium stacks, an early follow-spot appears inside the gel field so the primary action stays in the first viewport, the cue sheet folds to two cues per row, and the strip stacks. At 700px everything is single column, desk fields go two-up, and cue arrows rotate to point down.

Small spacing steps are 6, 8, 12 and 24px; component internals use 10-22px padding.

## Elevation & Depth

Flat. Depth is tonal: Floor, then Floor Riser for panels, then Floor Shadow for the disabled state, separated by hairlines. There is exactly one shadow in the system, and it is light, not shadow: the follow-spot's soft white glow.

### Shadow Vocabulary
- **Spot glow** (`box-shadow: 0 14px 40px -8px rgba(255,255,255,.28)`; hover `0 18px 56px -6px rgba(255,255,255,.42)` with a 1px lift): the primary action only.

### Named Rules
**The Single Spot Rule.** Only the primary action glows. Nothing else gets a shadow, a glow or a lift.

## Shapes

Square everything: zero radius on buttons, fields, cards, swatches and chrome in both views. Form is drawn with rules: 1px Batten Line hairlines for structure, 3px rules for emphasis and state (solid Paper or currentColor = lit or admitted; dashed = unlit or blocked), 2px for output state lines. Gel fields are flat rectangles with hard edges and no gradients. The only drawn glyph is the cue arrow: a straight shaft with a mitred open head, stroked in currentColor.

## Components

### Buttons
- **Follow-spot (primary):** the brightest object on the page. Spot-white fill, Floor ink, uppercase display type, 52px minimum height, square, with the spot glow. Hover deepens the glow and lifts 1px. Disabled becomes Floor Shadow with Dim Paper text and no glow. One per view in the hero/desk; the curtain repeats it for the closing action.
- **House-light (secondary):** transparent with a 1px Dim Paper border and Paper text, Archivo 600, 44px minimum. Hover brightens the border to Paper and fills with Floor Riser.

### Chips (preset buttons)
- **Style:** two-up grid of square Floor Riser buttons with a hairline border; bold label over a dim detail line.
- **State:** pressed fills with the live gel and takes gel ink; hover brightens the border to Dim Paper. Pressed state is exposed with `aria-pressed`.

### Cards / Containers
- **Corner Style:** square (0px).
- **Background:** Floor Riser on the Floor.
- **Shadow Strategy:** none (see Elevation).
- **Border:** 1px Batten Line.
- **Internal Padding:** 16px 18px for the cue card, clamp(24px, 3vw, 40px) for the problem panels, 24px for strip cells.

### Inputs / Fields
- **Style:** Floor Riser fill, 1px Batten Line border, square, 40px minimum height, dark color-scheme for native pickers, Paper accent for checkboxes.
- **Focus:** 2px Paper outline offset 3px (shared by every focusable on the stage).
- **Error:** 2px dashed Fault Salmon border plus an inline alert sentence below the field.

### Navigation
- **Style:** one topbar for both views: hairline bottom rule, brand set in 26px display uppercase, a two-item view switcher (Intro, Workbench) as square hairline buttons. The current view inverts to Paper fill with Floor ink and carries `aria-current="page"`.
- **Learning status:** the topbar's only status line says where learning happens. A filled dot means the shared policy server; a hollow dot means this browser only. The words always say which.

### Moving-Head Batten (signature, hero)
Four lamps on a batten, each beam gelled from the visitor's palette. The lamps tilt toward a mouse pointer over the gel field (at most about 20 degrees, eased 0.9s; the position is written to `--aim` once per animation frame, without a React render). Each new visitor re-strikes the beams in a 90ms stagger, and the "now lit for" line wipes in. Touch input does not aim. Reduced motion and the static-lite tier show the lamps at rest with no strike.

### Rig Plot (signature, cue sheet)
The architecture drawn as a lighting plot under the four cues: Browser + SDK, Policy server, Brain 2 bandit, Safety gate, Page adapts, with Brain 1 feeding the gate and a reward cable running back to the server. Each new visitor runs one cue: a white packet travels the cable (3.2s, linear) and every unit it reaches lights in the gel with gel ink. Units rest lit, so the animation only plays the approach and reduced motion shows the end state. A blocked variant stops the packet at the gate; the gate and the page draw dashed in Fault with "blocked" and "no change" copy, and the cut cables go dashed. Above 900px the plot runs left to right; below it stacks vertically with Brain 1 beside the gate. The SVG is decorative to assistive tech; a visually hidden ordered list carries the same flow.

### Workbench (Operate)
- **Structure:** one page, in order: Live visit (sticky target-site preview on the left, a rail of Visitor, Two brains and Try to break it on the right), What it learned (policy board and SDK event log), Cohort test, Embed & export. In-page links under the h1 jump between them. Each fact appears once: the variant id and its layout, CTA, motion and structural-change count live on the preview's variant line; the bandit marks the showing arm's bar with the word "showing" instead of repeating the id; each fault's verdict sits next to its own button.
- **Type:** fixed rem scale, not fluid. h1 3rem, band h2 2rem, rail h2 1.6rem, h3 1.15rem, all uppercase display. Everything else is Archivo, labels at 0.8rem 600, fine print at 0.85rem in Dim Paper.
- **Spot:** "Evolve variants with AI" is the workbench's one follow-spot. Every other action is a house-light.
- **Toggles:** target site, personas and cohort presets are square hairline toggles; pressed fills with the gel and takes gel ink, exposed with `aria-pressed`.
- **Data:** tables use a Dim Paper header rule and Batten Line row rules; variant ids and context keys are mono. The cohort readout is a 3px Paper-ruled definition list.
- **Motion:** state changes only, 150-250ms; gel recolouring keeps its 0.7s ease. No load choreography.

### Cue Sheet (signature)
Four numbered cues, each under a 3px Paper rule, with a gel-filled cue number, an uppercase title, a dim description and a live `output` line at the bottom. The safety cue's output takes a solid Paper rule when admitted and a dashed Fault rule when blocked.

### Test Strip (signature)
A darkroom test strip for the safety gate: the candidate previewed at its real colours, a readout of verdict, contrast and main-button presence, and a log of gate issue codes. The whole strip is bordered 3px solid Paper when admitted and 3px dashed Fault when blocked; a removed main button is drawn as a dashed empty outline with a label.

## Do's and Don'ts

### Do:
- **Do** take every chromatic fill from `--gel` and every on-gel text colour from `--gel-ink`.
- **Do** draw pass/fail as solid versus dashed rules and always add the word.
- **Do** keep exactly one follow-spot glowing per view; everything else is flat.
- **Do** set headings, cue numbers and verdicts in uppercase Big Shoulders Display; set sentences in Archivo with tabular figures.
- **Do** keep every corner square and every structural line a 1px Batten Line hairline.
- **Do** ease gel recolouring over 0.7s with `cubic-bezier(.16,1,.3,1)` and drop all transitions under reduced motion or the static-lite motion tier.
- **Do** let motion replay only when the visitor changes (re-key the element), and design the resting state as the end state so disabling animation loses nothing.

### Don't:
- **Don't** use gradients, rounded corners, or a second accent colour on the stage.
- **Don't** add shadows, glows or lifts to anything other than the follow-spot.
- **Don't** signal state with colour alone.
- **Don't** set body copy or labels in the condensed display face, or add uppercase tracked micro-labels above headings.
- **Don't** restyle the target-site preview with stage tokens; it is the visitor's website, not the stage.
- **Don't** run ambient loops on the stage. Motion starts from a visitor change or a pointer, never on a timer.
