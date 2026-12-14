import { useEffect, useMemo, useRef, useState } from "react";
import type { Patient, Sex } from "../lib/api";
import { deletePatient, listPatients, listPatientsPage, searchPatients } from "../lib/api";
import { displayAge, displayDob, fullName } from "../lib/patientView";

const PAGE_SIZE = 200;
// Must match SEARCH_LIMIT in src-tauri/src/patient.rs; each search page carries one extra row when more exist.
const SEARCH_LIMIT = 100;

type Props = {
  onRegister: () => void;
  onEdit: (patient: Patient) => void;
};

export function SearchScreen({ onRegister, onEdit }: Props) {
  const [allPatients, setAllPatients] = useState<Patient[]>([]);
  const [total, setTotal] = useState(0);
  const [loadedCount, setLoadedCount] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [searchResults, setSearchResults] = useState<Patient[] | null>(null);
  const [searchHasMore, setSearchHasMore] = useState(false);
  const searchQueryRef = useRef("");
  const [query, setQuery] = useState("");
  const [sexFilter, setSexFilter] = useState<"" | Sex>("");
  const [cityFilter, setCityFilter] = useState("");
  const [loadingAll, setLoadingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    listPatientsPage(0, PAGE_SIZE)
      .then(({ patients, total }) => {
        setAllPatients(patients);
        setTotal(total);
        setLoadedCount(patients.length);
      })
      .catch((e) => setError(String(e)));
  }, [reloadKey]);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      if (searchResults) {
        const q = searchQueryRef.current;
        const rows = await searchPatients(q, searchResults.length);
        if (q !== searchQueryRef.current) return; // query changed while loading; drop stale page
        setSearchResults((prev) => [...(prev ?? []), ...rows.slice(0, SEARCH_LIMIT)]);
        setSearchHasMore(rows.length > SEARCH_LIMIT);
        return;
      }
      const { patients } = await listPatientsPage(loadedCount, PAGE_SIZE);
      setAllPatients((prev) => [...prev, ...patients]);
      setLoadedCount((prev) => prev + patients.length);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoadingMore(false);
    }
  };

  // Infinite scroll: load the next page when the marker under the list comes into view.
  const sentinelRef = useRef<HTMLDivElement>(null);
  const canLoadMore = !loadingAll && (searchResults ? searchHasMore : loadedCount < total);
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !canLoadMore || loadingMore) return;
    const observer = new IntersectionObserver(
      (entries) => { if (entries[0].isIntersecting) loadMore(); },
      { rootMargin: "400px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [canLoadMore, loadingMore, loadedCount, searchResults?.length]);

  const loadAllPatients = async () => {
    if (loadingAll || loadedCount >= total) return;
    setLoadingAll(true);
    try {
      const patients = await listPatients();
      setAllPatients(patients);
      setTotal(patients.length);
      setLoadedCount(patients.length);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoadingAll(false);
    }
  };

  useEffect(() => {
    const q = query.trim();
    searchQueryRef.current = q;
    if (q === "") {
      setSearchResults(null);
      setSearchHasMore(false);
      return;
    }
    let active = true;
    const id = setTimeout(() => {
      searchPatients(q, 0)
        .then((rows) => {
          if (!active) return;
          setSearchResults(rows.slice(0, SEARCH_LIMIT));
          setSearchHasMore(rows.length > SEARCH_LIMIT);
        })
        .catch((e) => { if (active) setError(String(e)); });
    }, 200);
    return () => { active = false; clearTimeout(id); };
  }, [query]);

  useEffect(() => {
    if ((!sexFilter && !cityFilter) || loadedCount >= total) return;
    let active = true;
    setLoadingAll(true);
    listPatients()
      .then((patients) => {
        if (!active) return;
        setAllPatients(patients);
        setTotal(patients.length);
        setLoadedCount(patients.length);
      })
      .catch((e) => { if (active) setError(String(e)); })
      .finally(() => { if (active) setLoadingAll(false); });
    return () => { active = false; };
  }, [sexFilter, cityFilter, loadedCount, total]);

  const cities = useMemo(
    () => [...new Set(allPatients.map((p) => p.city).filter(Boolean) as string[])].sort(),
    [allPatients],
  );

  const displayed = (searchResults ?? allPatients).filter((p) => {
    if (sexFilter && p.sex !== sexFilter) return false;
    if (cityFilter && p.city !== cityFilter) return false;
    return true;
  });

  const remove = async (p: Patient) => {
    if (!window.confirm(`Delete ${fullName(p)} (card ${p.card_number})? This can be restored by an Admin.`)) return;
    try {
      await deletePatient(p.id);
      setReloadKey((k) => k + 1);
    } catch (e) {
      setError(String(e));
    }
  };

  return (
    <>
      <div className="toolbar">
        <select value={sexFilter} onChange={(e) => setSexFilter(e.target.value as "" | Sex)}>
          <option value="">All sexes</option>
          <option value="Male">Male</option>
          <option value="Female">Female</option>
        </select>
        <select value={cityFilter} onFocus={loadAllPatients} onChange={(e) => setCityFilter(e.target.value)}>
          <option value="">All cities</option>
          {cities.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <div style={{ flex: 1 }} />
        <button className="primary" onClick={onRegister}>
          + Register patient
        </button>
      </div>
      <div className="search">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name (First Father Grandfather), phone, or card number…"
          autoFocus
        />
      </div>

      {error && <div className="banner error">{error}</div>}

      <div className="patient-count muted" style={{ padding: "4px 0 8px", fontSize: 13 }}>
        {loadingAll
          ? "Loading all patients for filters…"
          : searchResults && searchHasMore
          ? `${displayed.length} results so far. Scroll down for more.`
          : searchResults
          ? `${displayed.length} result${displayed.length === 1 ? "" : "s"}`
          : displayed.length < total
          ? `${displayed.length} of ${total} patient${total === 1 ? "" : "s"} (${total - loadedCount} not loaded)`
          : `${total} patient${total === 1 ? "" : "s"}`}
      </div>

      {loadingAll ? (
        <div className="empty">Loading patients…</div>
      ) : displayed.length === 0 && total === 0 ? (
        <div className="empty">No patients registered yet. Register the first one.</div>
      ) : displayed.length === 0 ? (
        <div className="empty">No patients match the current filters.</div>
      ) : (
        displayed.map((p) => (
          <div className="result-row" key={p.id}>
            <span className="card-badge">{p.card_number}</span>
            <div>
              <div className="result-name">{fullName(p)}</div>
              <div className="result-meta">
                {p.sex} · {displayAge(p)} · {displayDob(p)} · {p.phone}
                {p.city ? ` · ${p.city}` : ""}
              </div>
            </div>
            <div className="result-actions">
              <button onClick={() => onEdit(p)}>Edit</button>
              <button className="danger" onClick={() => remove(p)}>
                Delete
              </button>
            </div>
          </div>
        ))
      )}

      {canLoadMore && (
        <div ref={sentinelRef} style={{ textAlign: "center", padding: "16px 0" }}>
          <button className="ghost" onClick={loadMore} disabled={loadingMore}>
            {loadingMore ? "Loading…" : searchResults ? "Load more results" : `Load more (${total - loadedCount} remaining)`}
          </button>
        </div>
      )}

      {!canLoadMore && !loadingAll && displayed.length > 0 && (
        <div className="muted" role="status" style={{ textAlign: "center", padding: "16px 0", fontSize: 13 }}>
          <strong>End of list</strong> · {displayed.length} {searchResults ? "result" : "patient"}
          {displayed.length === 1 ? "" : "s"}
          {searchResults && (
            <div>
              Not the right person? Add the father's and grandfather's name, or try a different spelling.
            </div>
          )}
        </div>
      )}
    </>
  );
}
