"use client";

import { FormEvent, useEffect, useId, useState } from "react";
import { Icon } from "@/components/icon";
import { getEvents, type ApiEvent } from "@/lib/api";
import { events as localEvents } from "@/lib/events";
import Link from "next/link";
import { useRouter } from "next/navigation";
import styles from "./global-search.module.css";

let eventCatalogRequest: Promise<ApiEvent[]> | null = null;

function loadEventCatalog() {
  if (!eventCatalogRequest) {
    eventCatalogRequest = getEvents({ limit: 100 })
      .then(({ events }) => events)
      .catch((error: unknown) => {
        eventCatalogRequest = null;
        throw error;
      });
  }
  return eventCatalogRequest;
}

function localArtistText(slug: string) {
  return localEvents.find((event) => event.slug === slug)?.artists ?? "";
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
          setCatalogError("");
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
        const [response, allEvents] = await Promise.all([
          getEvents({ search, limit: 8 }, controller.signal),
          loadEventCatalog(),
        ]);
        if (controller.signal.aborted) {
          return;
        }

        const normalized = search.toLocaleLowerCase("id-ID");
        const artistMatches = allEvents.filter((event) =>
          localArtistText(event.slug).toLocaleLowerCase("id-ID").includes(normalized),
        );
        const combined = new Map<string, ApiEvent>();
        for (const event of [...response.events, ...artistMatches]) {
          combined.set(event.slug, event);
        }
        setSuggestionState({ query: search, events: [...combined.values()].slice(0, 6) });
      } catch {
        if (!controller.signal.aborted) {
          setErrorState({ query: search, message: "Pencarian acara gagal. Coba lagi sebentar." });
          setSuggestionState({ query: search, events: [] });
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

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const search = query.trim();
    if (!search) {
      return;
    }
    setOpen(false);
    router.push(`/explore?q=${encodeURIComponent(search)}`);
  }

  const searchForm = (
    <form aria-label="Pencarian konser" className={styles.form} onSubmit={submitSearch} role="search">
      <Icon name="search" />
      <label className={styles.visuallyHidden} htmlFor={inputId}>Cari konser, artis, genre, venue, atau kota</label>
      <input
        aria-controls={suggestionsId}
        aria-expanded={open && query.trim().length >= 2}
        autoComplete="off"
        id={inputId}
        onChange={(event) => setQuery(event.target.value)}
        onFocus={() => setOpen(true)}
        placeholder={mobile ? "Cari konser atau artis..." : "Cari konser..."}
        role="combobox"
        type="search"
        value={query}
      />
      {query && (
        <button aria-label="Hapus pencarian" className={styles.clearButton} onClick={() => setQuery("")} type="button">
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
      {!isLoading && error && <p className={styles.searchMessage} role="alert">{error}</p>}
      {!isLoading && !error && suggestions.length === 0 && (
        <p className={styles.searchMessage} role="status">Tidak ada acara yang cocok.</p>
      )}
      {!isLoading && suggestions.map((event) => (
        <Link
          aria-label={`${event.title}, ${event.category}, ${event.venue}, ${event.city}`}
          className={styles.suggestion}
          href={`/events/${event.slug}`}
          key={event.slug}
          onClick={() => setOpen(false)}
          role="option"
          scroll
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
      <div className={styles.mobileSearch}>
        <button
          aria-expanded={open}
          aria-label={open ? "Tutup pencarian" : "Buka pencarian"}
          className={styles.mobileToggle}
          onClick={() => setOpen((value) => !value)}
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
      }
    }}>
      {searchForm}
      {suggestionPanel}
    </div>
  );
}
