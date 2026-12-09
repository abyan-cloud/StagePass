"use client";

import { FormEvent, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Icon } from "@/components/icon";
import { getEvents, type ApiEvent } from "@/lib/api";
import { events as localEvents, getBundledEvents } from "@/lib/events";
import Link from "next/link";
import { useRouter } from "next/navigation";
import styles from "./global-search.module.css";

let eventCatalogRequest: Promise<ApiEvent[]> | null = null;
let eventCatalogOffline = false;

function loadEventCatalog() {
  if (!eventCatalogRequest) {
    eventCatalogRequest = getEvents({ limit: 100 })
      .then(({ events }) => {
        eventCatalogOffline = false;
        return events;
      })
      .catch(() => {
        eventCatalogOffline = true;
        const bundledEvents = getBundledEvents().filter(
          (event) => new Date(event.ends_at).getTime() >= Date.now(),
        );
        eventCatalogRequest = Promise.resolve(bundledEvents);
        return bundledEvents;
      });
  }
  return eventCatalogRequest;
}

function localArtistText(slug: string) {
  return localEvents.find((event) => event.slug === slug)?.artists ?? "";
}

function matchesEventSearch(event: ApiEvent, query: string) {
  const normalized = query.toLocaleLowerCase("id-ID");
  return `${event.title} ${event.description} ${event.category} ${event.venue} ${event.city} ${localArtistText(event.slug)}`
    .toLocaleLowerCase("id-ID")
    .includes(normalized);
}

