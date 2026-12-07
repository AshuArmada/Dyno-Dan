import { useEffect, useRef, useState, type CSSProperties } from "react";

/**
 * Rig plot: Dyno-Dan's architecture drawn as a lighting plot. When the visitor changes, a cue
 * runs the cable from the browser to the page and back, and each unit it reaches lights in the
 * visitor's gel. A blocked variant stops at the gate and the page keeps its original lighting.
 */
type NodeId = "browser" | "server" | "bandit" | "gate" | "page" | "strategist";
interface RigNode { id: NodeId; title: string; lines: string[]; blockedLines?: string[] }
interface Box { x: number; y: number; w: number; h: number }
interface Cable { d: string; head: string }
interface Layout { viewBox: string; boxes: Record<NodeId, Box>; route: string; blockedRoute: string; feed: Cable; cables: Cable[]; returnCable: Cable; returnLabel?: { x: number; y: number; text: string; rotate?: boolean }; edgeLabels: Array<{ x: number; y: number; text: string; start?: boolean }>; hits: Record<Exclude<NodeId, "strategist">, number> }

const NODES: RigNode[] = [
  { id: "browser", title: "Browser + SDK", lines: ["Reads region, time,", "device and network"] },
  { id: "server", title: "Policy server", lines: ["Signed session,", "shared odds"] },
  { id: "bandit", title: "Brain 2 · bandit", lines: ["Picks a variant", "in under 2 ms"] },
  { id: "gate", title: "Safety gate", lines: ["Contrast, main button,", "links, motion"], blockedLines: ["Blocked: the original", "page stays"] },
  { id: "page", title: "Page adapts", lines: ["Applied in place;", "forms never remount"], blockedLines: ["No change", "this visit"] },
  { id: "strategist", title: "Brain 1 · AI", lines: ["Proposes variants", "in the background"] },
];

/** Straight cable ending in an arrowhead that touches the target edge. */
const across = (x1: number, x2: number, y: number): Cable => ({ d: `M${x1} ${y}H${x2 - 7}`, head: `${x2 - 8},${y - 5} ${x2},${y} ${x2 - 8},${y + 5}` });
const down = (x: number, y1: number, y2: number): Cable => ({ d: `M${x} ${y1}V${y2 - 7}`, head: `${x - 5},${y2 - 8} ${x},${y2} ${x + 5},${y2 - 8}` });
const up = (x: number, y1: number, y2: number): Cable => ({ d: `M${x} ${y1}V${y2 + 7}`, head: `${x - 5},${y2 + 8} ${x},${y2} ${x + 5},${y2 + 8}` });
const left = (x1: number, x2: number, y: number): Cable => ({ d: `M${x1} ${y}H${x2 + 7}`, head: `${x2 + 8},${y - 5} ${x2},${y} ${x2 + 8},${y + 5}` });

const W = 170, H = 84, GAP = 72, ROW = 40;
const col = (i: number) => i * (W + GAP);
const WIDE: Layout = {
  viewBox: "0 0 1140 340",
  boxes: { browser: { x: col(0), y: ROW, w: W, h: H }, server: { x: col(1), y: ROW, w: W, h: H }, bandit: { x: col(2), y: ROW, w: W, h: H }, gate: { x: col(3), y: ROW, w: W, h: H }, page: { x: col(4), y: ROW, w: W, h: H }, strategist: { x: col(3), y: 200, w: W, h: H } },
  route: `M85 82H1053V310H327V124`,
  blockedRoute: `M85 82H811`,
  feed: up(811, 200, 124),
  cables: [0, 1, 2, 3].map(i => across(col(i) + W, col(i + 1), 82)),
  returnCable: { d: `M1053 124V310H327V131`, head: `322,132 327,124 332,132` },
  returnLabel: { x: 690, y: 300, text: "Reward goes back · a simulated visit counts ¼" },
  edgeLabels: [{ x: col(1) - GAP / 2, y: 72, text: "context" }, { x: col(2) - GAP / 2, y: 72, text: "odds" }, { x: col(3) - GAP / 2, y: 72, text: "pick" }, { x: col(4) - GAP / 2, y: 72, text: "go" }, { x: 822, y: 168, text: "proposals", start: true }],
  hits: { browser: 0, server: .075, bandit: .19, gate: .3, page: .42 },
};
const TW = 190, TX = 36;
const row = (i: number) => 10 + i * 112;
const TALL: Layout = {
  viewBox: "0 0 360 560",
  boxes: { browser: { x: TX, y: row(0), w: TW, h: 76 }, server: { x: TX, y: row(1), w: TW, h: 76 }, bandit: { x: TX, y: row(2), w: TW, h: 76 }, gate: { x: TX, y: row(3), w: TW, h: 76 }, page: { x: TX, y: row(4), w: TW, h: 76 }, strategist: { x: 248, y: row(3), w: 110, h: 76 } },
  route: `M131 48V496H16V160H34`,
  blockedRoute: `M131 48V384`,
  feed: left(248, 226, 384),
  cables: [0, 1, 2, 3].map(i => down(131, row(i) + 76, row(i + 1))),
  returnCable: { d: `M36 496H16V160H29`, head: `28,155 36,160 28,165` },
  returnLabel: { x: 10, y: 330, text: "reward · simulated ¼", rotate: true },
  edgeLabels: [],
  hits: { browser: 0, server: .08, bandit: .2, gate: .33, page: .45 },
};
const DURATION = 3.2;

