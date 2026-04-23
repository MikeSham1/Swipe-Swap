import { useState, useRef, useEffect } from "react";

const DAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function getDaysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}

function getFirstDayOfMonth(year, month) {
  return new Date(year, month, 1).getDay();
}

function toIsoLocalDate(d) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function DatePicker({ value, onChange, placeholder = "Select a date", required, invalid, minDate, isDateDisabled }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  const today = new Date();
  const minIso = minDate ?? toIsoLocalDate(today);
  const selected = value ? new Date(value + "T00:00:00") : null;
  const [viewYear, setViewYear] = useState(selected?.getFullYear() || today.getFullYear());
  const [viewMonth, setViewMonth] = useState(selected?.getMonth() ?? today.getMonth());

  useEffect(() => {
    const handleClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const daysInMonth = getDaysInMonth(viewYear, viewMonth);
  const firstDay = getFirstDayOfMonth(viewYear, viewMonth);

  const prevMonth = () => {
    if (viewMonth === 0) { setViewMonth(11); setViewYear(viewYear - 1); }
    else setViewMonth(viewMonth - 1);
  };

  const nextMonth = () => {
    if (viewMonth === 11) { setViewMonth(0); setViewYear(viewYear + 1); }
    else setViewMonth(viewMonth + 1);
  };

  const selectDay = (day) => {
    const m = String(viewMonth + 1).padStart(2, "0");
    const d = String(day).padStart(2, "0");
    const iso = `${viewYear}-${m}-${d}`;
    if (minIso && iso < minIso) return;
    if (isDateDisabled?.(iso)) return;
    onChange(iso);
    setOpen(false);
  };

  const isSelected = (day) => {
    if (!selected) return false;
    return selected.getFullYear() === viewYear && selected.getMonth() === viewMonth && selected.getDate() === day;
  };

  const isToday = (day) => {
    return today.getFullYear() === viewYear && today.getMonth() === viewMonth && today.getDate() === day;
  };

  const displayValue = selected
    ? `${MONTHS[selected.getMonth()]} ${selected.getDate()}, ${selected.getFullYear()}`
    : "";

  const isDisabled = (day) => {
    if (!minIso) return false;
    const m = String(viewMonth + 1).padStart(2, "0");
    const d = String(day).padStart(2, "0");
    const iso = `${viewYear}-${m}-${d}`;
    return iso < minIso || !!isDateDisabled?.(iso);
  };

  const disablePrevMonthNav = () => {
    if (!minIso) return false;
    const firstOfView = new Date(viewYear, viewMonth, 1);
    const firstIso = toIsoLocalDate(firstOfView);
    return firstIso <= minIso;
  };

  return (
    <div className="custom-picker" ref={ref}>
      <div
        className={`custom-picker-input ${!value ? "placeholder" : ""} ${invalid ? "invalid" : ""}`}
        onClick={() => setOpen(!open)}
      >
        <span>{displayValue || placeholder}</span>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" opacity="0.5">
          <path d="M4.5 1a.5.5 0 0 1 .5.5V2h6v-.5a.5.5 0 0 1 1 0V2h1a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h1v-.5a.5.5 0 0 1 .5-.5zM3 3a1 1 0 0 0-1 1v1h12V4a1 1 0 0 0-1-1H3zm-1 3v7a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V6H2z"/>
        </svg>
      </div>
      {required && <input type="text" required value={value || ""} readOnly tabIndex={-1} style={{ position: "absolute", opacity: 0, height: 0, width: 0, pointerEvents: "none" }} />}

      {open && (
        <div className="datepicker-dropdown">
          <div className="datepicker-header">
            <button type="button" onClick={prevMonth} disabled={disablePrevMonthNav()}>&lsaquo;</button>
            <span>{MONTHS[viewMonth]} {viewYear}</span>
            <button type="button" onClick={nextMonth}>&rsaquo;</button>
          </div>
          <div className="datepicker-days-header">
            {DAYS.map((d) => <span key={d}>{d}</span>)}
          </div>
          <div className="datepicker-grid">
            {Array.from({ length: firstDay }).map((_, i) => <span key={`e${i}`} />)}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const day = i + 1;
              return (
                <button
                  key={day}
                  type="button"
                  disabled={isDisabled(day)}
                  className={`datepicker-day${isSelected(day) ? " selected" : ""}${isToday(day) ? " today" : ""}`}
                  onClick={() => selectDay(day)}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