function eventDate(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export function GlobalSearch({ mobile = false }: { mobile?: boolean }) {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputId = useId();
  const suggestionsId = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [catalog, setCatalog] = useState<ApiEvent[]>([]);
  const [suggestionState, setSuggestionState] = useState<{
    query: string;
    events: ApiEvent[];
  } | null>(null);
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(-1);
  const [loadingQuery, setLoadingQuery] = useState("");
  const [errorState, setErrorState] = useState<{ query: string; message: string } | null>(null);
  const [catalogError, setCatalogError] = useState("");

  useEffect(() => {
    if (!open || catalog.length > 0) {
      return;
    }

    let active = true;
    loadEventCatalog()
      .then((events) => {
        if (active) {
          setCatalog(events);
          setCatalogError(
            eventCatalogOffline
              ? "API katalog belum tersedia; menampilkan acara dari data lokal project."
              : "",
          );
        }
      })
      .catch(() => {
        if (active) {
          setCatalogError("Pencarian acara belum dapat dimuat.");
        }
      });

    return () => {
      active = false;
    };
  }, [catalog.length, open]);

  useEffect(() => {
    const search = query.trim();
    if (!open || search.length < 2) {
      return;
    }

    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setLoading(true);
      setLoadingQuery(search);
      try {
        const allEvents = await loadEventCatalog();
        const responseEvents = eventCatalogOffline
          ? allEvents.filter((event) => matchesEventSearch(event, search))
          : (await getEvents({ search, limit: 8 }, controller.signal)).events;
        if (controller.signal.aborted) {
          return;
        }

        const normalized = search.toLocaleLowerCase("id-ID");
        const artistMatches = allEvents.filter((event) =>
          localArtistText(event.slug).toLocaleLowerCase("id-ID").includes(normalized),
        );
        const combined = new Map<string, ApiEvent>();
        for (const event of [...responseEvents, ...artistMatches]) {
          combined.set(event.slug, event);
        }
        setSuggestionState({ query: search, events: [...combined.values()].slice(0, 6) });
      } catch {
        if (!controller.signal.aborted) {
          setErrorState({ query: search, message: "Pencarian acara gagal. Coba lagi sebentar." });
          const allEvents = await loadEventCatalog();
          setSuggestionState({
            query: search,
            events: allEvents.filter((event) => matchesEventSearch(event, search)).slice(0, 6),
          });
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setLoadingQuery("");
        }
      }
    }, 280);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [open, query]);

  const suggestions = suggestionState?.query === query.trim()
    ? suggestionState.events
    : [];
  const error = errorState?.query === query.trim()
    ? errorState.message
    : query.trim().length >= 2 ? catalogError : "";
  const isLoading = loading && loadingQuery === query.trim();

  useEffect(() => {
    if (!open) {
      return;
    }

    function closeOnOutsidePointer(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Node) || !rootRef.current?.contains(target)) {
        setOpen(false);
        setActiveSuggestionIndex(-1);
      }
    }

    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePointer);
  }, [open]);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const search = query.trim();
    if (!search) {
      return;
    }
    setOpen(false);
    setActiveSuggestionIndex(-1);
    router.push(`/explore?q=${encodeURIComponent(search)}`);
  }

  function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      setOpen(false);
      setActiveSuggestionIndex(-1);
      return;
    }

    if (event.key === "ArrowDown" && suggestions.length > 0) {
      event.preventDefault();
      setOpen(true);
      setActiveSuggestionIndex((index) => (index + 1) % suggestions.length);
    } else if (event.key === "ArrowUp" && suggestions.length > 0) {
      event.preventDefault();
      setOpen(true);
      setActiveSuggestionIndex((index) =>
        index <= 0 ? suggestions.length - 1 : index - 1,
      );
    } else if (event.key === "Enter" && suggestions[activeSuggestionIndex]) {
      event.preventDefault();
      setOpen(false);
      setActiveSuggestionIndex(-1);
      router.push(`/events/${suggestions[activeSuggestionIndex].slug}`);
    }
  }

  const searchForm = (
    <form aria-label="Pencarian konser" className={styles.form} onSubmit={submitSearch} role="search">
      <Icon name="search" />
      <label className={styles.visuallyHidden} htmlFor={inputId}>Cari konser, artis, genre, venue, atau kota</label>
      <input
        aria-activedescendant={
          open && suggestions[activeSuggestionIndex]
            ? `${suggestionsId}-${activeSuggestionIndex}`
            : undefined
        }
        aria-controls={suggestionsId}
        aria-expanded={open && query.trim().length >= 2}
        autoComplete="off"
        id={inputId}
        enterKeyHint="search"
        onChange={(event) => {
          setQuery(event.target.value);
          setActiveSuggestionIndex(-1);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={handleSearchKeyDown}
        placeholder={mobile ? "Cari konser atau artis..." : "Cari konser..."}
        role="combobox"
        type="text"
        value={query}
      />
      {query && (
        <button
          aria-label="Hapus pencarian"
          className={styles.clearButton}
          onClick={() => {
            setQuery("");
            setActiveSuggestionIndex(-1);
          }}
          type="button"
        >
          ×
        </button>
      )}
      {mobile && <kbd>⌘K</kbd>}
      <button aria-label="Cari" className={styles.submitButton} type="submit">
        <Icon name="search" />
      </button>
    </form>
  );

  const suggestionPanel = open && query.trim().length >= 2 && (
    <div className={styles.suggestions} id={suggestionsId} role="listbox">
      {isLoading && <p className={styles.searchMessage} role="status">Mencari acara...</p>}
      {!isLoading && error && <p className={styles.searchMessage} role="status">{error}</p>}
      {!isLoading && !error && suggestions.length === 0 && (
        <p className={styles.searchMessage} role="status">Tidak ada acara yang cocok.</p>
      )}
      {!isLoading && suggestions.map((event, index) => (
        <Link
          aria-label={`${event.title}, ${event.category}, ${event.venue}, ${event.city}`}
          aria-selected={activeSuggestionIndex === index}
          className={styles.suggestion}
          href={`/events/${event.slug}`}
          id={`${suggestionsId}-${index}`}
          key={event.slug}
          onMouseEnter={() => setActiveSuggestionIndex(index)}
          onClick={() => {
            setOpen(false);
            setActiveSuggestionIndex(-1);
          }}
          role="option"
          tabIndex={-1}
          scroll
          data-active={activeSuggestionIndex === index}
        >
          <strong>{event.title}</strong>
          <span>{event.category} · {event.venue}, {event.city}</span>
          <small>{localArtistText(event.slug) || event.description} · {eventDate(event.starts_at)}</small>
        </Link>
      ))}
    </div>
  );

  if (mobile) {
    return (
      <div className={styles.mobileSearch} ref={rootRef}>
        <button
          aria-expanded={open}
          aria-label={open ? "Tutup pencarian" : "Buka pencarian"}
          className={styles.mobileToggle}
          onClick={() => {
            if (open) {
              setOpen(false);
              setActiveSuggestionIndex(-1);
            } else {
              setOpen(true);
            }
          }}
          type="button"
        >
          <Icon name="search" />
        </button>
        {open && (
          <div className={styles.mobilePanel}>
            {searchForm}
            {suggestionPanel}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={styles.desktopSearch} onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) {
        setOpen(false);
        setActiveSuggestionIndex(-1);
      }
    }} ref={rootRef}>
      {searchForm}
      {suggestionPanel}
    </div>
  );
}
