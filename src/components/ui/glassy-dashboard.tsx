import {
  useId,
  useState,
  useEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
  type MouseEvent,
} from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronRight,
  Search,
  X,
  type LucideIcon,
} from "lucide-react";
import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import "@fontsource-variable/manrope";

gsap.registerPlugin(useGSAP);

export type GlassyChartTone = "blue" | "coral" | "ink" | "teal" | "ochre";
export type GlassyCountFormat = "number" | "percent" | "days";

const ruNumber = new Intl.NumberFormat("ru-RU");

export const formatGlassyCount: Record<GlassyCountFormat, (value: number) => string> = {
  number: (value) => ruNumber.format(Math.round(value)),
  percent: (value) => `${Math.round(value)}%`,
  days: (value) => `${Math.round(value)} дн.`,
};

export const glassyDashboardStyles = `
.gd-app {
  --gd-ink: #0f172a;
  --gd-muted: #475569;
  --gd-line: rgb(15 23 42 / 10%);
  --gd-grid: rgb(15 23 42 / 11%);
  --gd-rim: rgb(203 213 225 / 78%);
  --gd-edge-light: rgb(255 255 255 / 96%);
  --gd-edge-shade: rgb(15 23 42 / 6%);
  --gd-gloss: rgb(255 255 255 / 80%);
  --gd-frame: rgb(248 250 252 / 78%);
  --gd-rail: rgb(255 255 255 / 90%);
  --gd-card: rgb(255 255 255 / 92%);
  --gd-card-light: rgb(255 255 255 / 74%);
  --gd-raised: #ffffff;
  --gd-inner: rgb(241 245 249 / 82%);
  --gd-surface: #ffffff;
  --gd-track: rgb(226 232 240 / 90%);
  --gd-primary: #2563eb;
  --gd-primary-ink: #ffffff;
  --gd-pick: #ffffff;
  --gd-pick-ink: #2563eb;
  --gd-blue: #2563eb;
  --gd-coral: #e11d48;
  --gd-teal: #059669;
  --gd-ochre: #d97706;
  --gd-graph-ink: #334155;
  --gd-focus: #2563eb;
  --gd-dark-shadow: 15 23 42;
  inline-size: 100%;
  min-inline-size: 0;
  position: relative;
  isolation: isolate;
  overflow: hidden;
  border-radius: 28px;
  border: 1px solid rgb(226 232 240 / 92%);
  background:
    radial-gradient(ellipse 68% 52% at 8% 0%, rgb(219 234 254 / 58%), transparent 60%),
    radial-gradient(ellipse 58% 48% at 92% 6%, rgb(224 231 255 / 44%), transparent 56%),
    radial-gradient(ellipse 70% 45% at 50% 100%, rgb(241 245 249 / 85%), transparent 60%),
    #ffffff;
  color: var(--gd-ink);
  color-scheme: light;
  font-family: "Manrope Variable", Manrope, system-ui, sans-serif;
  font-size: 13px;
  font-weight: 550;
  font-variant-numeric: tabular-nums;
  box-shadow: 0 18px 46px -22px rgb(15 23 42 / 14%);
}
.gd-app[data-theme="dark"] {
  --gd-ink: #f8fafc;
  --gd-muted: #94a3b8;
  --gd-line: rgb(148 163 184 / 18%);
  --gd-grid: rgb(148 163 184 / 16%);
  --gd-rim: rgb(51 65 85 / 80%);
  --gd-edge-light: rgb(255 255 255 / 12%);
  --gd-edge-shade: rgb(2 6 23 / 42%);
  --gd-gloss: rgb(255 255 255 / 7%);
  --gd-frame: rgb(15 23 42 / 78%);
  --gd-rail: rgb(30 41 59 / 86%);
  --gd-card: rgb(15 23 42 / 84%);
  --gd-card-light: rgb(30 41 59 / 52%);
  --gd-raised: #1e293b;
  --gd-inner: rgb(30 41 59 / 76%);
  --gd-surface: #0f172a;
  --gd-track: rgb(51 65 85 / 78%);
  --gd-primary: #3b82f6;
  --gd-primary-ink: #ffffff;
  --gd-pick: #1e293b;
  --gd-pick-ink: #60a5fa;
  --gd-blue: #60a5fa;
  --gd-coral: #fb7185;
  --gd-teal: #34d399;
  --gd-ochre: #fbbf24;
  --gd-graph-ink: #cbd5e1;
  --gd-focus: #60a5fa;
  --gd-dark-shadow: 2 6 23;
  border-color: rgb(30 41 59 / 92%);
  background:
    radial-gradient(ellipse 68% 52% at 10% 0%, rgb(30 58 138 / 38%), transparent 60%),
    radial-gradient(ellipse 58% 48% at 92% 8%, rgb(15 23 42 / 90%), transparent 56%),
    #020617;
  color-scheme: dark;
}

.gd-app *, .gd-app *::before, .gd-app *::after { box-sizing: border-box; }
.gd-app :where(button, input, select) { color: inherit; font: inherit; }
.gd-app :where(button, a, input, select):focus-visible { outline: 2px solid var(--gd-focus); outline-offset: 2px; }
.gd-app a { color: inherit; text-decoration: none; }
.gd-app button { cursor: pointer; }
.gd-app :where(h1, h2, h3, p, figure) { margin: 0; }
.gd-app svg { flex: none; }
.gd-sr { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

.gd-app::before {
  content: "";
  position: absolute;
  inset: 0;
  inline-size: 100%;
  block-size: 100%;
  pointer-events: none;
  z-index: -1;
  background:
    linear-gradient(125deg, rgb(255 255 255 / 55%), transparent 42%, rgb(239 246 255 / 45%) 78%, transparent 100%);
}
.gd-app[data-theme="dark"]::before {
  background:
    linear-gradient(125deg, rgb(30 58 138 / 14%), transparent 45%, rgb(15 23 42 / 35%) 80%, transparent 100%);
}

.gd-surround {
  inline-size: 100%;
  padding: 20px 22px 20px 38px;
}

.gd-top, .gd-dock {
  border: 1px solid var(--gd-rim);
  background: linear-gradient(165deg, var(--gd-gloss), transparent 32% 73%, var(--gd-gloss)), var(--gd-rail);
  box-shadow:
    inset 1px 1px 1px var(--gd-edge-light),
    inset -1px -1px 1px var(--gd-edge-shade),
    inset 0 -2px 5px var(--gd-gloss),
    0 7px 20px rgb(var(--gd-dark-shadow) / 17%);
  backdrop-filter: blur(15px) saturate(1.35);
  -webkit-backdrop-filter: blur(15px) saturate(1.35);
}

.gd-top {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(220px, 380px) auto;
  align-items: center;
  gap: 12px;
  min-block-size: 58px;
  border-radius: 999px;
  padding: 6px 10px 6px 14px;
}
.gd-brand { display: flex; align-items: center; gap: 10px; min-inline-size: 0; }
.gd-logo {
  inline-size: 35px; block-size: 35px; display: grid; place-items: center; flex: none;
  border-radius: 50%; background: var(--gd-blue); color: #ffffff;
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 35%), 0 4px 10px rgb(37 99 235 / 24%);
}
.gd-logo svg { width: 18px; height: 18px; }
.gd-brand strong { display: block; font-size: 12px; letter-spacing: .09em; line-height: 1.15; font-weight: 850; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.gd-brand small { display: block; margin-block-start: 2px; font-size: 10px; color: var(--gd-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.gd-ask {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  min-block-size: 42px;
  max-inline-size: 100%;
  border: 1px solid var(--gd-line);
  border-radius: 999px;
  background: var(--gd-inner);
  box-shadow: inset 0 1px 0 var(--gd-gloss);
  padding: 4px 13px 4px 9px;
  text-align: start;
  transition: background-color 160ms ease;
}
.gd-ask:hover, .gd-icon-button:hover { background: var(--gd-raised); }
.gd-orb {
  flex: none;
  inline-size: 24px;
  block-size: 24px;
  border-radius: 50%;
  background:
    radial-gradient(ellipse at 32% 24%, #ffffff 6%, #7dd3fc 28%, transparent 58%),
    radial-gradient(ellipse at 67% 54%, #93c5fd, #2563eb 56%, #0f172a 82%);
  box-shadow: inset 0 0 0 .75px rgb(248 250 252 / 80%), inset 0 -2px 5px #1d4ed8, 0 0 0 3px rgb(37 99 235 / 12%), 0 2px 8px rgb(37 99 235 / 28%);
}
.gd-prompt {
  overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
  font-size: 12px; font-weight: 700;
  animation: gd-prompt-in .65s steps(28, end) both;
}
@keyframes gd-prompt-in { from { clip-path: inset(0 100% 0 0); } }
.gd-ask-search { margin-inline-start: auto; width: 15px; height: 15px; color: var(--gd-muted); }

.gd-top-actions { display: flex; align-items: center; justify-content: flex-end; gap: 6px; flex-wrap: nowrap; }
.gd-icon-button {
  position: relative; min-inline-size: 40px; min-block-size: 40px; display: inline-grid; place-items: center;
  border-radius: 999px; border: 1px solid var(--gd-line); padding: 0; background: var(--gd-inner);
  transition: background-color 160ms ease;
}
.gd-icon-button svg { width: 16px; height: 16px; stroke-width: 1.85; }
.gd-notices { background: var(--gd-raised); }
.gd-notices-count {
  position: absolute;
  top: -3px;
  right: -3px;
  min-inline-size: 16px;
  block-size: 16px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--gd-coral);
  color: #fff;
  font-size: 9.5px;
  font-weight: 800;
  display: grid;
  place-items: center;
  box-shadow: 0 0 0 2px var(--gd-surface);
}

.gd-stage-wrap { position: relative; margin-block: 14px 0; }
.gd-stage {
  color: var(--gd-ink);
  border: 1px solid var(--gd-rim);
  border-radius: 30px;
  background:
    linear-gradient(148deg, var(--gd-gloss), transparent 19% 77%, color-mix(in srgb, var(--gd-gloss) 48%, transparent)),
    var(--gd-frame);
  box-shadow:
    inset 1px 1px 1px var(--gd-edge-light),
    inset -1px -1px 1px var(--gd-edge-shade),
    inset 0 0 7px var(--gd-gloss),
    0 1px 3px rgb(var(--gd-dark-shadow) / 17%),
    0 22px 62px rgb(var(--gd-dark-shadow) / 22%);
  backdrop-filter: blur(var(--gd-panel-frost, 12px)) saturate(1.24);
  -webkit-backdrop-filter: blur(var(--gd-panel-frost, 12px)) saturate(1.24);
}
.gd-stage-scroll {
  min-block-size: 520px;
  border-radius: inherit;
  padding: clamp(18px, 2.1vw, 30px) clamp(22px, 2.8vw, 38px) 34px;
}

.gd-view-head {
  display: flex; align-items: flex-end; justify-content: space-between; gap: 12px 20px;
  margin-block-end: 18px;
  flex-wrap: wrap;
}
.gd-view-head h1 {
  font-size: clamp(24px, 2.65vw, 36px);
  font-weight: 780;
  line-height: 1.06;
  letter-spacing: -.045em;
  text-wrap: balance;
}
.gd-view-head p { color: var(--gd-muted); font-size: 12.5px; margin-block-start: 6px; }
.gd-view-actions { display: flex; align-items: center; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }

.gd-period {
  display: inline-flex; align-items: center; padding: 3px; border-radius: 999px;
  border: 1px solid var(--gd-rim); background: var(--gd-inner);
  box-shadow: inset 0 1px 0 var(--gd-gloss);
  gap: 2px;
}
.gd-period button {
  min-block-size: 34px; border: 0; border-radius: 999px; background: transparent;
  padding: 0 12px; font-size: 11px; font-weight: 750; white-space: nowrap;
  transition: background-color 150ms ease, color 150ms ease;
}
.gd-period button[aria-pressed="true"] { background: var(--gd-primary); color: var(--gd-primary-ink); }
.gd-period button[aria-pressed="false"]:hover { background: var(--gd-inner); }

.gd-primary, .gd-secondary {
  display: inline-flex; justify-content: center; align-items: center; gap: 6px;
  min-block-size: 38px; padding: 6px 13px;
  font-size: 11.5px; font-weight: 780; line-height: 1.2; border-radius: 999px;
  border: 1px solid transparent; white-space: nowrap;
  transition: filter 150ms ease, background-color 150ms ease;
}
.gd-primary { background: var(--gd-primary); color: var(--gd-primary-ink); }
.gd-secondary { background: var(--gd-raised); border-color: var(--gd-rim); color: var(--gd-ink); }
.gd-primary:hover { filter: brightness(1.15); }
.gd-secondary:hover { background: var(--gd-surface); }
.gd-primary svg, .gd-secondary svg { width: 14px; height: 14px; }

.gd-content { min-inline-size: 0; }
.gd-analytics, .gd-command-grid, .gd-command-side, .gd-summary, .gd-metric-grid, .gd-analytics-grid, .gd-triple-grid, .gd-dual-grid { display: grid; gap: 12px; }
.gd-command-grid { grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr) minmax(0, 1.05fr); align-items: stretch; }
.gd-command-side { grid-column: 1; align-content: start; }
.gd-command-grid > .gd-activity { grid-column: 2 / -1; }
.gd-summary { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; padding: 7px; }
.gd-analytics-grid { grid-template-columns: minmax(0, 1.65fr) minmax(0, 1fr); }
.gd-metric-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.gd-triple-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.gd-dual-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }

.gd-panel, .gd-metric, .gd-summary {
  min-inline-size: 0;
  border: 1px solid var(--gd-rim);
  border-radius: 20px;
  background: linear-gradient(144deg, var(--gd-card-light), transparent 66%), var(--gd-card);
  box-shadow: inset 0 1px 1px var(--gd-edge-light), inset 0 -1px 1px var(--gd-edge-shade), 0 6px 18px rgb(var(--gd-dark-shadow) / 9%);
}
.gd-summary { border-radius: 20px; background: var(--gd-inner); }
.gd-summary .gd-metric { border-radius: 15px; }
.gd-panel { padding: 15px 16px; }
.gd-panel-head {
  display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start;
  gap: 7px 12px; margin-block-end: 12px;
}
.gd-panel-head h2 { font-size: 14px; font-weight: 810; letter-spacing: -.02em; }
.gd-panel-head p { font-size: 11px; color: var(--gd-muted); margin-block-start: 3px; }

.gd-metric { display: flex; flex-direction: column; justify-content: space-between; min-block-size: 114px; padding: 12px 13px; text-align: start; }
.gd-metric[data-clickable="true"] { cursor: pointer; transition: transform 150ms ease, background-color 150ms ease; }
.gd-metric[data-clickable="true"]:hover { transform: translateY(-1px); background: var(--gd-raised); }
.gd-metric[data-tone="blue"] {
  --gd-coral: #fecdd3;
  --gd-teal: #a7f3d0;
  --gd-muted: #dbeafe;
  color: #ffffff;
  border-color: rgb(191 219 254 / 55%);
  background: radial-gradient(ellipse at 5% -20%, #3b82f6, transparent 68%), linear-gradient(145deg, #2563eb, #1e40af);
  box-shadow: inset 0 1px 2px rgb(219 234 254 / 45%), 0 8px 18px rgb(37 99 235 / 22%);
}
.gd-metric[data-tone="teal"] {
  --gd-coral: #fecdd3;
  --gd-teal: #d1fae5;
  --gd-muted: #d1fae5;
  color: #ffffff;
  border-color: rgb(167 243 208 / 55%);
  background: radial-gradient(ellipse at 5% -20%, #10b981, transparent 68%), linear-gradient(145deg, #059669, #047857);
  box-shadow: inset 0 1px 2px rgb(209 250 229 / 45%), 0 8px 18px rgb(5 150 105 / 20%);
}
.gd-metric[data-tone="coral"] {
  border-color: color-mix(in srgb, var(--gd-coral) 38%, var(--gd-rim));
}
.gd-metric[data-tone="ochre"] {
  border-color: color-mix(in srgb, var(--gd-ochre) 38%, var(--gd-rim));
}
.gd-metric-head { display: flex; justify-content: space-between; align-items: center; gap: 6px; min-inline-size: 0; font-size: 11px; font-weight: 750; }
.gd-metric-icon, .gd-list-icon {
  display: grid; place-items: center; flex: none; color: inherit;
  inline-size: 28px; block-size: 28px; border-radius: 10px;
  background: var(--gd-inner); box-shadow: inset 0 1px 0 var(--gd-gloss);
}
.gd-metric-icon svg, .gd-list-icon svg { width: 14px; height: 14px; }
.gd-metric[data-tone="blue"] .gd-metric-icon,
.gd-metric[data-tone="teal"] .gd-metric-icon { background: rgb(255 255 255 / 18%); color: #ffffff; }
.gd-metric[data-tone="coral"] .gd-metric-icon { color: var(--gd-coral); background: color-mix(in srgb, var(--gd-coral) 14%, var(--gd-inner)); }
.gd-metric[data-tone="ochre"] .gd-metric-icon { color: var(--gd-ochre); background: color-mix(in srgb, var(--gd-ochre) 14%, var(--gd-inner)); }
.gd-metric-value { display: block; font-size: clamp(22px, 2.3vw, 33px); line-height: 1.05; margin-block: 4px 6px; letter-spacing: -.045em; font-weight: 820; }
.gd-summary .gd-metric-value { font-size: clamp(20px, 1.9vw, 28px); }
.gd-metric-caption, .gd-balance-change { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; color: var(--gd-muted); font-size: 10.5px; font-weight: 680; }
.gd-delta {
  display: inline-flex; align-items: center; gap: 2px; color: var(--gd-teal); font-weight: 820;
  border-radius: 6px; padding: 2px 5px;
  background: color-mix(in srgb, var(--gd-teal) 13%, transparent);
}
.gd-delta[data-attention="true"] { color: var(--gd-coral); background: color-mix(in srgb, var(--gd-coral) 13%, transparent); }
.gd-delta[data-warn="true"] { color: var(--gd-ochre); background: color-mix(in srgb, var(--gd-ochre) 14%, transparent); }
.gd-delta svg { width: 11px; height: 11px; stroke-width: 2.3; }

.gd-balance .gd-panel-head { align-items: center; margin-block-end: 8px; }
.gd-unit { border-radius: 6px; padding: 4px 7px; background: var(--gd-raised); font-size: 10px; font-weight: 810; border: 1px solid var(--gd-line); }
.gd-balance-number { font-size: clamp(28px, 3.5vw, 50px); font-weight: 820; letter-spacing: -.065em; line-height: 1.02; }
.gd-balance-change { margin-block-start: 7px; }
.gd-balance-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-block: 12px; }
.gd-streams { display: flex; border-radius: 12px; background: var(--gd-inner); padding: 8px 2px; border: 1px solid var(--gd-line); }
.gd-streams div { flex: 1; min-inline-size: 0; padding: 0 8px; }
.gd-streams div + div { border-inline-start: 1px solid var(--gd-line); }
.gd-streams span, .gd-streams strong { display: block; }
.gd-streams span { font-size: 9.5px; color: var(--gd-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.gd-streams strong { font-size: 12px; font-weight: 810; margin-block-start: 3px; }

.gd-capacity-list { display: grid; gap: 10px; }
.gd-capacity-item { display: grid; gap: 4px; }
.gd-capacity-track, .gd-mix-track { display: block; height: 7px; border-radius: 999px; overflow: hidden; background: var(--gd-track); }
.gd-capacity-track .gd-fill { display: block; block-size: 100%; border-radius: inherit; background: var(--gd-series, var(--gd-teal)); transform-origin: left center; }
.gd-capacity-label { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 4px; color: var(--gd-muted); font-size: 10.5px; }
.gd-capacity-label strong { color: var(--gd-ink); font-weight: 760; }

.gd-approval-content { display: flex; align-items: center; gap: 10px; min-inline-size: 0; }
.gd-approval-content .gd-list-icon { inline-size: 37px; block-size: 37px; color: var(--gd-teal); background: color-mix(in srgb, var(--gd-teal) 12%, var(--gd-inner)); }
.gd-approval-content[data-warn="true"] .gd-list-icon { color: var(--gd-coral); background: color-mix(in srgb, var(--gd-coral) 13%, var(--gd-inner)); }
.gd-approval-content > div { flex: 1; min-inline-size: 0; }
.gd-approval-content strong, .gd-approval-content small { display: block; }
.gd-approval-content strong { font-size: 12px; font-weight: 800; }
.gd-approval-content small { margin-top: 3px; font-size: 10.5px; color: var(--gd-muted); }

.gd-table-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; max-inline-size: 100%; }
.gd-search, .gd-filter {
  display: inline-flex; align-items: center; gap: 6px; border: 1px solid var(--gd-line); border-radius: 10px;
  background: var(--gd-inner); min-block-size: 35px; padding: 0 9px;
}
.gd-search svg, .gd-filter svg { width: 13px; height: 13px; color: var(--gd-muted); }
.gd-search input { width: 145px; flex: 1; min-inline-size: 0; border: 0; background: transparent; min-block-size: 33px; }
.gd-search input::placeholder { color: var(--gd-muted); opacity: 0.85; }
.gd-search input, .gd-filter select { font-size: 11px; }
.gd-filter select { border: 0; background: transparent; padding: 5px 0; min-inline-size: 0; }
.gd-filter select option { color: var(--gd-ink); background: var(--gd-surface); }
.gd-search:focus-within, .gd-filter:focus-within { outline: 2px solid var(--gd-focus); }
.gd-app .gd-search input:focus-visible, .gd-app .gd-filter select:focus-visible { outline: none; }

.gd-table-scroll { max-inline-size: 100%; overflow: auto; scrollbar-width: thin; }
.gd-table-scroll table { inline-size: 100%; border-spacing: 0; text-align: start; }
.gd-table-scroll th, .gd-table-scroll td { padding: 9px 10px; text-align: start; vertical-align: middle; }
.gd-table-scroll th { background: var(--gd-inner); font-size: 10px; color: var(--gd-muted); font-weight: 800; white-space: nowrap; }
.gd-table-scroll th:first-child { border-radius: 8px 0 0 8px; }
.gd-table-scroll th:last-child { border-radius: 0 8px 8px 0; }
.gd-table-scroll td { font-size: 11.5px; }
.gd-table-scroll td:first-child { font-weight: 740; }
.gd-table-scroll tr + tr td { border-top: 1px solid var(--gd-line); }
.gd-table-scroll tbody tr:hover td { background: color-mix(in srgb, var(--gd-inner) 70%, transparent); }

.gd-link-btn {
  border: 0;
  background: transparent;
  padding: 0;
  text-align: start;
  color: var(--gd-blue);
  font-weight: 740;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.gd-link-btn:hover { text-decoration: underline; }

.gd-status {
  --gd-status-color: var(--gd-graph-ink);
  display: inline-flex; align-items: center; gap: 5px;
  padding: 3px 8px; border-radius: 999px; font-size: 10px; font-weight: 780;
  background: color-mix(in srgb, var(--gd-status-color) 12%, var(--gd-inner));
  color: var(--gd-status-color); white-space: nowrap;
}
.gd-status[data-state="blue"] { --gd-status-color: var(--gd-blue); }
.gd-status[data-state="teal"] { --gd-status-color: var(--gd-teal); }
.gd-status[data-state="coral"] { --gd-status-color: var(--gd-coral); }
.gd-status[data-state="ochre"] { --gd-status-color: var(--gd-ochre); }
.gd-empty { padding: 16px 6px; color: var(--gd-muted); font-size: 12px; text-align: center; }

.gd-app [data-tone="blue"] { --gd-series: var(--gd-blue); }
.gd-app [data-tone="ink"] { --gd-series: var(--gd-graph-ink); }
.gd-app [data-tone="coral"] { --gd-series: var(--gd-coral); }
.gd-app [data-tone="teal"] { --gd-series: var(--gd-teal); }
.gd-app [data-tone="ochre"] { --gd-series: var(--gd-ochre); }

.gd-legend { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; color: var(--gd-muted); }
.gd-legend span, .gd-device-list button span:first-child { display: inline-flex; align-items: center; gap: 5px; font-size: 10.5px; font-weight: 740; }
.gd-legend i, .gd-device-list button span:first-child i { inline-size: 7px; block-size: 7px; border-radius: 50%; background: var(--gd-series); display: inline-block; }

.gd-stack-meta { display: flex; justify-content: space-between; align-items: center; min-block-size: 22px; gap: 6px; flex-wrap: wrap; }
.gd-chart-readout { font-size: 10.5px; font-weight: 810; white-space: nowrap; color: var(--gd-ink); }
.gd-stack-plot { display: grid; grid-template-columns: repeat(var(--gd-series-count), minmax(0, 1fr)); gap: 4px; block-size: 186px; margin-top: 6px; }
.gd-command-chart .gd-stack-plot { block-size: 146px; }
.gd-stack-column { display: flex; flex-direction: column; align-items: center; min-inline-size: 0; border: 0; border-radius: 8px; background: transparent; padding: 3px 0 0; }
.gd-stack-column:is(:focus-visible, :hover, [aria-pressed="true"]) { background: var(--gd-inner); }
.gd-stack-track { display: flex; justify-content: center; align-items: end; flex: 1; inline-size: 100%; border-bottom: 1px solid var(--gd-line); padding-top: 8px; }
.gd-stack-bar {
  display: flex; flex-direction: column; transform-origin: center bottom;
  inline-size: min(65%, 36px); min-inline-size: 6px; border-radius: 6px 6px 2px 2px; overflow: hidden;
}
.gd-stack-bar i { display: block; flex-basis: 0; background: var(--gd-series); min-block-size: 2px; }
.gd-stack-bar i:first-child { background: repeating-linear-gradient(138deg, var(--gd-series) 0 4px, color-mix(in srgb, var(--gd-series) 76%, white) 4px 6px); }
.gd-stack-label { font-size: 9px; color: var(--gd-muted); margin-top: 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-inline-size: 100%; }

.gd-revenue-main { display: grid; grid-template-columns: 32px minmax(0, 1fr); gap: 6px; }
.gd-chart-y { display: flex; flex-direction: column; justify-content: space-between; text-align: right; padding-block: 0; font-size: 10px; color: var(--gd-muted); }
.gd-line-plot { position: relative; min-inline-size: 0; block-size: 204px; }
.gd-line-plot svg { display: block; width: 100%; height: 100%; overflow: visible; }
.gd-grid-line { stroke: var(--gd-grid); stroke-dasharray: 3 4; vector-effect: non-scaling-stroke; }
.gd-chart-path { fill: none; stroke: var(--gd-series); stroke-width: 2.5; stroke-linecap: round; vector-effect: non-scaling-stroke; }
.gd-line-cursor { stroke: var(--gd-muted); stroke-dasharray: 2 4; vector-effect: non-scaling-stroke; }
.gd-chart-zones { position: absolute; inset: 0; display: flex; align-items: stretch; }
.gd-chart-zones button { flex: 1; min-inline-size: 0; border: 0; background: transparent; padding: 0; border-radius: 2px; }
.gd-line-tooltip {
  pointer-events: none; position: absolute; top: 4px; left: clamp(78px, var(--gd-tooltip-x), calc(100% - 78px)); translate: -50% 0;
  display: grid; gap: 3px; min-inline-size: 146px; padding: 8px 10px; background: var(--gd-surface);
  border: 1px solid var(--gd-line); border-radius: 10px; font-size: 10.5px; box-shadow: 0 6px 16px rgb(var(--gd-dark-shadow) / 18%);
  z-index: 4;
}
.gd-line-tooltip span { display: flex; justify-content: space-between; gap: 12px; }
.gd-chart-axis { display: flex; justify-content: space-between; margin: 9px 0 0 38px; font-size: 9.5px; color: var(--gd-muted); gap: 4px; }
.gd-chart-axis span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.gd-device { display: grid; gap: 10px; justify-items: stretch; }
.gd-device-ring { position: relative; inline-size: min(100%, 144px); aspect-ratio: 1; justify-self: center; }
.gd-device-ring svg { display: block; inline-size: 100%; block-size: 100%; }
.gd-device-segment { stroke: var(--gd-series); transition: opacity .2s ease; }
.gd-device-segment[data-muted="true"] { opacity: .28; }
.gd-device-total { position: absolute; inset: 0; display: flex; flex-direction: column; justify-content: center; align-items: center; pointer-events: none; text-align: center; padding: 12px; }
.gd-device-total strong { font-size: 22px; line-height: 1.05; letter-spacing: -.04em; font-weight: 840; }
.gd-device-total > span { font-size: 9.5px; margin-top: 3px; color: var(--gd-muted); line-height: 1.2; }
.gd-device-list { display: grid; gap: 3px; }
.gd-device-list button {
  display: grid; grid-template-columns: minmax(90px, auto) minmax(0, 1fr) 46px; gap: 8px; align-items: center;
  min-block-size: 32px; text-align: start; background: transparent; border: 0; border-radius: 8px; padding: 3px 6px;
}
.gd-device-list button:is(:hover, [aria-pressed="true"]) { background: var(--gd-inner); }
.gd-device-list button strong { text-align: end; font-weight: 830; font-size: 11px; white-space: nowrap; }
.gd-mix-track { height: 5px; }
.gd-mix-track .gd-fill { display: block; block-size: 100%; border-radius: inherit; background: var(--gd-series); transform-origin: left center; }

.gd-dock {
  position: absolute; z-index: 5;
  display: flex; align-items: center; gap: 3px; padding: 4px; border-radius: 999px;
}
.gd-dock-side { flex-direction: column; left: -24px; top: clamp(32px, 8vh, 96px); }
.gd-dock-bottom { display: none; }
.gd-dock button {
  z-index: 1; position: relative; display: flex; gap: 6px; justify-content: center; align-items: center;
  min-inline-size: 42px; min-block-size: 42px; padding: 0; border: 0; background: transparent; border-radius: 999px;
  font-size: 11px; font-weight: 800; white-space: nowrap;
}
.gd-dock button svg { width: 16px; height: 16px; stroke-width: 1.9; }
.gd-dock button[aria-current="page"] { color: var(--gd-pick-ink); }
.gd-dock button:not([aria-current="page"]):hover { background: var(--gd-inner); }
.gd-dock-indicator {
  position: absolute; inset: 0 auto auto 0; pointer-events: none; visibility: hidden;
  border-radius: 999px; background: var(--gd-pick);
  box-shadow: inset 0 1px 0 var(--gd-edge-light), 0 3px 10px rgb(var(--gd-dark-shadow) / 14%), 0 0 0 1px var(--gd-rim);
}
.gd-dock-indicator[data-ready="true"] {
  visibility: visible;
  transition: transform .36s cubic-bezier(.24, .89, .26, 1), width .36s cubic-bezier(.24, .89, .26, 1), height .36s cubic-bezier(.24, .89, .26, 1);
}
.gd-dock-tip {
  display: none; position: absolute; left: calc(100% + 10px); z-index: 10; pointer-events: none;
  color: var(--gd-ink); background: var(--gd-surface); padding: 6px 10px; border: 1px solid var(--gd-rim);
  border-radius: 8px; box-shadow: 0 4px 12px rgb(var(--gd-dark-shadow) / 14%); font-size: 11px; font-weight: 760;
}
.gd-dock-side button:is(:hover, :focus-visible) .gd-dock-tip { display: inline; }

.gd-dialog {
  max-inline-size: min(calc(100% - 26px), 540px); inline-size: 100%;
  border-radius: 23px; border: 1px solid var(--gd-rim); color: var(--gd-ink); padding: 0;
  background: var(--gd-surface); box-shadow: 0 20px 80px rgb(var(--gd-dark-shadow) / 28%);
  margin: auto;
}
.gd-dialog::backdrop { background: rgb(15 23 42 / 42%); backdrop-filter: blur(5px); }
.gd-dialog-inner { padding: 18px; }
.gd-dialog-inner > header { display: flex; gap: 10px; align-items: center; justify-content: space-between; margin-bottom: 13px; }
.gd-dialog-inner h2 { font-size: 19px; font-weight: 820; letter-spacing: -.03em; }
.gd-command-input { inline-size: 100%; padding-inline: 10px; margin-bottom: 10px; min-block-size: 42px; }
.gd-command-input input { min-block-size: 40px; font-size: 13px; }
.gd-quick-list { display: grid; gap: 6px; max-block-size: 56vh; overflow: auto; }
.gd-quick-list button {
  display: flex; align-items: center; gap: 10px; width: 100%; padding: 9px 10px;
  text-align: start; border: 1px solid var(--gd-line); border-radius: 11px; background: var(--gd-inner);
}
.gd-quick-list button:hover { background: var(--gd-raised); }
.gd-quick-list button svg { width: 16px; height: 16px; color: var(--gd-muted); flex: none; }
.gd-quick-list button > div { flex: 1; min-inline-size: 0; }
.gd-quick-list strong, .gd-quick-list small { display: block; }
.gd-quick-list strong { font-size: 12px; font-weight: 760; }
.gd-quick-list small { color: var(--gd-muted); margin-top: 2px; font-size: 11px; }

.gd-compare-list { display: grid; gap: 11px; }
.gd-compare-row { display: grid; gap: 5px; }
.gd-compare-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11.5px; }
.gd-compare-bars { display: grid; gap: 4px; }
.gd-compare-track { height: 7px; border-radius: 999px; background: var(--gd-track); overflow: hidden; }
.gd-compare-track.prev { height: 5px; }

.gd-footer { padding: 14px 4px 0; display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
.gd-footer > * {
  border-radius: 999px; padding: 5px 10px; color: var(--gd-ink); font-size: 10.5px; font-weight: 740;
  background: var(--gd-raised); min-block-size: 26px; display: inline-flex; align-items: center; gap: 5px; border: 1px solid var(--gd-rim);
}

@media (max-width: 1060px) {
  .gd-command-grid { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .gd-command-grid > .gd-command-chart { grid-column: 1; }
  .gd-command-side { grid-column: 2; }
  .gd-command-grid > .gd-activity { grid-column: 1 / -1; }
  .gd-metric-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .gd-triple-grid { grid-template-columns: minmax(0, 1fr); }
}

@media (max-width: 760px) {
  .gd-app { border-radius: 20px; }
  .gd-surround { padding: 12px; }
  .gd-top { grid-template-columns: minmax(0, 1fr) auto; padding: 8px 10px; gap: 8px 10px; border-radius: 20px; }
  .gd-ask { grid-area: 2 / 1 / 3 / -1; min-block-size: 40px; }
  .gd-top-actions { grid-area: 1 / 2; }
  .gd-stage { border-radius: 20px; }
  .gd-stage-scroll { min-block-size: auto; padding: 14px 12px 18px; }
  .gd-view-head { align-items: flex-start; flex-direction: column; gap: 10px; margin-bottom: 14px; }
  .gd-view-actions { justify-content: flex-start; }
  .gd-command-grid, .gd-analytics-grid, .gd-dual-grid { grid-template-columns: minmax(0, 1fr); }
  .gd-command-side, .gd-command-grid > .gd-activity { grid-column: 1; }
  .gd-metric-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .gd-dock-side { display: none; }
  .gd-dock-bottom {
    position: static;
    display: flex;
    margin-top: 12px;
    overflow-x: auto;
    scrollbar-width: none;
    justify-content: space-between;
  }
  .gd-dock-bottom::-webkit-scrollbar { display: none; }
  .gd-dock-bottom button { flex: 1 0 auto; padding: 4px 10px; min-block-size: 40px; gap: 5px; font-size: 11px; }
  .gd-dock-bottom .gd-dock-short { display: inline; }
}

@media (prefers-reduced-motion: reduce) {
  .gd-app *, .gd-app *::before, .gd-app *::after { animation-duration: .01ms !important; transition-duration: .01ms !important; }
}
`;

