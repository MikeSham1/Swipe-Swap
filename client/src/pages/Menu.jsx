import { useState, useEffect } from "react";
import { api } from "../api";

function MealColumn({ stationGroups }) {
  if (!stationGroups || stationGroups.length === 0) return <span className="menu-no-service">No service</span>;

  return (
    <div className="menu-meal-stations">
      {stationGroups.map((group, i) => (
        <div key={i} className="menu-meal-station">
          <h5 className="menu-station-header">{group.station}</h5>
          <ul className="menu-item-list">
            {group.items.map((item, j) => (
              <li key={j}>{item}</li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function MealTable({ meals }) {
  const isAllDayLunchOnly =
    !!(meals?.lunch && meals.lunch.length > 0) &&
    !(meals?.breakfast && meals.breakfast.length > 0) &&
    !(meals?.dinner && meals.dinner.length > 0) &&
    !(meals?.extendedDinner && meals.extendedDinner.length > 0);

  const periods = [
    { key: "breakfast", label: "Breakfast" },
    { key: "lunch", label: isAllDayLunchOnly ? "All-Day" : "Lunch" },
    { key: "dinner", label: "Dinner" },
    { key: "extendedDinner", label: "Extended Dinner" },
  ];
  const activePeriods = periods.filter(
    (p) => meals[p.key] && meals[p.key].length > 0
  );

  if (activePeriods.length === 0) return null;

  return (
    <table className="menu-table">
      <thead>
        <tr>
          {activePeriods.map((p) => (
            <th key={p.key}>{p.label}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        <tr>
          {activePeriods.map((p) => (
            <td key={p.key}>
              <MealColumn stationGroups={meals[p.key]} />
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  );
}

function SectionList({ sections }) {
  if (!sections || sections.length === 0) return null;

  return (
    <div className="menu-sections">
      {sections.map((sec, i) => (
        <div key={i} className="menu-section">
          <h4 className="menu-section-title">{sec.name}</h4>
          <ul className="menu-item-list">
            {sec.items.map((item, j) => (
              <li key={j}>{item}</li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function AllDayTable({ sections }) {
  if (!sections || sections.length === 0) return null;

  return (
    <table className="menu-table">
      <thead>
        <tr>
          <th>All-Day</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>
            <SectionList sections={sections} />
          </td>
        </tr>
      </tbody>
    </table>
  );
}

function HallAccordion({ location }) {
  const [open, setOpen] = useState(false);
  const hasMeals = location.meals && Object.values(location.meals).some(
    (arr) => Array.isArray(arr) && arr.length > 0 && arr.some((g) => g.items?.length > 0)
  );
  const hasSections = location.sections && location.sections.length > 0;
  const hasData = hasMeals || hasSections;

  return (
    <div className={`menu-accordion ${open ? "menu-accordion--open" : ""}`}>
      <button
        type="button"
        className="menu-accordion-header"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span className="menu-accordion-name">{location.name}</span>
        <span className="menu-accordion-meta">
          {!hasData && <span className="menu-accordion-badge menu-accordion-badge--closed">No menu today</span>}
        </span>
        <span className={`menu-accordion-arrow ${open ? "menu-accordion-arrow--open" : ""}`}>
          ▾
        </span>
      </button>

      {open && (
        <div className="menu-accordion-body">
          {!hasData ? (
            <p className="menu-accordion-empty">
              No menu data available.{" "}
              <a href={location.url} target="_blank" rel="noopener noreferrer">
                View on UCLA Dining →
              </a>
            </p>
          ) : (
            <>
              {hasMeals ? (
                <MealTable meals={location.meals} />
              ) : (
                hasSections && <AllDayTable sections={location.sections} />
              )}
              <div className="menu-accordion-link">
                <a href={location.url} target="_blank" rel="noopener noreferrer">
                  View full menu on UCLA Dining →
                </a>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function Menu() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const localTodayLong = (() => {
    const d = new Date();
    const month = d.toLocaleString(undefined, { month: "long" });
    const day = d.getDate();
    const year = d.getFullYear();
    return `${month} ${day}, ${year}`;
  })();

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await api("/menus");
        setData(res);
      } catch (err) {
        setError(err.message);
        setData(null);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) {
    return (
      <div className="container" style={{ padding: "2rem", textAlign: "center" }}>
        <p>Loading today&apos;s menus…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container" style={{ padding: "2rem" }}>
        <div className="empty-state">
          <h3>Could not load menus</h3>
          <p>{error}</p>
          <p style={{ fontSize: "0.9rem", color: "var(--text-muted)", marginTop: "0.5rem" }}>
            Menus are fetched from UCLA Dining and updated daily.
          </p>
        </div>
      </div>
    );
  }

  const locations = data?.locations || [];

  return (
    <div className="container">
      <div style={{ marginBottom: "1.5rem" }}>
        <h1>UCLA Dining Menus</h1>
        {data?.date && (
          <p style={{ color: "var(--text-muted)", fontSize: "0.95rem" }}>
            UCLA Dining Menu For {data?.date || localTodayLong}
          </p>
        )}
      </div>

      <div className="menu-hall-list">
        {locations.map((loc) => (
          <HallAccordion key={loc.name} location={loc} />
        ))}
      </div>
    </div>
  );
}
