import React from "react";

function baseProps(props) {
  const { className, ...rest } = props || {};
  return {
    viewBox: "0 0 24 24",
    width: "1em",
    height: "1em",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    className,
    "aria-hidden": true,
    focusable: false,
    ...rest,
  };
}

export function IconPin(props) {
  return (
    <svg {...baseProps(props)} fill="currentColor" stroke="none">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 21s7-4.4 7-11a7 7 0 1 0-14 0c0 6.6 7 11 7 11Zm0-8.8a2.2 2.2 0 1 1 0-4.4 2.2 2.2 0 0 1 0 4.4Z"
      />
    </svg>
  );
}

export function IconClock(props) {
  return (
    <svg {...baseProps(props)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

export function IconCalendar(props) {
  return (
    <svg {...baseProps(props)}>
      <path d="M8 3v3M16 3v3" />
      <path d="M4.5 8.2h15" />
      <rect x="5" y="6" width="14" height="15" rx="2" />
    </svg>
  );
}

export function IconNote(props) {
  return (
    <svg {...baseProps(props)}>
      <path d="M7 3h7l3 3v15a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" />
      <path d="M14 3v3a2 2 0 0 0 2 2h3" />
      <path d="M8 12h8" />
      <path d="M8 16h6" />
    </svg>
  );
}

// Same “cash” outline used in the payment chip (card + coin).
export function IconCash(props) {
  return (
    <svg {...baseProps(props)}>
      <rect x="2.2" y="5" width="19.6" height="14" rx="2" fill="var(--money-fill-soft)" />
      <circle cx="12" cy="12" r="3.3" fill="var(--money-fill)" />
      <path d="M12 9.7v-.9m0 6.4v.9M9.7 12h-.9m6.4 0h-.9" strokeWidth={1.4} />
    </svg>
  );
}

export function IconCoin(props) {
  return (
    <svg {...baseProps(props)}>
      <circle cx="12" cy="12" r="9" fill="var(--money-fill-soft)" />
      <path d="M14.7 9.6c0-1.1-1-2-2.3-2h-.9c-1.1 0-2 .8-2 1.8 0 .8.5 1.5 1.3 1.8l3 1.1c.8.3 1.3 1 1.3 1.8 0 1-1 1.8-2.2 1.8h-1c-1.3 0-2.3-.9-2.3-2" strokeWidth={1.4} />
      <path d="M12 6.8v10.4" strokeWidth={1.4} />
    </svg>
  );
}

export function IconSwipe(props) {
  return (
    <svg {...baseProps(props)}>
      <rect x="3" y="6" width="18" height="12" rx="2.5" />
      <path d="M3 10h18" />
      <path d="M8.5 14.5h3" />
      <path d="M14 14.5h1.5" />
    </svg>
  );
}


