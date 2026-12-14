"""When automatic messages may go out (Cambodia time).

Almost all NASA detections over Cambodia come from the ~12:00-14:00 satellite pass and reach
FIRMS around 16:30; a small night pass (~01:00) arrives in the morning. So:
  - ranger-group tasks: rounds at AUTO_ASSIGN_TIMES (default 06:00 and 17:00), each 3 hours long;
  - channel early warning: once a day from AUTO_EARLY_WARNING_TIME (default 18:00);
  - nothing automatic during SEND_QUIET_HOURS (default 20:00-06:00).

The timed-send loop re-reads backend/.env when it changes, so these can be edited while the API runs.
"""

from datetime import datetime, time, timedelta
from typing import List, Optional, Tuple

from app.config import get_settings

ROUND_LENGTH = timedelta(hours=3)


def parse_hhmm(value: str) -> time:
    try:
        h, m = value.strip().split(":")
        return time(int(h), int(m))
    except (ValueError, TypeError) as exc:
        raise ValueError(f"not HH:MM: {value!r}") from exc


def quiet_range() -> Optional[Tuple[time, time]]:
    raw = get_settings().send_quiet_hours.strip()
    if not raw:
        return None
    parts = raw.split("-")
    if len(parts) != 2:
        raise ValueError(f"not HH:MM-HH:MM: {raw!r}")
    return parse_hhmm(parts[0]), parse_hhmm(parts[1])


def is_quiet(now: datetime) -> bool:
    rng = quiet_range()
    if rng is None:
        return False
    start, end = rng
    t = now.time()
    return (start <= t or t < end) if start > end else (start <= t < end)


def _in_window(now: datetime, start: time, length: timedelta) -> bool:
    begin = now.replace(hour=start.hour, minute=start.minute, second=0, microsecond=0)
    return begin <= now < begin + length


def assign_round_open(now: datetime) -> bool:
    if is_quiet(now):
        return False
    times: List[time] = [parse_hhmm(x) for x in get_settings().auto_assign_times.split(",") if x.strip()]
    return any(_in_window(now, t, ROUND_LENGTH) for t in times)


def early_warning_slot(now: datetime) -> str:
    """Today's scheduled warning time, e.g. "2026-12-14 18:00". One warning goes out per slot, so moving
    AUTO_EARLY_WARNING_TIME later the same day (to test it) lets it go out again."""
    start = parse_hhmm(get_settings().auto_early_warning_time)
    return f"{now.date().isoformat()} {start.strftime('%H:%M')}"


def schedule_problems() -> List[str]:
    """Human-readable problems with the schedule settings (empty list = fine)."""
    s = get_settings()
    out: List[str] = []
    try:
        quiet_range()
    except ValueError:
        out.append(f"SEND_QUIET_HOURS={s.send_quiet_hours!r} is not HH:MM-HH:MM")
    try:
        warn = parse_hhmm(s.auto_early_warning_time)
        if s.auto_early_warning_enabled and is_quiet(datetime.combine(datetime.now().date(), warn)):
            out.append(f"AUTO_EARLY_WARNING_TIME={warn.strftime('%H:%M')} is inside SEND_QUIET_HOURS, so it never goes out")
    except ValueError:
        out.append(f"AUTO_EARLY_WARNING_TIME={s.auto_early_warning_time!r} is not HH:MM")
    for x in s.auto_assign_times.split(","):
        if not x.strip():
            continue
        try:
            parse_hhmm(x)
        except ValueError:
            out.append(f"AUTO_ASSIGN_TIMES has {x.strip()!r}, which is not HH:MM")
    return out


def describe_schedule() -> str:
    s = get_settings()
    warn = f"{s.auto_early_warning_time} ({'on' if s.auto_early_warning_enabled else 'off'})"
    assign = f"{s.auto_assign_times} ({'on' if s.auto_assign_enabled else 'off'})"
    return f"quiet {s.send_quiet_hours or 'none'} · early warning {warn} · assign rounds {assign} (Cambodia time)"


def early_warning_open(now: datetime) -> bool:
    """From the warning time until quiet hours begin (or midnight)."""
    if is_quiet(now):
        return False
    start = parse_hhmm(get_settings().auto_early_warning_time)
    return now.time() >= start
