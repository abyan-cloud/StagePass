"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Icon } from "@/components/icon";
import styles from "./filter-controls.module.css";

export type FilterOption = {
  value: string;
  label: string;
};

function getPopoverLayout(trigger: HTMLElement, panel: HTMLElement) {
  const triggerBounds = trigger.getBoundingClientRect();
  const safeBottom = window.innerWidth <= 900 ? 88 : 12;
  const spaceBelow = Math.max(0, window.innerHeight - triggerBounds.bottom - safeBottom - 8);
  const spaceAbove = Math.max(0, triggerBounds.top - 20);
  const placement = panel.scrollHeight <= spaceBelow || spaceBelow >= spaceAbove ? "below" : "above";
  const availableSpace = placement === "below" ? spaceBelow : spaceAbove;

  return {
    placement,
    maxHeight: Math.max(100, Math.min(panel.scrollHeight, availableSpace)),
  } as const;
}

type FilterSelectProps = {
  label: string;
  value: string;
  options: FilterOption[];
  onChange: (value: string) => void;
  icon?: "calendar" | "pin";
  name?: string;
  align?: "start" | "end";
  density?: "normal" | "compact";
};

export function FilterSelect({
  label,
  value,
  options,
  onChange,
  icon,
  name,
  align = "start",
  density = "normal",
}: FilterSelectProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const id = useId();
  const listboxId = `${id}-options`;
  const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value));
  const [activeIndex, setActiveIndex] = useState(selectedIndex);
  const [open, setOpen] = useState(false);
  const [placement, setPlacement] = useState<"above" | "below">("below");
  const [popoverMaxHeight, setPopoverMaxHeight] = useState(280);
  const [typeahead, setTypeahead] = useState("");
  const typeaheadTimeout = useRef<number | null>(null);
  const optionListRef = useRef<HTMLDivElement>(null);
  const selectedOption = options.find((option) => option.value === value);
  const selectedLabel = selectedOption?.label ?? value;

  useEffect(() => {
    if (!open) {
      return;
    }

    const trigger = triggerRef.current;
    const panel = optionListRef.current;
    if (!trigger || !panel) {
      return;
    }

    const layout = getPopoverLayout(trigger, panel);
    setPlacement(layout.placement);
    setPopoverMaxHeight(layout.maxHeight);

    function closeOnOutsidePointer(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePointer);
  }, [open, options.length]);

  useEffect(() => () => {
    if (typeaheadTimeout.current !== null) {
      window.clearTimeout(typeaheadTimeout.current);
    }
  }, []);

  function chooseOption(index: number) {
    const option = options[index];
    if (!option) {
      return;
    }
    setActiveIndex(index);
    onChange(option.value);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "Tab" && open) {
      setOpen(false);
      return;
    }

    if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
      return;
    }

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      if (!open) {
        setActiveIndex(selectedIndex);
        setOpen(true);
      } else {
        setActiveIndex((index) => (index + direction + options.length) % options.length);
      }
      return;
    }

    if ((event.key === "Enter" || event.key === " ") && open) {
      event.preventDefault();
      chooseOption(activeIndex);
      return;
    }

    if (open && event.key === "Home") {
      event.preventDefault();
      setActiveIndex(0);
      return;
    }

    if (open && event.key === "End") {
      event.preventDefault();
      setActiveIndex(Math.max(0, options.length - 1));
      return;
    }

    if (open && event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const nextTypeahead = `${typeahead}${event.key}`.toLocaleLowerCase("id-ID");
      setTypeahead(nextTypeahead);
      const match = options.findIndex((option) =>
        option.label.toLocaleLowerCase("id-ID").startsWith(nextTypeahead),
      );
      if (match >= 0) {
        setActiveIndex(match);
      }
      if (typeaheadTimeout.current !== null) {
        window.clearTimeout(typeaheadTimeout.current);
      }
      typeaheadTimeout.current = window.setTimeout(() => setTypeahead(""), 600);
    }
  }

  return (
    <div
      className={styles.selectRoot}
      data-align={align}
      data-density={density}
      data-open={open}
      data-placement={placement}
      onBlur={(event) => {
        const nextTarget = event.relatedTarget;
        if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) {
          setOpen(false);
        }
      }}
      ref={rootRef}
    >
      {name && <input name={name} type="hidden" value={value} />}
      <button
        aria-activedescendant={open && options[activeIndex] ? `${listboxId}-${activeIndex}` : undefined}
        aria-controls={listboxId}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`${label}: ${selectedLabel}`}
        className={styles.selectTrigger}
        id={`${id}-trigger`}
        onClick={() => {
          if (open) {
            setOpen(false);
          } else {
            setActiveIndex(selectedIndex);
            setOpen(true);
          }
        }}
        onKeyDown={handleKeyDown}
        ref={triggerRef}
        role="combobox"
        type="button"
      >
        {icon && <Icon className={styles.selectIcon} name={icon} />}
        <span className={styles.selectCopy}>
          <small>{label}</small>
          <strong>{selectedLabel}</strong>
        </span>
        <Icon className={styles.selectChevron} name="chevron-down" />
      </button>
      {open && (
        <div
          aria-label={label}
          className={styles.optionList}
          id={listboxId}
          ref={optionListRef}
          role="listbox"
          style={{ maxHeight: `${popoverMaxHeight}px` }}
        >
          {options.map((option, index) => (
            <button
              aria-selected={value === option.value}
              className={styles.option}
              data-active={activeIndex === index}
              id={`${listboxId}-${index}`}
              key={option.value}
              onClick={() => chooseOption(index)}
              onMouseEnter={() => setActiveIndex(index)}
              role="option"
              tabIndex={-1}
              type="button"
            >
              <span>{option.label}</span>
              <span aria-hidden="true" className={styles.checkmark}>✓</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function toIsoDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function fromIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    ? date
    : null;
}

function formatDate(value: string) {
  const date = fromIsoDate(value);
  return date
    ? new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(date)
    : "";
}

export function DateRangePicker({
  startDate,
  endDate,
  onStartDateChange,
  onEndDateChange,
}: {
  startDate: string;
  endDate: string;
  onStartDateChange: (value: string) => void;
  onEndDateChange: (value: string) => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dayRefs = useRef(new Map<string, HTMLButtonElement>());
  const today = new Date();
  const initialDate = fromIsoDate(startDate) ?? today;
  const [open, setOpen] = useState(false);
  const [visibleMonth, setVisibleMonth] = useState(
    () => new Date(initialDate.getFullYear(), initialDate.getMonth(), 1),
  );
  const [focusedDate, setFocusedDate] = useState(() => toIsoDate(initialDate));
  const [placement, setPlacement] = useState<"above" | "below">("below");
  const [popoverMaxHeight, setPopoverMaxHeight] = useState(390);
  const panelRef = useRef<HTMLDivElement>(null);
  const monthLabel = new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
  }).format(visibleMonth);
  const selectedLabel = startDate && endDate
    ? `${formatDate(startDate)} – ${formatDate(endDate)}`
    : startDate
      ? `${formatDate(startDate)} · pilih tanggal akhir`
      : endDate ? `Hingga ${formatDate(endDate)}` : "Semua tanggal";
  const panelId = useId();

  useEffect(() => {
    if (!open) {
      return;
    }

    const trigger = triggerRef.current;
    const panel = panelRef.current;
    if (!trigger || !panel) {
      return;
    }

    const layout = getPopoverLayout(trigger, panel);
    setPlacement(layout.placement);
    setPopoverMaxHeight(layout.maxHeight);

    function closeOnOutsidePointer(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePointer);
  }, [endDate, open, startDate, visibleMonth]);

  useEffect(() => {
    if (open) {
      dayRefs.current.get(focusedDate)?.focus();
    }
  }, [focusedDate, open, visibleMonth]);

  function openPicker() {
    const anchorDate = fromIsoDate(startDate) ?? fromIsoDate(endDate) ?? new Date();
    setVisibleMonth(new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1));
    setFocusedDate(toIsoDate(anchorDate));
    setOpen(true);
  }

  function moveMonth(offset: number) {
    const nextMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + offset, 1);
    setVisibleMonth(nextMonth);
    setFocusedDate(toIsoDate(nextMonth));
  }

  function chooseDate(value: string) {
    if (!startDate || endDate) {
      onStartDateChange(value);
      onEndDateChange("");
      return;
    }

    if (value < startDate) {
      onStartDateChange(value);
      onEndDateChange("");
      return;
    }

    onEndDateChange(value);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function handleDayKeyDown(event: KeyboardEvent<HTMLButtonElement>, value: string) {
    const delta = event.key === "ArrowRight" ? 1
      : event.key === "ArrowLeft" ? -1
        : event.key === "ArrowDown" ? 7
          : event.key === "ArrowUp" ? -7
            : 0;
    if (delta) {
      event.preventDefault();
      const date = fromIsoDate(value);
      if (!date) {
        return;
      }
      date.setDate(date.getDate() + delta);
      const nextValue = toIsoDate(date);
      setFocusedDate(nextValue);
      setVisibleMonth(new Date(date.getFullYear(), date.getMonth(), 1));
      return;
    }

  }

  const firstDay = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1);
  const offset = (firstDay.getDay() + 6) % 7;
  const dayCount = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 0).getDate();
  const days: (Date | null)[] = [
    ...Array.from({ length: offset }, () => null),
    ...Array.from({ length: dayCount }, (_, index) =>
      new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), index + 1),
    ),
  ];

  return (
    <div
      className={styles.dateRoot}
      data-open={open}
      data-placement={placement}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.preventDefault();
          setOpen(false);
          triggerRef.current?.focus();
        } else if (event.key === "ArrowDown" && !open) {
          event.preventDefault();
          openPicker();
        }
      }}
      onBlur={(event) => {
        const nextTarget = event.relatedTarget;
        if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) {
          setOpen(false);
        }
      }}
      ref={rootRef}
    >
      <button
        aria-controls={panelId}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Tanggal acara: ${selectedLabel}`}
        className={styles.dateTrigger}
        onClick={() => (open ? setOpen(false) : openPicker())}
        ref={triggerRef}
        type="button"
      >
        <Icon className={styles.selectIcon} name="calendar" />
        <span className={styles.selectCopy}>
          <small>Tanggal acara</small>
          <strong>{selectedLabel}</strong>
        </span>
        <Icon className={styles.selectChevron} name="chevron-down" />
      </button>
      {open && (
        <div
          aria-label="Pilih rentang tanggal acara"
          className={styles.calendarPanel}
          id={panelId}
          ref={panelRef}
          role="dialog"
          style={{ maxHeight: `${popoverMaxHeight}px` }}
        >
          <div className={styles.calendarHeader}>
            <button aria-label="Bulan sebelumnya" onClick={() => moveMonth(-1)} type="button">
              <Icon className={styles.previousMonth} name="arrow-right" />
            </button>
            <strong>{monthLabel}</strong>
            <button aria-label="Bulan berikutnya" onClick={() => moveMonth(1)} type="button">
              <Icon name="arrow-right" />
            </button>
          </div>
          <div aria-hidden="true" className={styles.weekdays}>
            {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>
          <div className={styles.calendarDays}>
            {days.map((date, index) => {
              if (!date) {
                return <span aria-hidden="true" className={styles.emptyDay} key={`empty-${index}`} />;
              }

              const value = toIsoDate(date);
              const inRange = Boolean(startDate && endDate && value >= startDate && value <= endDate);
              const selected = value === startDate || value === endDate;
              return (
                <button
                  aria-label={formatDate(value)}
                  aria-pressed={selected}
                  className={styles.calendarDay}
                  data-in-range={inRange}
                  data-selected={selected}
                  data-today={value === toIsoDate(today)}
                  key={value}
                  onClick={() => chooseDate(value)}
                  onKeyDown={(event) => handleDayKeyDown(event, value)}
                  ref={(element) => {
                    if (element) {
                      dayRefs.current.set(value, element);
                    } else {
                      dayRefs.current.delete(value);
                    }
                  }}
                  tabIndex={focusedDate === value ? 0 : -1}
                  type="button"
                >
                  {date.getDate()}
                </button>
              );
            })}
          </div>
          <div className={styles.calendarFooter}>
            <span>{startDate && !endDate ? "Pilih tanggal akhir" : "Pilih rentang tanggal"}</span>
            {(startDate || endDate) && (
              <button
                onClick={() => {
                  onStartDateChange("");
                  onEndDateChange("");
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
                type="button"
              >
                Hapus tanggal
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