function Plot({ layout, admitted, className }: { layout: Layout; admitted: boolean; className: string }) {
  const tall = layout === TALL;
  return <svg className={`rig-svg ${className}`} viewBox={layout.viewBox} aria-hidden="true" focusable="false">
    {[...layout.cables.map((cable, index) => ({ cable, cut: !admitted && index === 3 })), { cable: layout.returnCable, cut: !admitted }, { cable: layout.feed, cut: false }].map(({ cable, cut }) => <g key={cable.d} className={`cable${cut ? " is-cut" : ""}`}><path d={cable.d} /><polygon points={cable.head} /></g>)}
    <path className={`packet${admitted ? "" : " is-blocked"}`} d={admitted ? layout.route : layout.blockedRoute} pathLength={100} style={{ "--run": `${admitted ? DURATION : DURATION * .35}s` } as CSSProperties} />
    <path className="packet is-feed" d={layout.feed.d} pathLength={100} />
    {layout.edgeLabels.map(label => <text key={label.text} className="edge-label" x={label.x} y={label.y} textAnchor={label.start ? "start" : "middle"}>{label.text}</text>)}
    {layout.returnLabel && <text className="edge-label" x={layout.returnLabel.x} y={layout.returnLabel.y} textAnchor="middle" transform={layout.returnLabel.rotate ? `rotate(-90 ${layout.returnLabel.x} ${layout.returnLabel.y})` : undefined}>{layout.returnLabel.text}</text>}
    {NODES.map(node => {
      const box = layout.boxes[node.id];
      const off = !admitted && node.id === "page";
      const stopped = !admitted && node.id === "gate";
      const hit = node.id === "strategist" ? 0 : layout.hits[node.id] * DURATION;
      const lines = (off || stopped) && node.blockedLines ? node.blockedLines : node.lines;
      const narrow = tall && node.id === "strategist";
      return <g key={node.id} className={`unit${off ? " is-off" : ""}${stopped ? " is-stopped" : ""}`} style={{ "--hit": `${hit}s` } as CSSProperties}>
        <rect x={box.x} y={box.y} width={box.w} height={box.h} />
        <text className="unit-title" x={box.x + 12} y={box.y + 28}>{narrow ? "Brain 1" : node.title}</text>
        {(narrow ? ["AI proposes", "variants"] : lines).map((line, index) => <text key={line} className="unit-line" x={box.x + 12} y={box.y + 50 + index * 17}>{line}</text>)}
      </g>;
    })}
  </svg>;
}

/**
 * The cue plays once per visitor, but only where someone can see it: a cue that changes while the
 * plot is off screen waits until the plot scrolls into view. At rest every unit is already lit.
 */
export default function RigPlot({ cue, admitted }: { cue: string; admitted: boolean }) {
  const figure = useRef<HTMLElement>(null);
  const visible = useRef(typeof IntersectionObserver === "undefined");
  const pending = useRef(true);
  const [take, setTake] = useState(0);
  useEffect(() => { pending.current = true; if (visible.current) { pending.current = false; setTake(value => value + 1); } }, [cue]);
  useEffect(() => {
    const node = figure.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      visible.current = entry.isIntersecting;
      if (entry.isIntersecting && pending.current) { pending.current = false; setTake(value => value + 1); }
    }, { threshold: .35 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return <figure className="rig" ref={figure} aria-labelledby="rig-title">
    <figcaption><h3 id="rig-title">Rig plot: what is wired to what</h3><p>{admitted ? "Each new visitor runs this cue once. The units light in the visitor’s colours as the request reaches them, and the reward runs back to the server so the next visitor gets better odds." : "This visitor’s variant failed the gate, so the cue stops there and the page keeps its original look."}</p><button type="button" className="text-button rig-replay" onClick={() => setTake(value => value + 1)}>Run the cue again</button></figcaption>
    <div className={`rig-plate${take ? " is-playing" : ""}`} key={take}>
      <Plot layout={WIDE} admitted={admitted} className="rig-wide" />
      <Plot layout={TALL} admitted={admitted} className="rig-tall" />
    </div>
    <ol className="visually-hidden">
      <li>The browser SDK reads coarse context: region, time, device and network.</li>
      <li>The policy server returns a signed session and the shared odds for each variant.</li>
      <li>Brain 2, a contextual bandit, picks a variant in under 2 milliseconds.</li>
      <li>The safety gate checks contrast, the main button, links and motion. Brain 1, the AI strategist, sends its proposals through the same gate.</li>
      <li>{admitted ? "The page adapts in place." : "The variant is blocked and the original page stays."} The visitor’s reward goes back to the server; simulated visits count at a quarter of the weight.</li>
    </ol>
  </figure>;
}