export function useReducedMotionPref(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(media.matches);
    media.addEventListener("change", update);
    update();
    return () => media.removeEventListener("change", update);
  }, []);
  return reduced;
}

export function useWorkspaceTheme(): "light" | "dark" {
  const [dark, setDark] = useState(() =>
    typeof document !== "undefined" ? document.documentElement.classList.contains("dark") : false
  );
  useEffect(() => {
    const html = document.documentElement;
    const update = () => {
      if (html.classList.contains("dark") || html.dataset.theme === "dark") setDark(true);
      else setDark(false);
    };
    const observer = new MutationObserver(update);
    observer.observe(html, { attributes: true, attributeFilter: ["class", "data-theme"] });
    update();
    return () => observer.disconnect();
  }, []);
  return dark ? "dark" : "light";
}

export function GlassyCounter({
  value,
  format = "number",
}: {
  value: number;
  format?: GlassyCountFormat;
}) {
  const text = formatGlassyCount[format](value);
  return (
    <>
      <span data-gd-count={value} data-format={format} aria-hidden="true">
        {text}
      </span>
      <span className="gd-sr">{text}</span>
    </>
  );
}

export function GlassyLegend({
  entries,
}: {
  entries: { label: string; tone: GlassyChartTone }[];
}) {
  return (
    <div className="gd-legend">
      {entries.map(({ label, tone }) => (
        <span key={label}>
          <i data-tone={tone} aria-hidden="true" />
          {label}
        </span>
      ))}
    </div>
  );
}

