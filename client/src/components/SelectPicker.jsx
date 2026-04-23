import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

export default function SelectPicker({
  value,
  onChange,
  options,
  placeholder = "Select an option",
  required,
  invalid,
}) {
  const [open, setOpen] = useState(false);
  const [dropdownPos, setDropdownPos] = useState(null);
  const [text, setText] = useState("");
  const [typed, setTyped] = useState(false);
  const ref = useRef(null);
  const dropdownRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const handleClick = (e) => {
      const target = e.target;
      const clickedTrigger = ref.current && ref.current.contains(target);
      const clickedDropdown = dropdownRef.current && dropdownRef.current.contains(target);
      if (!clickedTrigger && !clickedDropdown) setOpen(false);
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const selectedLabel = useMemo(() => {
    const found = options?.find((o) => o.value === value);
    return found?.label ?? "";
  }, [options, value]);

  useEffect(() => {
    if (typed) return;
    setText(selectedLabel || "");
  }, [selectedLabel, typed]);

  const handlePick = (val) => {
    onChange?.(val);
    setOpen(false);
    setTyped(false);
  };

  const isPlaceholder = !value;

  const matchesWordPrefix = (label, query) => {
    const q = String(query || "").trim().toLowerCase();
    if (!q) return true;
    const words = String(label || "")
      .toLowerCase()
      .split(/[\s-/]+/)
      .filter(Boolean);
    const first = words[0];
    if (!first) return false;
    return first.startsWith(q);
  };

  const filteredOptions = useMemo(() => {
    const q = typed ? String(text || "").trim().toLowerCase() : "";
    if (!q) return options || [];
    return (options || []).filter((o) => matchesWordPrefix(o?.label, q));
  }, [options, text, typed]);

  const computeDropdownPos = () => {
    if (!ref.current) return;
    const trigger = ref.current.querySelector(".custom-picker-input");
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const maxDropdown = 260;
    const approxRow = 44;
    const approxDropdownHeight = Math.min(maxDropdown, (options?.length || 0) * approxRow + 12);

    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const maxHeight = Math.max(140, Math.min(maxDropdown, Math.max(80, spaceBelow)));

    setDropdownPos({
      openUp: false,
      left: Math.max(8, rect.left),
      width: Math.min(rect.width, window.innerWidth - 16),
      top: rect.bottom + 6,
      bottom: undefined,
      maxHeight,
    });
  };

  useEffect(() => {
    if (!open) {
      setDropdownPos(null);
      return;
    }

    computeDropdownPos();

    const onResize = () => computeDropdownPos();
    const onScroll = () => computeDropdownPos();
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, options?.length]);

  return (
    <div className="custom-picker" ref={ref}>
      <div
        className={`custom-picker-input ${isPlaceholder ? "placeholder" : ""} ${invalid ? "invalid" : ""}`}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <input
          ref={inputRef}
          className="custom-picker-text"
          value={text}
          placeholder={placeholder}
          onChange={(e) => {
            const next = e.target.value;
            setText(next);
            setTyped(true);
            if (!open) {
              setOpen(true);
              computeDropdownPos();
            }
            if (next === "") onChange?.("");
          }}
          onFocus={() => {
            // If this is a template/default value (not user-typed), clear/select it for easy overwrite.
            if (!typed) {
              if (!value && selectedLabel && text === selectedLabel) {
                setText("");
                setTyped(true);
              } else if (value && text === selectedLabel) {
                queueMicrotask(() => inputRef.current?.select?.());
              }
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
              setTyped(false);
              setText(selectedLabel || "");
              inputRef.current?.blur?.();
            } else if (e.key === "Enter") {
              e.preventDefault();
              const first = filteredOptions?.find((o) => !o.disabled);
              if (open && first) handlePick(first.value);
            } else if (e.key === "ArrowDown") {
              if (!open) {
                setOpen(true);
                computeDropdownPos();
              }
            }
          }}
          onBlur={() => {
            // Assume users will type: on blur, auto-pick the best match (prefix first, then contains).
            if (!typed) return;
            const q = String(text || "").trim().toLowerCase();
            if (!q) {
              setTyped(false);
              setText(selectedLabel || "");
              return;
            }

            const all = (options || []).filter((o) => !o?.disabled);
            const exact = all.find((o) => String(o?.label || "").toLowerCase() === q);
            const prefix = all.find((o) => String(o?.label || "").toLowerCase().startsWith(q));
            const contains = all.find((o) => String(o?.label || "").toLowerCase().includes(q));
            const best = exact || prefix || contains || null;
            if (best) {
              handlePick(best.value);
              return;
            }
            setTyped(false);
            setText(selectedLabel || "");
          }}
        />
        <button
          type="button"
          className="custom-picker-toggle"
          aria-label="Open dropdown"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setTyped(false);
            setText(selectedLabel || "");
            setOpen((o) => {
              const next = !o;
              if (next) computeDropdownPos();
              return next;
            });
            inputRef.current?.focus?.();
          }}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" opacity="0.6" aria-hidden="true">
            <path d="M4.2 6.1a.75.75 0 0 1 1.06.08L8 9.1l2.74-2.92a.75.75 0 1 1 1.14.98l-3.3 3.52a.9.9 0 0 1-1.3 0l-3.3-3.52a.75.75 0 0 1 .22-1.07Z" />
          </svg>
        </button>
      </div>

      {required && (
        <input
          type="text"
          required
          value={value || ""}
          readOnly
          tabIndex={-1}
          style={{ position: "absolute", opacity: 0, height: 0, width: 0, pointerEvents: "none" }}
        />
      )}

      {open && dropdownPos && createPortal(
        <div
          className="selectpicker-dropdown"
          role="listbox"
          ref={dropdownRef}
          style={{
            position: "fixed",
            left: dropdownPos.left,
            width: dropdownPos.width,
            top: dropdownPos.top,
            bottom: dropdownPos.bottom,
            maxHeight: dropdownPos.maxHeight,
            zIndex: 10050,
          }}
        >
          {(filteredOptions || [])?.map((o) => (
            <button
              key={o.value}
              type="button"
              className={`selectpicker-option${o.value === value ? " selected" : ""}${o.disabled ? " disabled" : ""}`}
              disabled={!!o.disabled}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                if (o.disabled) return;
                handlePick(o.value);
              }}
            >
              {o.label}
            </button>
          ))}
        </div>,
        document.body
      )}
    </div>
  );
}

