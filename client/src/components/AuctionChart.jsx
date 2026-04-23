import { useState, useEffect, useRef } from "react";

const BID_STEPS = [
  { time: 0, price: 0.0 },
  { time: 1, price: 1.5 },
  { time: 2, price: 3.0 },
  { time: 3, price: 3.5 },
  { time: 4, price: 5.0 },
  { time: 5, price: 5.5 },
  { time: 6, price: 6.5 },
  { time: 7, price: 7.0 },
  { time: 8, price: 7.5 },
  { time: 9, price: 8.5 },
  { time: 10, price: 9.0 },
  { time: 11, price: 9.5 },
  { time: 12, price: 10.0 },
  { time: 13, price: 11.0 },
  { time: 14, price: 11.5 },
];

const W = 360;
const H = 140;
const PAD_X = 40;
const PAD_Y = 20;
const MIN_PRICE = 0;
const MAX_PRICE = 12;

function toSvg(step) {
  const x = PAD_X + (step.time / 14) * (W - PAD_X * 2);
  const y =
    H -
    PAD_Y -
    ((step.price - MIN_PRICE) / (MAX_PRICE - MIN_PRICE)) * (H - PAD_Y * 2);
  return { x, y, price: step.price };
}

export default function AuctionChart() {
  const [visibleCount, setVisibleCount] = useState(1);
  const intervalRef = useRef(null);
  const timeoutRef = useRef(null);

  useEffect(() => {
    const runCycle = (initialDelayMs) => {
      // Clear anything existing before starting a new cycle
      if (intervalRef.current) clearInterval(intervalRef.current);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);

      timeoutRef.current = setTimeout(() => {
        let step = 1;
        setVisibleCount(step);

        intervalRef.current = setInterval(() => {
          step += 1;
          if (step > BID_STEPS.length) {
            clearInterval(intervalRef.current);
            intervalRef.current = null;
            // pause at the top, then restart a fresh cycle
            runCycle(1200);
            return;
          }
          setVisibleCount(step);
        }, 400);
      }, initialDelayMs);
    };

    // Start the first cycle with a slight delay after page load
    runCycle(500);

    return () => {
      clearInterval(intervalRef.current);
      clearTimeout(timeoutRef.current);
    };
  }, []);

  const points = BID_STEPS.slice(0, visibleCount).map((s) => toSvg(s));
  const pathD = points
    .map((p, i) => {
      if (i === 0) return `M ${p.x} ${p.y}`;
      const prev = points[i - 1];
      return `L ${prev.x} ${prev.y} L ${prev.x} ${p.y} L ${p.x} ${p.y}`;
    })
    .join(" ");

  const fillD = pathD + ` L ${points[points.length - 1].x} ${H - PAD_Y} L ${points[0].x} ${H - PAD_Y} Z`;

  const last = points[points.length - 1];

  return (
    <div className="auction-chart-wrapper">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="auction-chart"
        preserveAspectRatio="xMidYMid meet"
        style={{ overflow: "visible" }}
      >
        <defs>
          <linearGradient id="lineGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#2774AE" />
            <stop offset="100%" stopColor="#FFD100" />
          </linearGradient>
          <linearGradient id="fillGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(39,116,174,0.25)" />
            <stop offset="100%" stopColor="rgba(39,116,174,0)" />
          </linearGradient>
          <filter id="glow">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Grid lines */}
        {[3, 6, 9, 12].map((p) => {
          const y =
            H -
            PAD_Y -
            ((p - MIN_PRICE) / (MAX_PRICE - MIN_PRICE)) * (H - PAD_Y * 2);
          return (
            <g key={p}>
              <line
                x1={PAD_X}
                y1={y}
                x2={W - PAD_X}
                y2={y}
                stroke="rgba(39,116,174,0.12)"
                strokeDasharray="4 4"
              />
              <text
                x={PAD_X - 6}
                y={y + 3}
                textAnchor="end"
                fill="rgba(138,155,184,0.6)"
                fontSize="9"
                fontFamily="'JetBrains Mono', monospace"
              >
                ${p}
              </text>
            </g>
          );
        })}

        {/* X-axis labels */}
        <text x={PAD_X} y={H - 4} fill="rgba(138,155,184,0.5)" fontSize="8" fontFamily="'JetBrains Mono', monospace" textAnchor="middle">0m</text>
        <text x={W / 2} y={H - 4} fill="rgba(138,155,184,0.5)" fontSize="8" fontFamily="'JetBrains Mono', monospace" textAnchor="middle">time</text>
        <text x={W - PAD_X} y={H - 4} fill="rgba(138,155,184,0.5)" fontSize="8" fontFamily="'JetBrains Mono', monospace" textAnchor="middle">now</text>

        {/* Fill area */}
        <path d={fillD} fill="url(#fillGrad)" />

        {/* Main line */}
        <path
          d={pathD}
          fill="none"
          stroke="url(#lineGrad)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          filter="url(#glow)"
        />

        {/* Bid dots */}
        {points.map((p, i) => {
          const prev = i > 0 ? points[i - 1] : null;
          const isJump = prev && p.price > prev.price;
          return (
            <circle
              key={i}
              cx={p.x}
              cy={p.y}
              r={i === points.length - 1 ? 4.5 : isJump ? 3 : 0}
              fill={i === points.length - 1 ? "#FFD100" : "#4da8e8"}
              opacity={i === points.length - 1 ? 1 : 0.7}
              filter={i === points.length - 1 ? "url(#glow)" : undefined}
            />
          );
        })}

        {/* Pulse ring on latest point */}
        <circle
          cx={last.x}
          cy={last.y}
          r="8"
          fill="none"
          stroke="#FFD100"
          strokeWidth="1.5"
          opacity="0.5"
          className="pulse-ring"
        />

        {/* Current price label */}
        {/*
          Clamp the label so it doesn't get cut off near the "now" edge.
        */}
        {(() => {
          const LABEL_WIDTH = 60;
          const GAP = 12; // horizontal distance from the dot

          // Let the tag position purely relative to the dot,
          // without forcing it to fit inside a bounding box.
          const labelX = last.x + GAP;
          const labelY = last.y - 12;

          return (
            <>
              <rect
                x={labelX}
                y={labelY}
                width={LABEL_WIDTH}
                height="20"
                rx="4"
                fill="rgba(255,209,0,0.15)"
                stroke="rgba(255,209,0,0.4)"
                strokeWidth="1"
              />
              <text
                x={labelX + LABEL_WIDTH / 2}
                y={last.y + 2}
                textAnchor="middle"
                fill="#FFD100"
                fontSize="11"
                fontWeight="700"
                fontFamily="'JetBrains Mono', monospace"
              >
                ${last.price.toFixed(2)}
              </text>
            </>
          );
        })()}

      </svg>
    </div>
  );
}