export interface GlassyStackItem {
  label: string;
  fullLabel?: string;
  lower: number;
  upper: number;
}

export function GlassyStackChart({
  items,
  labels,
  tones,
  format = (v) => String(Math.round(v)),
  title,
}: {
  items: GlassyStackItem[];
  labels: [string, string];
  tones: [GlassyChartTone, GlassyChartTone];
  format?: (value: number) => string;
  title: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(1, ...items.map((item) => item.lower + item.upper)) * 1.12;
  const selected = active === null ? undefined : items[active];

  return (
    <figure className="gd-stack" aria-label={title}>
      <div className="gd-stack-meta">
        <GlassyLegend
          entries={labels.map((label, index) => ({ label, tone: tones[index] }))}
        />
        {selected && (
          <span className="gd-chart-readout">
            {selected.fullLabel || selected.label} · {labels[0]}: {format(selected.lower)} / {labels[1]}: {format(selected.upper)}
          </span>
        )}
      </div>
      <div
        className="gd-stack-plot"
        style={{ "--gd-series-count": Math.max(1, items.length) } as CSSProperties}
        onMouseLeave={() => setActive(null)}
      >
        {items.map((item, index) => {
          const sum = item.lower + item.upper;
          const pct = sum > 0 ? Math.max(8, (sum / max) * 100) : 2;
          return (
            <button
              type="button"
              className="gd-stack-column"
              key={`${item.label}-${index}`}
              aria-label={`${item.fullLabel || item.label}: ${format(item.lower)} ${labels[0]}, ${format(item.upper)} ${labels[1]}`}
              aria-pressed={active === index}
              onFocus={() => setActive(index)}
              onBlur={() => setActive(null)}
              onMouseEnter={() => setActive(index)}
              onClick={() => setActive(index)}
            >
              <span className="gd-stack-track" aria-hidden="true">
                <span className="gd-stack-bar" style={{ height: `${pct}%` }}>
                  {item.upper > 0 && <i data-tone={tones[1]} style={{ flexGrow: item.upper }} />}
                  {item.lower > 0 && <i data-tone={tones[0]} style={{ flexGrow: item.lower }} />}
                  {sum === 0 && <i data-tone={tones[0]} style={{ flexGrow: 1, opacity: 0.25 }} />}
                </span>
              </span>
              <span className="gd-stack-label" aria-hidden="true">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </figure>
  );
}

type Point = [number, number];

function bezierCurve(points: Point[]) {
  return points.reduce((path, [x, y], index) => {
    if (index === 0) return `M ${x} ${y}`;
    const [previousX, previousY] = points[index - 1];
    const midpoint = (x + previousX) / 2;
    return `${path} C ${midpoint} ${previousY}, ${midpoint} ${y}, ${x} ${y}`;
  }, "");
}

export interface GlassyLineSeries {
  label: string;
  tone: GlassyChartTone;
  values: number[];
}

export function GlassyLineChart({
  labels,
  fullLabels,
  series,
  ariaLabel,
}: {
  labels: string[];
  fullLabels?: string[];
  series: GlassyLineSeries[];
  ariaLabel: string;
}) {
  const fillId = `gd-area-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [active, setActive] = useState<number | null>(null);
  const plotHeight = 200;
  const width = 600;
  const allValues = series.flatMap((s) => s.values);
  const rawMax = Math.max(2, ...allValues);
  const max = Math.ceil(rawMax * 1.15);

  const toPoints = (values: number[]): Point[] =>
    values.map((value, index) => [
      values.length <= 1 ? width / 2 : (index * width) / (values.length - 1),
      plotHeight - (value / max) * plotHeight,
    ]);

  const allSeriesPoints = series.map((s) => ({
    ...s,
    points: toPoints(s.values),
  }));

  const primary = allSeriesPoints[0];
  const primaryLine = primary ? bezierCurve(primary.points) : "";
  const lastX =
    primary && primary.points.length > 0
      ? primary.points[primary.points.length - 1][0]
      : width;

  const ticks = [max, Math.round(max * 0.75), Math.round(max * 0.5), Math.round(max * 0.25), 0];

  return (
    <figure className="gd-revenue-chart" aria-label={ariaLabel}>
      <div className="gd-revenue-main">
        <div className="gd-chart-y" aria-hidden="true">
          {ticks.map((value, i) => (
            <span key={`${value}-${i}`}>{value}</span>
          ))}
        </div>
        <div className="gd-line-plot" onMouseLeave={() => setActive(null)}>
          <svg viewBox={`0 0 ${width} ${plotHeight}`} preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id={fillId} x1="0" x2="0" y1="0" y2="1" gradientUnits="objectBoundingBox">
                <stop offset="0" stopColor="var(--gd-blue)" stopOpacity=".24" />
                <stop offset="1" stopColor="var(--gd-blue)" stopOpacity=".02" />
              </linearGradient>
            </defs>
            {ticks.map((tick, index) => (
              <line
                className="gd-grid-line"
                key={`${tick}-${index}`}
                x1="0"
                x2={width}
                y1={(plotHeight * index) / 4}
                y2={(plotHeight * index) / 4}
              />
            ))}
            <g className="gd-line-reveal">
              {primaryLine && (
                <path d={`${primaryLine} L ${lastX} ${plotHeight} H 0 Z`} fill={`url(#${fillId})`} />
              )}
              {allSeriesPoints.map((s) => (
                <path
                  key={s.label}
                  className="gd-chart-path"
                  data-tone={s.tone}
                  d={bezierCurve(s.points)}
                />
              ))}
            </g>
            {active !== null && primary?.points[active] && (
              <g>
                <line
                  className="gd-line-cursor"
                  x1={primary.points[active][0]}
                  x2={primary.points[active][0]}
                  y1="0"
                  y2={plotHeight}
                />
                {allSeriesPoints.map((s) => {
                  const pt = s.points[active];
                  if (!pt) return null;
                  const fillVar =
                    s.tone === "blue"
                      ? "var(--gd-blue)"
                      : s.tone === "teal"
                      ? "var(--gd-teal)"
                      : s.tone === "coral"
                      ? "var(--gd-coral)"
                      : s.tone === "ochre"
                      ? "var(--gd-ochre)"
                      : "var(--gd-graph-ink)";
                  return <circle key={s.label} cx={pt[0]} cy={pt[1]} r="4.5" fill={fillVar} />;
                })}
              </g>
            )}
          </svg>
          <div className="gd-chart-zones">
            {labels.map((label, index) => (
              <button
                type="button"
                key={`${label}-${index}`}
                aria-label={`${fullLabels?.[index] || label}: ${series
                  .map((s) => `${s.label} ${s.values[index] ?? 0}`)
                  .join(", ")}`}
                aria-pressed={active === index}
                onFocus={() => setActive(index)}
                onBlur={() => setActive(null)}
                onMouseEnter={() => setActive(index)}
                onClick={() => setActive(index)}
              />
            ))}
          </div>
          {active !== null && (
            <div
              className="gd-line-tooltip"
              style={
                {
                  "--gd-tooltip-x": `${
                    labels.length <= 1 ? 50 : (active / (labels.length - 1)) * 100
                  }%`,
                } as CSSProperties
              }
            >
              <strong>{fullLabels?.[active] || labels[active]}</strong>
              {series.map((s) => (
                <span key={s.label}>
                  <span>{s.label}</span>
                  <b>{s.values[active] ?? 0}</b>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="gd-chart-axis" aria-hidden="true">
        {labels.map((label, idx) => (
          <span key={`${label}-${idx}`}>{label}</span>
        ))}
      </div>
    </figure>
  );
}

export interface GlassyDonutSegment {
  label: string;
  count: number;
  tone: GlassyChartTone;
}

export function GlassyDonutChart({
  segments,
  totalLabel,
}: {
  segments: GlassyDonutSegment[];
  totalLabel: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const total = segments.reduce((sum, s) => sum + s.count, 0);
  const pcts = segments.map((s) => (total > 0 ? Math.round((s.count / total) * 100) : 0));

  let offset = 0;
  const ringSegments = segments.map((s, index) => {
    const share = total > 0 ? (s.count / total) * 100 : index === 0 ? 100 : 0;
    const seg = { ...s, share, offset, pct: pcts[index] };
    offset += share;
    return seg;
  });

  const activeSegment = active !== null ? ringSegments[active] : null;

  return (
    <div className="gd-device">
      <div className="gd-device-ring">
        <svg viewBox="0 0 42 42" role="img" aria-label={totalLabel}>
          <g transform="rotate(-90 21 21)">
            {total === 0 ? (
              <circle
                cx="21"
                cy="21"
                r="15.915"
                fill="none"
                stroke="var(--gd-track)"
                strokeWidth="4.6"
              />
            ) : (
              ringSegments.map((segment, index) =>
                segment.share > 0 ? (
                  <circle
                    key={segment.label}
                    className="gd-device-segment"
                    data-tone={segment.tone}
                    data-muted={active !== null && active !== index}
                    cx="21"
                    cy="21"
                    r="15.915"
                    fill="none"
                    strokeWidth="4.6"
                    strokeDasharray={`${segment.share} ${100 - segment.share}`}
                    strokeDashoffset={-segment.offset}
                  />
                ) : null
              )
            )}
          </g>
        </svg>
        <div className="gd-device-total">
          <strong>
            {activeSegment ? (
              ruNumber.format(activeSegment.count)
            ) : (
              <GlassyCounter value={total} />
            )}
          </strong>
          <span>{activeSegment ? activeSegment.label : totalLabel}</span>
        </div>
      </div>

      <div className="gd-device-list">
        {ringSegments.map((seg, index) => (
          <button
            type="button"
            key={seg.label}
            aria-pressed={active === index}
            aria-label={`${seg.label}: ${seg.count} (${seg.pct}%)`}
            onClick={() => setActive(active === index ? null : index)}
          >
            <span>
              <i data-tone={seg.tone} aria-hidden="true" />
              {seg.label}
            </span>
            <span className="gd-mix-track" aria-hidden="true">
              <i className="gd-fill" data-tone={seg.tone} style={{ width: `${seg.pct}%` }} />
            </span>
            <strong>
              {seg.count} ({seg.pct}%)
            </strong>
          </button>
        ))}
      </div>
    </div>
  );
}

export function GlassyPanel({
  title,
  subtitle,
  action,
  className = "",
  children,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`gd-panel ${className}`} data-gd-enter>
      <header className="gd-panel-head">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

export function GlassyMetric({
  title,
  icon,
  value,
  format = "number",
  change,
  detail,
  tone,
  attention,
  warn,
  onClick,
}: {
  title: string;
  icon: ReactNode;
  value: number;
  format?: GlassyCountFormat;
  change?: string;
  detail?: string;
  tone?: "blue" | "teal" | "coral" | "ochre";
  attention?: boolean;
  warn?: boolean;
  onClick?: () => void;
}) {
  const inner = (
    <>
      <div className="gd-metric-head">
        <span>{title}</span>
        <span className="gd-metric-icon" aria-hidden="true">
          {icon}
        </span>
      </div>
      <strong className="gd-metric-value">
        <GlassyCounter value={value} format={format} />
      </strong>
      <div className="gd-metric-caption">
        {change && (
          <span
            className="gd-delta"
            data-attention={attention || tone === "coral"}
            data-warn={warn || tone === "ochre"}
          >
            {change.startsWith("−") || change.startsWith("-") ? (
              <ArrowDownRight aria-hidden="true" />
            ) : (
              <ArrowUpRight aria-hidden="true" />
            )}
            {change}
          </span>
        )}
        {detail && <span>{detail}</span>}
      </div>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="gd-metric"
        data-tone={tone}
        data-clickable="true"
        data-gd-enter
      >
        {inner}
      </button>
    );
  }

  return (
    <article className="gd-metric" data-tone={tone} data-gd-enter>
      {inner}
    </article>
  );
}

export function GlassyStatusBadge({
  label,
  state = "ink",
}: {
  label: string;
  state?: GlassyChartTone;
}) {
  return (
    <span className="gd-status" data-state={state}>
      {label}
    </span>
  );
}

export function GlassyDialog({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const label = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
      dialog.querySelector("input")?.focus();
    }
  }, []);
  return (
    <dialog
      className="gd-dialog"
      ref={ref}
      aria-labelledby={label}
      onClose={close}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      <section className="gd-dialog-inner">
        <header>
          <h2 id={label}>{title}</h2>
          <button
            type="button"
            className="gd-icon-button"
            aria-label="Закрыть окно"
            onClick={() => ref.current?.close()}
          >
            <X aria-hidden="true" />
          </button>
        </header>
        {children}
      </section>
    </dialog>
  );
}

export interface GlassyViewDef<T extends string = string> {
  id: T;
  label: string;
  short: string;
  description: string;
  prompt: string;
  icon: LucideIcon;
}

export function GlassyDock<T extends string>({
  views,
  active,
  side = false,
  select,
}: {
  views: readonly GlassyViewDef<T>[];
  active: T;
  side?: boolean;
  select: (view: T) => void;
}) {
  const nav = useRef<HTMLElement>(null);
  const marker = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const container = nav.current;
    const indicator = marker.current;
    if (!container || !indicator) return;
    const adjust = () => {
      const current = container.querySelector<HTMLElement>('[aria-current="page"]');
      if (!current) return;
      indicator.style.width = `${current.offsetWidth}px`;
      indicator.style.height = `${current.offsetHeight}px`;
      indicator.style.transform = `translate(${current.offsetLeft}px, ${current.offsetTop}px)`;
      indicator.dataset.ready = "true";
    };
    const observer = new ResizeObserver(adjust);
    observer.observe(container);
    container.querySelectorAll("button").forEach((btn) => observer.observe(btn));
    adjust();
    return () => observer.disconnect();
  }, [active, views]);

  const onSelect = (event: MouseEvent<HTMLButtonElement>, id: T) => {
    event.preventDefault();
    select(id);
  };

  return (
    <nav
      ref={nav}
      className={side ? "gd-dock gd-dock-side" : "gd-dock gd-dock-bottom"}
      aria-label={side ? "Навигация по разделам отчётов" : "Разделы отчётов"}
    >
      <span ref={marker} className="gd-dock-indicator" aria-hidden="true" />
      {views.map(({ id, label, short, icon: Icon }) => (
        <button
          type="button"
          key={id}
          aria-label={label}
          aria-current={active === id ? "page" : undefined}
          onClick={(event) => onSelect(event, id)}
        >
          <Icon aria-hidden="true" />
          {!side && <span className="gd-dock-short">{short}</span>}
          {side && <span className="gd-dock-tip">{label}</span>}
        </button>
      ))}
    </nav>
  );
}

export function GlassyQuickSearch<T extends string>({
  workspaceName,
  views,
  select,
  close,
  extraActions = [],
}: {
  workspaceName: string;
  views: readonly GlassyViewDef<T>[];
  select: (view: T) => void;
  close: () => void;
  extraActions?: {
    id: string;
    title: string;
    subtitle: string;
    icon: LucideIcon;
    onSelect: () => void;
  }[];
}) {
  const [query, setQuery] = useState("");
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const matchingViews = views.filter((view) =>
    terms.every((term) =>
      `${view.label} ${view.description} ${view.prompt}`.toLowerCase().includes(term)
    )
  );
  const matchingExtras = extraActions.filter((act) =>
    terms.every((term) => `${act.title} ${act.subtitle}`.toLowerCase().includes(term))
  );

  return (
    <GlassyDialog title={`Быстрый переход · ${workspaceName}`} close={close}>
      <label className="gd-search gd-command-input">
        <Search aria-hidden="true" />
        <input
          type="search"
          aria-label="Поиск раздела или отчёта"
          placeholder="Найти раздел, реестр или выгрузку..."
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <div className="gd-quick-list">
        {matchingViews.map(({ label, id, description, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              close();
              select(id);
            }}
          >
            <Icon aria-hidden="true" />
            <div>
              <strong>{label}</strong>
              <small>{description}</small>
            </div>
            <ChevronRight aria-hidden="true" />
          </button>
        ))}
        {matchingExtras.map((act) => {
          const Icon = act.icon;
          return (
            <button
              key={act.id}
              type="button"
              onClick={() => {
                close();
                act.onSelect();
              }}
            >
              <Icon aria-hidden="true" />
              <div>
                <strong>{act.title}</strong>
                <small>{act.subtitle}</small>
              </div>
              <ChevronRight aria-hidden="true" />
            </button>
          );
        })}
        {matchingViews.length === 0 && matchingExtras.length === 0 && (
          <p className="gd-empty" role="status">
            Подходящие разделы не найдены.
          </p>
        )}
      </div>
    </GlassyDialog>
  );
}

