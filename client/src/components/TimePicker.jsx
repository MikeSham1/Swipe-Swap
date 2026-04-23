import { useState, useRef, useEffect } from "react";
import { formatTime12 } from "../utils/time";

const HOURS_12 = Array.from({ length: 12 }, (_, i) => i + 1);
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);

function parse24(value) {
  if (!value) return { hour: 12, minute: 0, period: "AM" };
  const [h, m] = value.split(":").map(Number);
  const period = h >= 12 ? "PM" : "AM";
  const hour = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return { hour, minute: m, period };
}

function to24(hour, minute, period) {
  let h = hour;
  if (period === "AM" && h === 12) h = 0;
  else if (period === "PM" && h !== 12) h += 12;
  return `${String(h).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function timeToMinutes(value) {
  if (!value) return null;
  const [h, m] = String(value).split(":").map(Number);
  if ([h, m].some((n) => Number.isNaN(n))) return null;
  return h * 60 + m;
}

function clampToMinTime(value, minTime) {
  const v = timeToMinutes(value);
  const min = timeToMinutes(minTime);
  if (v == null || min == null) return value;
  return v < min ? minTime : value;
}

function clampToMaxTime(value, maxTime) {
  const v = timeToMinutes(value);
  const max = timeToMinutes(maxTime);
  if (v == null || max == null) return value;
  return v > max ? maxTime : value;
}

function clampToRange(value, minTime, maxTime) {
  let out = value;
  if (minTime) out = clampToMinTime(out, minTime);
  if (maxTime) out = clampToMaxTime(out, maxTime);
  return out;
}

function ScrollColumn({ items, value, onChange, formatFn }) {
  const colRef = useRef(null);
  const itemHeight = 40;

  useEffect(() => {
    const idx = items.indexOf(value);
    if (idx >= 0 && colRef.current) {
      colRef.current.scrollTop = idx * itemHeight;
    }
  }, [value, items]);

  const handleScroll = () => {
    if (!colRef.current) return;
    const idx = Math.round(colRef.current.scrollTop / itemHeight);
    const clamped = Math.max(0, Math.min(idx, items.length - 1));
    if (items[clamped] !== value) onChange(items[clamped]);
  };

  return (
    <div className="timepicker-col" ref={colRef} onScroll={handleScroll}>
      <div style={{ height: itemHeight * 2 }} />
      {items.map((item) => (
        <div
          key={item}
          className={`timepicker-item${item === value ? " selected" : ""}`}
          onClick={() => onChange(item)}
        >
          {formatFn ? formatFn(item) : item}
        </div>
      ))}
      <div style={{ height: itemHeight * 2 }} />
    </div>
  );
}

export default function TimePicker({
  value,
  onChange,
  placeholder = "Select time",
  required,
  invalid,
  minTime = "07:00",
  maxTime,
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const parsed = parse24(value);
  const [hour, setHour] = useState(parsed.hour);
  const [minute, setMinute] = useState(parsed.minute);
  const [period, setPeriod] = useState(parsed.period);

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  useEffect(() => {
    if (value) {
      const p = parse24(value);
      setHour(p.hour);
      setMinute(p.minute);
      setPeriod(p.period);
    }
  }, [value]);

  useEffect(() => {
    const handleClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const apply = (h, m, p) => {
    const next = to24(h, m, p);
    const clamped = clampToRange(next, minTime, maxTime);

    // Keep the internal wheels and the visible value in sync with the
    // clamped time, so users can never "land" on a time outside the
    // allowed [minTime, maxTime] even momentarily (e.g., 9:50 PM when
    // a hall closes at 9:00 PM).
    const parsed = parse24(clamped);
    setHour(parsed.hour);
    setMinute(parsed.minute);
    setPeriod(parsed.period);

    onChange(clamped);
  };

  const handleHour = (h) => { setHour(h); apply(h, minute, period); };
  const handleMinute = (m) => { setMinute(m); apply(hour, m, period); };
  const handlePeriod = (p) => { setPeriod(p); apply(hour, minute, p); };

  const displayValue = value ? formatTime12(value) : "";

  return (
    <div className="custom-picker" ref={ref}>
      <div
        className={`custom-picker-input ${!value ? "placeholder" : ""} ${invalid ? "invalid" : ""} ${disabled ? "disabled" : ""}`}
        aria-disabled={disabled}
        onClick={() => {
          if (disabled) return;
          setOpen(!open);
        }}
      >
        <span>{displayValue || placeholder}</span>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" opacity="0.5">
          <path d="M8 3.5a.5.5 0 0 0-1 0V8a.5.5 0 0 0 .252.434l3.5 2a.5.5 0 1 0 .496-.868L8 7.71V3.5z"/>
          <path d="M8 16A8 8 0 1 0 8 0a8 8 0 0 0 0 16zm7-8A7 7 0 1 1 1 8a7 7 0 0 1 14 0z"/>
        </svg>
      </div>
      {required && !disabled && (
        <input
          type="text"
          required
          value={value || ""}
          readOnly
          tabIndex={-1}
          style={{ position: "absolute", opacity: 0, height: 0, width: 0, pointerEvents: "none" }}
        />
      )}

      {open && !disabled && (
        <div className="timepicker-dropdown">
          <div className="timepicker-wheels">
            <ScrollColumn
              items={HOURS_12}
              value={hour}
              onChange={handleHour}
              formatFn={(h) => String(h)}
            />
            <div className="timepicker-separator">:</div>
            <ScrollColumn
              items={MINUTES}
              value={minute}
              onChange={handleMinute}
              formatFn={(m) => String(m).padStart(2, "0")}
            />
            <ScrollColumn
              items={["AM", "PM"]}
              value={period}
              onChange={handlePeriod}
            />
          </div>
        </div>
      )}
    </div>
  );
}
