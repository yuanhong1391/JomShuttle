from datetime import datetime, timedelta


TIME_FORMAT = "%I:%M %p"


def _format_time(value: datetime) -> str:
    return value.strftime(TIME_FORMAT)


def allocate_slot(
    class_time: str,
    direction: str,
    reliability_score: int,
    no_show_count: int,
) -> dict[str, str | bool]:
    """Provide the deterministic MVP allocation until the AI allocator is available."""
    try:
        class_datetime = datetime.strptime(class_time.strip().upper(), TIME_FORMAT)
    except ValueError as exc:
        raise ValueError(f"Invalid class time: {class_time}") from exc

    if direction == "toCampus":
        assigned = class_datetime - timedelta(minutes=50)
        reason = "Based on 12% predicted no-show rate & 5-min delay"
    elif direction == "returnHome":
        assigned = class_datetime + timedelta(minutes=15)
        reason = "Balanced across 18% drop-off & 5-min evening delay"
    else:
        raise ValueError(f"Unsupported direction: {direction}")

    return {
        "assignedSlot": _format_time(assigned),
        "predictedBoardingTime": _format_time(assigned + timedelta(minutes=5)),
        "aiReason": reason,
        "priorityEligible": reliability_score >= 70 and no_show_count < 3,
    }
